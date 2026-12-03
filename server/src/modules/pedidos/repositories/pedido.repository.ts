import type { PoolClient } from 'pg';
import pool from '../../../config/db';

/** Fila de precio/stock de un SKU para validar el carrito de invitado. */
export interface PrecioStockFila {
  producto_id: string;
  nombre: string;
  sku: string;
  precio_regular: number;
  precio_oferta: number | null;
  precio_unitario: number;
  stock: number;
}

export interface NuevoPedidoDB {
  usuarioId: string | null;
  esInvitado: boolean;
  tipoDocumentoComprador: 'DNI' | 'PASAPORTE' | 'CARNET_EXTRANJERIA';
  numeroDocumentoComprador: string;
  nombresComprador: string;
  apellidosComprador: string;
  emailComprador: string;
  telefonoComprador: string;
  direccionEnvio: string;
  tipoComprobante: 'BOLETA' | 'FACTURA';
  rucFactura: string | null;
  razonSocialFactura: string | null;
  total: number;
  metodoPago: 'TARJETA' | 'YAPE_PLIN';
  codigo: string;
}

export interface ItemPedidoDB {
  productoId: string;
  nombreHistorico: string;
  skuHistorico: string;
  precioUnitarioHistorico: number;
  cantidad: number;
}

export const pedidoRepository = {
  /**
   * HU018 CA01–CA03: INSERT del pedido con snapshot + ítems congelados, dentro
   * de la transacción del service (client). Devuelve el id del pedido.
   */
  async insertarPedido(client: PoolClient, datos: NuevoPedidoDB): Promise<string> {
    const result = await client.query<{ id: string }>(
      `INSERT INTO pedidos (
         usuario_id, es_invitado,
         tipo_documento_comprador, numero_documento_comprador,
         nombres_comprador, apellidos_comprador, email_comprador,
         direccion_envio, tipo_comprobante, ruc_factura, razon_social_factura,
         total, estado, metodo_pago, codigo
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'PENDIENTE',$13,$14)
       RETURNING id`,
      [
        datos.usuarioId,
        datos.esInvitado,
        datos.tipoDocumentoComprador,
        datos.numeroDocumentoComprador,
        datos.nombresComprador,
        datos.apellidosComprador,
        datos.emailComprador,
        datos.direccionEnvio,
        datos.tipoComprobante,
        datos.rucFactura,
        datos.razonSocialFactura,
        datos.total,
        datos.metodoPago,
        datos.codigo,
      ]
    );
    return result.rows[0].id;
  },

  /** HU022: registra una transición de estado (auditoría con autor y motivo). */
  async registrarEstado(
    client: PoolClient,
    pedidoId: string,
    estado: string,
    usuarioId: string | null,
    motivo: string | null
  ): Promise<void> {
    await client.query(
      `INSERT INTO pedidos_estados (pedido_id, estado, usuario_id, motivo) VALUES ($1,$2,$3,$4)`,
      [pedidoId, estado, usuarioId, motivo]
    );
  },

  async insertarItemPedido(
    client: PoolClient,
    pedidoId: string,
    item: ItemPedidoDB
  ): Promise<void> {
    await client.query(
      `INSERT INTO pedido_items (
         pedido_id, producto_id, nombre_historico, sku_historico,
         precio_unitario_historico, cantidad
       ) VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        pedidoId,
        item.productoId,
        item.nombreHistorico,
        item.skuHistorico,
        item.precioUnitarioHistorico,
        item.cantidad,
      ]
    );
  },

  /**
   * Deducción atómica (03-guidelines §4): el UPDATE condicional impide la
   * sobreventa. Devuelve el stock resultante, o null si no había stock
   * suficiente (el service hace ROLLBACK de toda la transacción).
   */
  async deducirStock(
    client: PoolClient,
    productoId: string,
    cantidad: number
  ): Promise<number | null> {
    const result = await client.query<{ stock_actual: number }>(
      `UPDATE inventario
       SET stock_actual = stock_actual - $2,
           actualizado_en = NOW()
       WHERE producto_id = $1 AND stock_actual >= $2
       RETURNING stock_actual`,
      [productoId, cantidad]
    );
    return result.rows[0]?.stock_actual ?? null;
  },

  /**
   * HU023 CA03: movimiento de kardex por la venta. Debe llamarse inmediatamente
   * después de `deducirStock` dentro de la MISMA transacción: si el INSERT
   * falla, la deducción de stock y el pedido completo se revierten.
   */
  async registrarSalidaVenta(
    client: PoolClient,
    productoId: string,
    cantidad: number,
    stockResultante: number,
    pedidoId: string
  ): Promise<void> {
    await client.query(
      `INSERT INTO movimientos_inventario
         (producto_id, tipo, cantidad, stock_resultante, referencia_tipo, referencia_id)
       VALUES ($1, 'SALIDA_VENTA', $2, $3, 'PEDIDO', $4)`,
      [productoId, cantidad, stockResultante, pedidoId]
    );
  },

  /** HU019 CA02: la pasarela aprobó → PAGADO + referencia de la transacción. */
  async marcarPagado(
    client: PoolClient,
    pedidoId: string,
    referenciaPago: string
  ): Promise<void> {
    await client.query(
      `UPDATE pedidos SET estado = 'PAGADO', referencia_pago = $2, actualizado_en = NOW() WHERE id = $1`,
      [pedidoId, referenciaPago]
    );
  },

  /** Vacía el carrito del cliente registrado tras confirmar el pedido. */
  async limpiarCarrito(client: PoolClient, carritoId: string): Promise<void> {
    await client.query('DELETE FROM carrito_items WHERE carrito_id = $1', [carritoId]);
  },

  /**
   * HU022 CA03: cancela el pedido restituyendo el stock de cada ítem y
   * registrando el movimiento de kardex `AJUSTE`, todo en UNA transacción.
   * El `FOR UPDATE` serializa dos cancelaciones simultáneas (el stock nunca
   * se restituye dos veces). Devuelve null si el pedido no existe o su estado
   * actual ya no admite cancelación.
   */
  async cancelarYRestituir(
    pedidoId: string,
    actorId: string | null,
    motivo: string
  ): Promise<{ codigo: string; lineas_restituidas: number; unidades_restituidas: number } | null> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const cabecera = await client.query<{ estado: string; codigo: string }>(
        `SELECT estado::text AS estado, codigo FROM pedidos WHERE id = $1 FOR UPDATE`,
        [pedidoId]
      );
      const fila = cabecera.rows[0];
      if (!fila || (fila.estado !== 'PENDIENTE' && fila.estado !== 'PAGADO')) {
        await client.query('ROLLBACK');
        return null;
      }

      const items = await client.query<{ producto_id: string; cantidad: number }>(
        `SELECT producto_id, cantidad FROM pedido_items WHERE pedido_id = $1 ORDER BY id ASC`,
        [pedidoId]
      );

      let unidades = 0;
      for (const item of items.rows) {
        const stock = await client.query<{ stock_actual: number }>(
          `UPDATE inventario
              SET stock_actual = stock_actual + $2,
                  actualizado_en = NOW()
            WHERE producto_id = $1
            RETURNING stock_actual`,
          [item.producto_id, item.cantidad]
        );
        if ((stock.rowCount ?? 0) === 0) {
          // SKU sin fila de inventario: no bloquea la cancelación del pedido.
          continue;
        }
        await client.query(
          `INSERT INTO movimientos_inventario
              (producto_id, tipo, cantidad, stock_resultante, referencia_tipo, referencia_id, motivo, usuario_id)
           VALUES ($1, 'AJUSTE', $2, $3, 'PEDIDO', $4, $5, $6)`,
          [item.producto_id, item.cantidad, stock.rows[0].stock_actual, pedidoId, motivo, actorId]
        );
        unidades += item.cantidad;
      }

      await client.query(
        `UPDATE pedidos SET estado = 'CANCELADO', actualizado_en = NOW() WHERE id = $1`,
        [pedidoId]
      );
      await client.query(
        `INSERT INTO pedidos_estados (pedido_id, estado, usuario_id, motivo) VALUES ($1, 'CANCELADO', $2, $3)`,
        [pedidoId, actorId, motivo]
      );

      await client.query('COMMIT');
      return {
        codigo: fila.codigo,
        lineas_restituidas: items.rows.length,
        unidades_restituidas: unidades,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  /** Vacía el carrito del usuario (webhook: no creamos carritos nuevos aquí). */
  async limpiarCarritoDeUsuario(client: PoolClient, usuarioId: string): Promise<void> {
    await client.query(
      `DELETE FROM carrito_items ci
       USING carritos c
       WHERE ci.carrito_id = c.id AND c.usuario_id = $1`,
      [usuarioId]
    );
  },

  /** HU019 CA05: localiza el pedido por su código público para conciliar el webhook. */
  async obtenerPorCodigo(
    codigo: string
  ): Promise<{
    id: string;
    codigo: string;
    estado: string;
    total: number;
    email_comprador: string;
    usuario_id: string | null;
  } | null> {
    const result = await pool.query<{
      id: string;
      codigo: string;
      estado: string;
      total: number;
      email_comprador: string;
      usuario_id: string | null;
    }>(
      `SELECT id, codigo, estado::text AS estado, total::float8 AS total,
              email_comprador, usuario_id
       FROM pedidos WHERE UPPER(codigo) = UPPER($1) LIMIT 1`,
      [codigo]
    );
    return result.rows[0] ?? null;
  },

  /** Precios y stock vigentes de los SKUs (validación del carrito de invitado). */
  async obtenerPreciosStock(productoIds: string[]): Promise<PrecioStockFila[]> {
    const result = await pool.query<PrecioStockFila>(
      `SELECT
         p.id AS producto_id,
         p.nombre,
         p.sku,
         p.precio_regular::float8 AS precio_regular,
         p.precio_oferta::float8  AS precio_oferta,
         COALESCE(p.precio_oferta, p.precio_regular)::float8 AS precio_unitario,
         COALESCE(i.stock_actual, 0)::int AS stock
       FROM productos p
       LEFT JOIN inventario i ON i.producto_id = p.id
       WHERE p.id = ANY($1::uuid[]) AND p.activo = TRUE`,
      [productoIds]
    );
    return result.rows;
  },

  /* ─── HU022: trazabilidad y consulta de pedidos ─────────────────────────── */

  /** Historial de estados del pedido (con correo del actor si lo hubo). */
  async listarEstados(pedidoId: string): Promise<EstadoHistorialFila[]> {
    const result = await pool.query<EstadoHistorialFila>(
      `SELECT pe.estado::text AS estado, u.email AS usuario_email, pe.motivo, pe.creado_en
       FROM pedidos_estados pe
       LEFT JOIN usuarios u ON u.id = pe.usuario_id
       WHERE pe.pedido_id = $1
       ORDER BY pe.creado_en ASC, pe.id ASC`,
      [pedidoId]
    );
    return result.rows;
  },

  /** Ítems congelados de un pedido (para tarjeta de cliente y drawer admin). */
  async listarItemsDePedido(pedidoId: string): Promise<ItemsPedidoFila[]> {
    const result = await pool.query<ItemsPedidoFila>(
      `SELECT nombre_historico AS nombre, sku_historico AS sku,
              precio_unitario_historico AS precio_unitario, cantidad
       FROM pedido_items WHERE pedido_id = $1
       ORDER BY id ASC`,
      [pedidoId]
    );
    return result.rows;
  },

  /** HU022: pedidos del cliente autenticado (más recientes primero). */
  async listarPorUsuario(usuarioId: string, limite: number): Promise<PedidoListadoFila[]> {
    const result = await pool.query<PedidoListadoFila>(
      `SELECT id, codigo, estado::text AS estado, metodo_pago::text AS metodo_pago,
              total::float8 AS total, creado_en, actualizado_en
       FROM pedidos WHERE usuario_id = $1
       ORDER BY creado_en DESC LIMIT $2`,
      [usuarioId, limite]
    );
    return result.rows;
  },

  /** HU022 CA01: seguimiento público — solo coincide código + correo exactos. */
  async obtenerPorCodigoYEmail(
    codigo: string,
    email: string
  ): Promise<PedidoListadoFila & { direccion_envio: string; nombres_comprador: string } | null> {
    const result = await pool.query<
      PedidoListadoFila & { direccion_envio: string; nombres_comprador: string }
    >(
      `SELECT id, codigo, estado::text AS estado, metodo_pago::text AS metodo_pago,
              total::float8 AS total, creado_en, actualizado_en,
              direccion_envio, nombres_comprador
       FROM pedidos
       WHERE UPPER(codigo) = UPPER($1) AND LOWER(email_comprador) = LOWER($2)
       LIMIT 1`,
      [codigo, email]
    );
    return result.rows[0] ?? null;
  },

  /** Filtros del backoffice: texto libre (código o documento) + estado + método. */
  async listarAdmin(
    filtros: { busqueda: string; estado: string; metodo: string; pagina: number; limite: number }
  ): Promise<{ filas: PedidoAdminFila[]; total: number }> {
    const condiciones: string[] = [];
    const valores: unknown[] = [];
    if (filtros.busqueda) {
      valores.push(`%${filtros.busqueda.toUpperCase()}%`);
      const idx = valores.length;
      condiciones.push(
        `(UPPER(codigo) LIKE $${idx} OR UPPER(numero_documento_comprador) LIKE $${idx})`
      );
    }
    if (filtros.estado) {
      valores.push(filtros.estado);
      condiciones.push(`estado::text = $${valores.length}`);
    }
    if (filtros.metodo) {
      valores.push(filtros.metodo);
      condiciones.push(`metodo_pago::text = $${valores.length}`);
    }
    const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    const offset = (filtros.pagina - 1) * filtros.limite;

    const total = await pool.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM pedidos ${where}`,
      valores
    );
    const filas = await pool.query<PedidoAdminFila>(
      `SELECT id, codigo, estado::text AS estado, metodo_pago::text AS metodo_pago,
              total::float8 AS total, creado_en,
              nombres_comprador, apellidos_comprador, numero_documento_comprador,
              email_comprador, referencia_pago
       FROM pedidos ${where}
       ORDER BY creado_en DESC
       LIMIT ${filtros.limite} OFFSET ${offset}`,
      valores
    );
    return { filas: filas.rows, total: total.rows[0].total };
  },

  /** Detalle completo para el drawer del backoffice (valida existencia). */
  async obtenerPorId(pedidoId: string): Promise<PedidoDetalleAdminFila | null> {
    const result = await pool.query<PedidoDetalleAdminFila>(
      `SELECT id, codigo, estado::text AS estado, metodo_pago::text AS metodo_pago,
              total::float8 AS total, creado_en, actualizado_en,
              tipo_documento_comprador, numero_documento_comprador,
              nombres_comprador, apellidos_comprador, email_comprador,
              direccion_envio, tipo_comprobante::text AS tipo_comprobante,
              ruc_factura, razon_social_factura, referencia_pago
       FROM pedidos WHERE id = $1 LIMIT 1`,
      [pedidoId]
    );
    return result.rows[0] ?? null;
  },

  /** Actualiza el estado fuera de transacción (transición del backoffice). */
  async actualizarEstado(pedidoId: string, estado: string): Promise<void> {
    await pool.query(
      `UPDATE pedidos SET estado = $2::estado_pedido_enum, actualizado_en = NOW() WHERE id = $1`,
      [pedidoId, estado]
    );
  },

  /** Registra una transición fuera de transacción (con autor real). */
  async registrarEstadoFuera(pedidoId: string, estado: string, usuarioId: string | null, motivo: string | null): Promise<void> {
    await pool.query(
      `INSERT INTO pedidos_estados (pedido_id, estado, usuario_id, motivo) VALUES ($1, $2::estado_pedido_enum, $3, $4)`,
      [pedidoId, estado, usuarioId, motivo]
    );
  },
};

/** Cabecera de pedido listada (cliente / admin / seguimiento). */
export interface PedidoListadoFila {
  id: string;
  codigo: string;
  estado: string;
  metodo_pago: string;
  total: number;
  creado_en: Date;
  actualizado_en: Date;
}

export interface PedidoAdminFila extends PedidoListadoFila {
  nombres_comprador: string;
  apellidos_comprador: string;
  numero_documento_comprador: string;
  email_comprador: string | null;
  referencia_pago: string | null;
}

export interface PedidoDetalleAdminFila extends PedidoAdminFila {
  tipo_documento_comprador: string;
  direccion_envio: string;
  tipo_comprobante: string;
  ruc_factura: string | null;
  razon_social_factura: string | null;
}

export interface EstadoHistorialFila {
  estado: string;
  usuario_email: string | null;
  motivo: string | null;
  creado_en: Date;
}

export interface ItemsPedidoFila {
  nombre: string;
  sku: string;
  precio_unitario: number;
  cantidad: number;
}
