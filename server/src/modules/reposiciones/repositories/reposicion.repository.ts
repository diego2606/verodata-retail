import pool from '../../../config/db';
import { EstadoReposicion, ListarReposicionesQuery } from '../schemas/reposicion.schemas';
import {
  OrdenNoEncontradaError,
  OrdenNoPendienteError,
  ProductoSinInventarioError,
  CantidadRecibidaInvalidaError,
  CantidadDevueltaInvalidaError,
  StockInsuficienteDevolucionError,
} from '../services/reposicion.errors';

export interface ReposicionRow {
  id: string;
  proveedor_id: string;
  proveedor_nombre: string;
  estado: EstadoReposicion;
  fecha_emision: Date;
  /** DATE sin hora → se devuelve como 'YYYY-MM-DD'. */
  fecha_estimada_arribo: string | null;
  notas: string | null;
  /** Deuda 1: TRUE = el costo cotizado del proveedor incluye IGV (18%). */
  igv_incluido: boolean;
  /** Deuda 4: factura del proveedor adjunta a la orden. */
  factura_numero: string | null;
  factura_url: string | null;
  costo_total: number;
  unidades_totales: number;
  usuario_id: string | null;
  motivo_cancelacion: string | null;
  recibido_en: Date | null;
  creado_en: Date;
  actualizado_en: Date;
}

export interface DetalleReposicionRow {
  id: string;
  producto_id: string;
  sku: string;
  producto_nombre: string;
  atributos: Record<string, string>;
  costo_unitario: number;
  /** Deuda 1: desglose de IGV del costo (según `igv_incluido` de la cabecera). */
  costo_base: number | null;
  igv: number | null;
  cantidad_pedida: number;
  subtotal: number;
  /** Deuda 2: recepción parcial por línea. */
  cantidad_recibida: number;
  /** Deuda 3: unidades ya devueltas al proveedor. */
  cantidad_devuelta: number;
}

export interface DetallePreparado {
  producto_id: string;
  costo_unitario: number;
  /** Deuda 1: desglose IGV calculado por el service al crear. */
  costo_base: number | null;
  igv: number | null;
  cantidad_pedida: number;
}

export interface LineaRecibida {
  producto_id: string;
  cantidad: number;
}

export interface CrearOrdenData {
  proveedor_id: string;
  fecha_estimada_arribo: string | null;
  notas: string | null;
  /** Deuda 1: cómo leer el costo cotizado del proveedor. */
  igv_incluido: boolean;
  costo_total: number;
  unidades_totales: number;
  usuario_id: string | null;
  detalles: DetallePreparado[];
}

export interface ResumenRecepcion {
  lineas_actualizadas: number;
  unidades_ingresadas: number;
  /** Deuda 2: estado tras la recepción (PARCIAL o RECIBIDO). */
  estado: 'PARCIAL' | 'RECIBIDO';
}

/** NUMERIC se lee como string en `pg`; se castea a float8 en SQL. */
const SELECT_ORDEN = `
  SELECT
    o.id, o.proveedor_id, pr.nombre_empresa AS proveedor_nombre, o.estado,
    o.fecha_emision, o.fecha_estimada_arribo::text AS fecha_estimada_arribo,
    o.notas, o.igv_incluido,
    o.factura_numero, o.factura_url,
    o.costo_total::float8 AS costo_total, o.unidades_totales,
    o.usuario_id, o.motivo_cancelacion, o.recibido_en, o.creado_en, o.actualizado_en
  FROM ordenes_reposicion o
  INNER JOIN proveedores pr ON pr.id = o.proveedor_id
`;

const SELECT_DETALLE = `
  SELECT
    d.id, d.producto_id, p.sku, p.nombre AS producto_nombre, p.atributos,
    d.costo_unitario::float8 AS costo_unitario,
    d.costo_base::float8 AS costo_base, d.igv::float8 AS igv,
    d.cantidad_pedida, d.subtotal::float8 AS subtotal,
    d.cantidad_recibida, d.cantidad_devuelta
  FROM detalle_reposicion d
  INNER JOIN productos p ON p.id = d.producto_id
`;

/** Construye el WHERE compartido entre la página y el conteo total. */
function construirFiltro(filtros: ListarReposicionesQuery): {
  where: string;
  valores: unknown[];
} {
  const condiciones: string[] = [];
  const valores: unknown[] = [];
  let indice = 1;

  if (filtros.estado) {
    condiciones.push(`o.estado = $${indice++}::estado_reposicion_enum`);
    valores.push(filtros.estado);
  }
  if (filtros.proveedor_id) {
    condiciones.push(`o.proveedor_id = $${indice++}`);
    valores.push(filtros.proveedor_id);
  }

  return {
    where: condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '',
    valores,
  };
}

export const reposicionRepository = {
  /** Historial paginado con el nombre del proveedor; devuelve también el total de filas. */
  async listar(filtros: ListarReposicionesQuery): Promise<{ items: ReposicionRow[]; total: number }> {
    const { where, valores } = construirFiltro(filtros);
    const offset = (filtros.page - 1) * filtros.limit;

    const items = await pool.query<ReposicionRow>(
      `${SELECT_ORDEN} ${where} ORDER BY o.fecha_emision DESC, o.creado_en DESC LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, filtros.limit, offset]
    );

    const conteo = await pool.query<{ total: string }>(
      `SELECT COUNT(*) AS total FROM ordenes_reposicion o ${where}`,
      valores
    );

    return { items: items.rows, total: Number(conteo.rows[0].total) };
  },

  async obtenerPorId(id: string): Promise<ReposicionRow | null> {
    const result = await pool.query<ReposicionRow>(`${SELECT_ORDEN} WHERE o.id = $1 LIMIT 1`, [id]);
    return result.rows[0] ?? null;
  },

  async listarDetalle(ordenId: string): Promise<DetalleReposicionRow[]> {
    const result = await pool.query<DetalleReposicionRow>(
      `${SELECT_DETALLE} WHERE d.orden_id = $1 ORDER BY p.sku ASC`,
      [ordenId]
    );
    return result.rows;
  },

  /** Devuelve los ids recibidos que no existen en `productos`. */
  async listarProductosFaltantes(ids: string[]): Promise<string[]> {
    const result = await pool.query<{ id: string }>(
      `SELECT id FROM productos WHERE id = ANY($1::uuid[])`,
      [ids]
    );
    const encontrados = new Set(result.rows.map((fila) => fila.id));
    return ids.filter((id) => !encontrados.has(id));
  },

  /**
   * Crea la cabecera y su detalle en una única transacción (HU036 CA02).
   * Los acumulados (`costo_total`, `unidades_totales`) llegan ya calculados.
   */
  async crear(datos: CrearOrdenData): Promise<string> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const orden = await client.query<{ id: string }>(
        `INSERT INTO ordenes_reposicion
           (proveedor_id, fecha_estimada_arribo, notas, igv_incluido, costo_total, unidades_totales, usuario_id)
         VALUES ($1, $2::date, $3, $4, $5, $6, $7)
         RETURNING id`,
        [
          datos.proveedor_id,
          datos.fecha_estimada_arribo,
          datos.notas,
          datos.igv_incluido,
          datos.costo_total,
          datos.unidades_totales,
          datos.usuario_id,
        ]
      );

      const ordenId = orden.rows[0].id;
      for (const linea of datos.detalles) {
        await client.query(
          `INSERT INTO detalle_reposicion
              (orden_id, producto_id, costo_unitario, costo_base, igv, cantidad_pedida)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            ordenId,
            linea.producto_id,
            linea.costo_unitario,
            linea.costo_base,
            linea.igv,
            linea.cantidad_pedida,
          ]
        );
      }

      await client.query('COMMIT');
      return ordenId;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  /**
   * Recepción de mercadería (HU036 CA05 + deuda 2: recepción parcial).
   *
   * Sin `lineas` recibe TODO el faltante y la orden pasa a RECIBIDO.
   * Con `lineas` recibe hasta esa cantidad por línea; si alguna queda con
   * faltante la orden pasa a PARCIAL (puede seguir recibiendo luego).
   *
   * `SELECT ... FOR UPDATE` sobre la orden serializa dos recepciones simultáneas
   * (evita sumar el stock dos veces); el índice y el estado son la barrera final.
   */
  async recibir(
    ordenId: string,
    usuarioId: string | null,
    lineas?: LineaRecibida[]
  ): Promise<ResumenRecepcion> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const cabecera = await client.query<{ estado: EstadoReposicion }>(
        `SELECT estado FROM ordenes_reposicion WHERE id = $1 FOR UPDATE`,
        [ordenId]
      );
      if (cabecera.rows.length === 0) throw new OrdenNoEncontradaError(ordenId);

      const estado = cabecera.rows[0].estado;
      if (estado !== 'PENDIENTE' && estado !== 'PARCIAL') {
        throw new OrdenNoPendienteError(estado);
      }

      // Faltante por línea (cantidad_pedida - cantidad_recibida).
      const lineasOrden = await client.query<{
        producto_id: string;
        cantidad_pedida: number;
        cantidad_recibida: number;
      }>(
        `SELECT producto_id, cantidad_pedida, cantidad_recibida
           FROM detalle_reposicion
          WHERE orden_id = $1
          ORDER BY producto_id ASC`,
        [ordenId]
      );

      const porProducto = new Map(lineasOrden.rows.map((l) => [l.producto_id, l]));
      const aRecibir: Array<{ productoId: string; cantidad: number }> = [];

      if (lineas === undefined) {
        for (const linea of lineasOrden.rows) {
          const faltante = linea.cantidad_pedida - linea.cantidad_recibida;
          if (faltante > 0) aRecibir.push({ productoId: linea.producto_id, cantidad: faltante });
        }
      } else {
        for (const solicitada of lineas) {
          const linea = porProducto.get(solicitada.producto_id);
          if (!linea) {
            throw new CantidadRecibidaInvalidaError(solicitada.producto_id, 0);
          }
          const faltante = linea.cantidad_pedida - linea.cantidad_recibida;
          if (solicitada.cantidad > faltante) {
            throw new CantidadRecibidaInvalidaError(solicitada.producto_id, faltante);
          }
          aRecibir.push({ productoId: solicitada.producto_id, cantidad: solicitada.cantidad });
        }
      }

      let unidades = 0;
      for (const linea of aRecibir) {
        const stock = await client.query<{ stock_actual: number }>(
          `UPDATE inventario
              SET stock_actual = stock_actual + $2,
                  actualizado_en = NOW()
            WHERE producto_id = $1
            RETURNING stock_actual`,
          [linea.productoId, linea.cantidad]
        );
        if ((stock.rowCount ?? 0) === 0) throw new ProductoSinInventarioError(linea.productoId);

        await client.query(
          `INSERT INTO movimientos_inventario
              (producto_id, tipo, cantidad, stock_resultante, referencia_tipo, referencia_id, usuario_id)
           VALUES ($1, 'ENTRADA_REPOSICION', $2, $3, 'ORDEN_REPOSICION', $4, $5)`,
          [linea.productoId, linea.cantidad, stock.rows[0].stock_actual, ordenId, usuarioId]
        );

        await client.query(
          `UPDATE detalle_reposicion
              SET cantidad_recibida = cantidad_recibida + $2
            WHERE orden_id = $1 AND producto_id = $3`,
          [ordenId, linea.cantidad, linea.productoId]
        );

        unidades += linea.cantidad;
      }

      // ¿Queda faltante? PARCIAL (seguirá recibiendo); si no, RECIBIDO.
      const faltanteRestante = await client.query<{ faltante: string }>(
        `SELECT COALESCE(SUM(cantidad_pedida - cantidad_recibida), 0)::text AS faltante
           FROM detalle_reposicion WHERE orden_id = $1`,
        [ordenId]
      );
      const nuevoEstado: 'PARCIAL' | 'RECIBIDO' =
        Number(faltanteRestante.rows[0].faltante) > 0 ? 'PARCIAL' : 'RECIBIDO';

      await client.query(
        `UPDATE ordenes_reposicion
            SET estado = $2::estado_reposicion_enum,
                recibido_en = CASE WHEN $2 = 'RECIBIDO' THEN NOW() ELSE recibido_en END,
                actualizado_en = NOW()
          WHERE id = $1`,
        [ordenId, nuevoEstado]
      );

      await client.query('COMMIT');
      return {
        lineas_actualizadas: aRecibir.length,
        unidades_ingresadas: unidades,
        estado: nuevoEstado,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  /**
   * Deuda 3: devolución de mercadería al proveedor. Resta stock de forma
   * atómica (nunca negativo) y registra el movimiento SALIDA_DEVOLUCION con el
   * motivo. Solo aplica a órdenes PARCIAL/RECIBIDO y hasta lo recibido menos
   * lo ya devuelto.
   */
  async devolver(
    ordenId: string,
    usuarioId: string | null,
    lineas: LineaRecibida[],
    motivo: string
  ): Promise<ResumenRecepcion> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const cabecera = await client.query<{ estado: EstadoReposicion }>(
        `SELECT estado FROM ordenes_reposicion WHERE id = $1 FOR UPDATE`,
        [ordenId]
      );
      if (cabecera.rows.length === 0) throw new OrdenNoEncontradaError(ordenId);

      const estado = cabecera.rows[0].estado;
      if (estado !== 'PARCIAL' && estado !== 'RECIBIDO') {
        throw new OrdenNoPendienteError(estado);
      }

      const lineasOrden = await client.query<{
        producto_id: string;
        cantidad_recibida: number;
        cantidad_devuelta: number;
      }>(
        `SELECT producto_id, cantidad_recibida, cantidad_devuelta
           FROM detalle_reposicion
          WHERE orden_id = $1`,
        [ordenId]
      );
      const porProducto = new Map(lineasOrden.rows.map((l) => [l.producto_id, l]));

      for (const solicitada of lineas) {
        const linea = porProducto.get(solicitada.producto_id);
        if (!linea) throw new CantidadDevueltaInvalidaError(solicitada.producto_id, 0);
        const disponible = linea.cantidad_recibida - linea.cantidad_devuelta;
        if (solicitada.cantidad > disponible) {
          throw new CantidadDevueltaInvalidaError(solicitada.producto_id, disponible);
        }
      }

      let unidades = 0;
      for (const linea of lineas) {
        // Deducción atómica (03-guidelines §4): sin stock, ROLLBACK completo.
        const stock = await client.query<{ stock_actual: number }>(
          `UPDATE inventario
              SET stock_actual = stock_actual - $2,
                  actualizado_en = NOW()
            WHERE producto_id = $1 AND stock_actual >= $2
            RETURNING stock_actual`,
          [linea.producto_id, linea.cantidad]
        );
        if ((stock.rowCount ?? 0) === 0) {
          throw new StockInsuficienteDevolucionError(linea.producto_id, 0);
        }

        await client.query(
          `INSERT INTO movimientos_inventario
              (producto_id, tipo, cantidad, stock_resultante, referencia_tipo, referencia_id, motivo, usuario_id)
           VALUES ($1, 'SALIDA_DEVOLUCION', $2, $3, 'ORDEN_REPOSICION', $4, $5, $6)`,
          [
            linea.producto_id,
            linea.cantidad,
            stock.rows[0].stock_actual,
            ordenId,
            motivo,
            usuarioId,
          ]
        );

        await client.query(
          `UPDATE detalle_reposicion
              SET cantidad_devuelta = cantidad_devuelta + $2
            WHERE orden_id = $1 AND producto_id = $3`,
          [ordenId, linea.cantidad, linea.producto_id]
        );

        unidades += linea.cantidad;
      }

      await client.query(
        `UPDATE ordenes_reposicion SET actualizado_en = NOW() WHERE id = $1`,
        [ordenId]
      );

      await client.query('COMMIT');
      return { lineas_actualizadas: lineas.length, unidades_ingresadas: unidades, estado };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  /** Deuda 4: adjunta (o corrige) la factura del proveedor en la orden. */
  async actualizarFactura(
    ordenId: string,
    facturaNumero: string | null,
    facturaUrl: string | null
  ): Promise<ReposicionRow | null> {
    const result = await pool.query<{ id: string }>(
      `UPDATE ordenes_reposicion
          SET factura_numero = $2,
              factura_url = $3,
              actualizado_en = NOW()
        WHERE id = $1
        RETURNING id`,
      [ordenId, facturaNumero, facturaUrl]
    );
    if ((result.rowCount ?? 0) === 0) return null;
    return this.obtenerPorId(ordenId);
  },

  /** Cancela una orden `PENDIENTE` (el stock no se toca). Devuelve false si no aplica. */
  async cancelar(ordenId: string, motivo: string | null): Promise<boolean> {
    const result = await pool.query(
      `UPDATE ordenes_reposicion
          SET estado = 'CANCELADO',
              motivo_cancelacion = $2,
              actualizado_en = NOW()
        WHERE id = $1 AND estado = 'PENDIENTE'`,
      [ordenId, motivo]
    );
    return (result.rowCount ?? 0) > 0;
  },
};
