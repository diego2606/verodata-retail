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

export interface DiaAnteriorRow {
  ingresos_ayer: number;
  pedidos_ayer: number;
}

export interface TicketAnteriorRow {
  ticket_anterior: number;
}

export interface TopProductoRow {
  sku: string;
  nombre: string;
  unidades: number;
  ingresos: number;
  /** HU012 (mejora de diseño): unidades del periodo anterior para la tendencia ↑/↓. */
  unidades_anterior: number;
  /** Miniatura del diseño (imagen principal del SKU). */
  imagen_url: string | null;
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

  /** Top 5 productos por ingresos (usa el snapshot histórico de pedido_items),
   *  con las unidades del periodo inmediatamente anterior (deltas del diseño). */
  async topProductos(dias: number): Promise<TopProductoRow[]> {
    const result = await pool.query<TopProductoRow>(
      `WITH ventas AS (
         SELECT pi.sku_historico AS sku,
                pi.nombre_historico AS nombre,
                pi.cantidad,
                pi.cantidad * pi.precio_unitario_historico AS ingreso,
                p.creado_en
           FROM pedido_items pi
           INNER JOIN pedidos p ON p.id = pi.pedido_id
          WHERE p.estado <> 'CANCELADO'
            AND p.creado_en >= CURRENT_DATE - (2 * $1::int - 1)
       )
       SELECT a.sku, a.nombre, a.unidades::int AS unidades,
              a.ingresos::float8 AS ingresos,
              COALESCE(b.unidades, 0)::int AS unidades_anterior,
              pr.imagen_url
         FROM (
           SELECT sku, MAX(nombre) AS nombre,
                  SUM(cantidad) AS unidades,
                  SUM(ingreso) AS ingresos
             FROM ventas
            WHERE creado_en >= CURRENT_DATE - ($1::int - 1)
            GROUP BY sku
         ) a
         LEFT JOIN (
           SELECT sku, SUM(cantidad) AS unidades
             FROM ventas
            WHERE creado_en < CURRENT_DATE - ($1::int - 1)
            GROUP BY sku
         ) b ON b.sku = a.sku
         LEFT JOIN productos pr ON pr.sku = a.sku
        ORDER BY a.ingresos DESC
        LIMIT 5`,
      [dias]
    );
    return result.rows;
  },

  /** Deltas del diseño: ventas y pedidos del día anterior (para "↑ x% vs. ayer"). */
  async comparacionDiaAnterior(): Promise<DiaAnteriorRow> {
    const result = await pool.query<DiaAnteriorRow>(
      `SELECT
         COALESCE(SUM(total) FILTER (WHERE creado_en::date = CURRENT_DATE - 1), 0)::float8 AS ingresos_ayer,
         COUNT(*) FILTER (WHERE creado_en::date = CURRENT_DATE - 1)::int AS pedidos_ayer
        FROM pedidos
       WHERE estado <> 'CANCELADO'
         AND creado_en::date >= CURRENT_DATE - 1`
    );
    return result.rows[0];
  },

  /** Ticket promedio del periodo inmediatamente anterior al rango ("↑ 4.2% vs. periodo anterior"). */
  async ticketPeriodoAnterior(dias: number): Promise<TicketAnteriorRow> {
    const result = await pool.query<TicketAnteriorRow>(
      `SELECT COALESCE(AVG(total), 0)::float8 AS ticket_anterior
         FROM pedidos
        WHERE estado <> 'CANCELADO'
          AND creado_en >= CURRENT_DATE - (2 * $1::int - 1)
          AND creado_en < CURRENT_DATE - ($1::int - 1)`,
      [dias]
    );
    return result.rows[0];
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
