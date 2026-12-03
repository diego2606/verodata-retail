import pool from '../../../config/db';

/**
 * Fila cruda del carrito (JOIN productos + inventario).
 * `precio_unitario` es el precio vigente al consultar: oferta si existe,
 * regular si no. El snapshot fiscal ocurre en `pedido_items` (HU018), no aquí.
 */
export interface CarritoItemFila {
  producto_id: string;
  sku: string;
  nombre: string;
  /** HU035: nombre del Producto Padre (modelo) para mostrar en el carrito. */
  modelo_nombre: string | null;
  atributos: Record<string, string> | null;
  imagen_url: string | null;
  precio_regular: number;
  precio_oferta: number | null;
  precio_unitario: number;
  cantidad: number;
  stock: number;
}

/** Fila de validación de un producto antes de mutar el carrito. */
export interface ProductoValidoFila {
  id: string;
  activo: boolean;
  stock: number;
}

const SELECT_ITEMS = `
  SELECT
    ci.producto_id,
    p.sku,
    p.nombre,
    pm.nombre                    AS modelo_nombre,
    p.atributos,
    p.imagen_url,
    p.precio_regular::float8       AS precio_regular,
    p.precio_oferta::float8        AS precio_oferta,
    COALESCE(p.precio_oferta, p.precio_regular)::float8 AS precio_unitario,
    ci.cantidad,
    COALESCE(i.stock_actual, 0)::int AS stock
  FROM carrito_items ci
  INNER JOIN productos p ON p.id = ci.producto_id AND p.activo = TRUE
  LEFT JOIN inventario i ON i.producto_id = p.id
  LEFT JOIN productos_modelo pm ON pm.id = p.modelo_id
`;

export const carritoRepository = {
  /** Devuelve el id del carrito del usuario, creándolo si no existe (race-safe). */
  async obtenerOCrearId(usuarioId: string): Promise<string> {
    await pool.query(
      'INSERT INTO carritos (usuario_id) VALUES ($1) ON CONFLICT (usuario_id) DO NOTHING',
      [usuarioId]
    );
    const result = await pool.query<{ id: string }>(
      'SELECT id FROM carritos WHERE usuario_id = $1 LIMIT 1',
      [usuarioId]
    );
    return result.rows[0].id;
  },

  /** Items del carrito con datos del SKU y stock vigente (solo productos activos). */
  async listarItems(carritoId: string): Promise<CarritoItemFila[]> {
    const result = await pool.query<CarritoItemFila>(
      `${SELECT_ITEMS} WHERE ci.carrito_id = $1 ORDER BY ci.agregado_en ASC, ci.id ASC`,
      [carritoId]
    );
    return result.rows;
  },

  /** Valida existencia, vigencia y stock de un producto antes de mutar. */
  async validarProducto(productoId: string): Promise<ProductoValidoFila | null> {
    const result = await pool.query<ProductoValidoFila>(
      `SELECT p.id, p.activo, COALESCE(i.stock_actual, 0)::int AS stock
       FROM productos p
       LEFT JOIN inventario i ON i.producto_id = p.id
       WHERE p.id = $1
       LIMIT 1`,
      [productoId]
    );
    return result.rows[0] ?? null;
  },

  /**
   * Inserta o suma cantidades con tope de stock físico en la propia consulta
   * (LEAST): imposible exceder `stock` ni siquiera con sumas acumuladas.
   * Devuelve la cantidad final efectiva.
   */
  async upsertItem(
    carritoId: string,
    productoId: string,
    cantidad: number,
    stock: number
  ): Promise<number> {
    const result = await pool.query<{ cantidad: number }>(
      `INSERT INTO carrito_items (carrito_id, producto_id, cantidad)
       VALUES ($1, $2, $3)
       ON CONFLICT (carrito_id, producto_id)
       DO UPDATE SET cantidad = LEAST(carrito_items.cantidad + EXCLUDED.cantidad, $4::int)
       RETURNING cantidad`,
      [carritoId, productoId, cantidad, stock]
    );
    return result.rows[0].cantidad;
  },

  /** HU020 CA02: rechaza en el service si `cantidad` > stock; aquí solo actualiza. */
  async actualizarCantidad(
    carritoId: string,
    productoId: string,
    cantidad: number
  ): Promise<number | null> {
    const result = await pool.query<{ cantidad: number }>(
      'UPDATE carrito_items SET cantidad = $3 WHERE carrito_id = $1 AND producto_id = $2 RETURNING cantidad',
      [carritoId, productoId, cantidad]
    );
    return result.rows[0]?.cantidad ?? null;
  },

  /** Elimina un ítem. Devuelve true si existía. */
  async eliminarItem(carritoId: string, productoId: string): Promise<boolean> {
    const result = await pool.query(
      'DELETE FROM carrito_items WHERE carrito_id = $1 AND producto_id = $2',
      [carritoId, productoId]
    );
    return (result.rowCount ?? 0) > 0;
  },

  /** Vacía el carrito (se usa tras generar un pedido, ola de checkout). */
  async limpiar(carritoId: string): Promise<void> {
    await pool.query('DELETE FROM carrito_items WHERE carrito_id = $1', [carritoId]);
  },
};
