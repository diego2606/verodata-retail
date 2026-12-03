/** Tipos del módulo analítico (espejo de `server/src/modules/analytics`). */

export interface SerieVentaDia {
  fecha: string;
  ingresos: number;
  pedidos: number;
}

export interface DashboardAnalytics {
  rango_dias: number;
  kpis: {
    ventas_hoy: number;
    pedidos_hoy: number;
    ticket_promedio: number;
    pedidos_cancelados: number;
  };
  ventas_por_dia: SerieVentaDia[];
  pedidos_por_estado: Array<{ estado: string; cantidad: number }>;
  top_productos: Array<{ sku: string; nombre: string; unidades: number; ingresos: number }>;
  stock_critico: Array<{
    producto_id: string;
    sku: string;
    nombre: string;
    stock_actual: number;
    stock_minimo: number;
  }>;
}
