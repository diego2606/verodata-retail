import pool from '../../../config/db';
import type { PoolClient } from 'pg';
import type { MovimientosQuery } from '../schemas/inventory.schemas';

export interface InventarioRow {
  producto_id: string;
  stock_actual: number;
  stock_minimo: number;
  actualizado_en: Date;
}

export interface AlertaStockRow {
  producto_id: string;
  sku: string;
  nombre: string;
  categoria_nombre: string;
  stock_actual: number;
  stock_minimo: number;
  faltante: number;
}

/** Inserta un movimiento de kardex (HU023). El `stock_resultante` es obligatorio. */
async function registrarMovimiento(
  client: PoolClient,
  datos: {
    productoId: string;
    tipo: 'ENTRADA_REPOSICION' | 'SALIDA_VENTA' | 'AJUSTE';
    cantidad: number;
    stockResultante: number;
    referenciaTipo: string | null;
    referenciaId: string | null;
    motivo: string | null;
    usuarioId: string | null;
  }
): Promise<void> {
  await client.query(
    `INSERT INTO movimientos_inventario
       (producto_id, tipo, cantidad, stock_resultante, referencia_tipo, referencia_id, motivo, usuario_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      datos.productoId,
      datos.tipo,
      datos.cantidad,
      datos.stockResultante,
      datos.referenciaTipo,
      datos.referenciaId,
      datos.motivo,
      datos.usuarioId,
    ]
  );
}

export const inventoryRepository = {
  async obtenerPorProducto(productoId: string): Promise<InventarioRow | null> {
    const result = await pool.query<InventarioRow>(
      `SELECT producto_id, stock_actual, stock_minimo, actualizado_en
       FROM inventario WHERE producto_id = $1 LIMIT 1`,
      [productoId]
    );
    return result.rows[0] ?? null;
  },

  /**
   * HU010/HU011: ajuste atómico del stock con su movimiento de kardex (HU023 CA02)
   * en la MISMA transacción: si el INSERT del movimiento falla, el ajuste se
   * revierte. El UPDATE condicional impide stock negativo.
   * `stockMinimo = null` conserva el valor actual.
   * Devuelve null si el producto no existe o el ajuste dejaría el stock < 0.
   */
  async ajustar(
    productoId: string,
    ajuste: number,
    stockMinimo: number | null,
    actorUsuarioId: string | null,
    motivo: string | null
  ): Promise<InventarioRow | null> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const result = await client.query<InventarioRow>(
        `UPDATE inventario
         SET stock_actual   = stock_actual + $2,
             stock_minimo   = COALESCE($3, stock_minimo),
             actualizado_en = NOW()
         WHERE producto_id = $1 AND stock_actual + $2 >= 0
         RETURNING producto_id, stock_actual, stock_minimo, actualizado_en`,
        [productoId, ajuste, stockMinimo]
      );
      if ((result.rowCount ?? 0) === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      await registrarMovimiento(client, {
        productoId,
        tipo: 'AJUSTE',
        cantidad: ajuste,
        stockResultante: result.rows[0].stock_actual,
        referenciaTipo: 'AJUSTE_MANUAL',
        referenciaId: null,
        motivo,
        usuarioId: actorUsuarioId,
      });

      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  /** HU012 CA03: productos activos cuyo stock está en o bajo el mínimo (alerta calculada). */
  async listarAlertas(): Promise<AlertaStockRow[]> {
    const result = await pool.query<AlertaStockRow>(
      `SELECT
         i.producto_id,
         p.sku,
         p.nombre,
         c.nombre AS categoria_nombre,
         i.stock_actual,
         i.stock_minimo,
         GREATEST(i.stock_minimo - i.stock_actual, 0)::int AS faltante
       FROM inventario i
       INNER JOIN productos  p ON p.id = i.producto_id
       INNER JOIN categorias c ON c.id = p.categoria_id
       WHERE p.activo = TRUE AND i.stock_actual <= i.stock_minimo
       ORDER BY (i.stock_actual - i.stock_minimo) ASC, p.nombre ASC`
    );
    return result.rows;
  },

  /**
   * HU023 CA04: historial de movimientos de kardex, paginado y filtrable por
   * producto, tipo y rango de fechas. El actor se resuelve con LEFT JOIN
   * (los movimientos de venta quedan a nombre del sistema).
   */
  async listarMovimientos(
    filtros: MovimientosQuery
  ): Promise<{ filas: MovimientoFila[]; total: number }> {
    const condiciones: string[] = [];
    const valores: unknown[] = [];

    if (filtros.producto_id) {
      valores.push(filtros.producto_id);
      condiciones.push(`m.producto_id = $${valores.length}`);
    }
    if (filtros.tipo) {
      valores.push(filtros.tipo);
      condiciones.push(`m.tipo::text = $${valores.length}`);
    }
    if (filtros.desde) {
      valores.push(filtros.desde);
      condiciones.push(`m.creado_en >= $${valores.length}::timestamptz`);
    }
    if (filtros.hasta) {
      valores.push(filtros.hasta);
      condiciones.push(`m.creado_en < ($${valores.length}::date + INTERVAL '1 day')`);
    }
    const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    const offset = (filtros.pagina - 1) * filtros.limite;

    const total = await pool.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM movimientos_inventario m ${where}`,
      valores
    );
    const filas = await pool.query<MovimientoFila>(
      `SELECT
         m.id,
         m.producto_id,
         p.sku,
         p.nombre,
         m.tipo::text            AS tipo,
         m.cantidad,
         m.stock_resultante,
         m.referencia_tipo,
         m.referencia_id,
         m.motivo,
         u.email                 AS usuario_email,
         m.creado_en
       FROM movimientos_inventario m
       INNER JOIN productos p ON p.id = m.producto_id
       LEFT JOIN usuarios u ON u.id = m.usuario_id
       ${where}
       ORDER BY m.creado_en DESC, m.id DESC
       LIMIT ${filtros.limite} OFFSET ${offset}`,
      valores
    );
    return { filas: filas.rows, total: total.rows[0].total };
  },
};

/** Fila del historial de kardex (HU023 CA04/CA05). */
export interface MovimientoFila {
  id: string;
  producto_id: string;
  sku: string;
  nombre: string;
  tipo: 'ENTRADA_REPOSICION' | 'SALIDA_VENTA' | 'AJUSTE';
  cantidad: number;
  stock_resultante: number;
  referencia_tipo: string | null;
  referencia_id: string | null;
  motivo: string | null;
  usuario_email: string | null;
  creado_en: Date;
}
