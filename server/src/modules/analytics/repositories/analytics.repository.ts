import pool from '../../../config/db';

/** Fila de la serie diaria de ventas (sin cancelados). */
export interface VentaDiaRow {
  /** YYYY-MM-DD (calculado en SQL para evitar desfases de zona horaria). */
  fecha: string;
  ingresos: number;
  pedidos: number;
}

export interface EstadoCantidadRow {
  estado: string;
  cantidad: number;
}

export interface TopProductoRow {
  sku: string;
  nombre: string;
  unidades: number;
  ingresos: number;
}

export interface StockCriticoRow {
  producto_id: string;
  sku: string;
  nombre: string;
  stock_actual: number;
  stock_minimo: number;
}

export interface KpisRow {
  ingresos_hoy: number;
  pedidos_hoy: number;
  ticket_promedio: number;
  cancelados_rango: number;
}

export const analyticsRepository = {
  /** Serie diaria de ingresos y pedidos del rango (los CANCELADO no cuentan como venta). */
  async ventasPorDia(dias: number): Promise<VentaDiaRow[]> {
    const result = await pool.query<VentaDiaRow>(
      `SELECT to_char(creado_en::date, 'YYYY-MM-DD') AS fecha,
              COALESCE(SUM(total), 0)::float8          AS ingresos,
              COUNT(*)::int                            AS pedidos
         FROM pedidos
        WHERE estado <> 'CANCELADO'
          AND creado_en >= CURRENT_DATE - ($1::int - 1)
        GROUP BY 1
        ORDER BY 1`,
      [dias]
    );
    return result.rows;
  },

  /** KPIs: hoy (ingresos/pedidos) y rango (ticket promedio, cancelados). */
  async obtenerKpis(dias: number): Promise<KpisRow> {
    const result = await pool.query<KpisRow>(
      `SELECT
         COALESCE(SUM(total) FILTER (WHERE creado_en::date = CURRENT_DATE), 0)::float8 AS ingresos_hoy,
         COUNT(*) FILTER (WHERE creado_en::date = CURRENT_DATE)::int                    AS pedidos_hoy,
         COALESCE(AVG(total) FILTER (WHERE estado <> 'CANCELADO'), 0)::float8           AS ticket_promedio,
         COUNT(*) FILTER (WHERE estado = 'CANCELADO')::int                              AS cancelados_rango
       FROM pedidos
        WHERE creado_en >= CURRENT_DATE - ($1::int - 1)`,
      [dias]
    );
    return result.rows[0];
  },

  /** Distribución de pedidos por estado dentro del rango (incluye CANCELADO). */
  async pedidosPorEstado(dias: number): Promise<EstadoCantidadRow[]> {
    const result = await pool.query<EstadoCantidadRow>(
      `SELECT estado::text AS estado, COUNT(*)::int AS cantidad
         FROM pedidos
        WHERE creado_en >= CURRENT_DATE - ($1::int - 1)
        GROUP BY 1
        ORDER BY cantidad DESC`,
      [dias]
    );
    return result.rows;
  },

  /** Top 5 productos por ingresos (usa el snapshot histórico de pedido_items). */
  async topProductos(dias: number): Promise<TopProductoRow[]> {
    const result = await pool.query<TopProductoRow>(
      `SELECT pi.sku_historico   AS sku,
              pi.nombre_historico AS nombre,
              SUM(pi.cantidad)::int AS unidades,
              SUM(pi.cantidad * pi.precio_unitario_historico)::float8 AS ingresos
         FROM pedido_items pi
         INNER JOIN pedidos p ON p.id = pi.pedido_id
        WHERE p.estado <> 'CANCELADO'
          AND p.creado_en >= CURRENT_DATE - ($1::int - 1)
        GROUP BY 1, 2
        ORDER BY ingresos DESC
        LIMIT 5`,
      [dias]
    );
    return result.rows;
  },

  /** HU012: productos activos con stock en o bajo el mínimo (para el panel de alertas). */
  async stockCritico(): Promise<StockCriticoRow[]> {
    const result = await pool.query<StockCriticoRow>(
      `SELECT p.id::text AS producto_id,
              p.sku,
              p.nombre,
              i.stock_actual::int AS stock_actual,
              i.stock_minimo::int AS stock_minimo
         FROM productos p
         INNER JOIN inventario i ON i.producto_id = p.id
        WHERE p.activo = TRUE
          AND i.stock_actual <= i.stock_minimo
        ORDER BY (i.stock_actual - i.stock_minimo) ASC, i.stock_actual ASC, p.nombre ASC
        LIMIT 8`
    );
    return result.rows;
  },
};
