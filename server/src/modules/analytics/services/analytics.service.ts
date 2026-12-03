import { analyticsRepository, VentaDiaRow, TopProductoRow, StockCriticoRow } from '../repositories/analytics.repository';
import { ApiResponse } from '../../../shared/types/api.types';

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
  /** Deltas del diseño: comparación contra el día/periodo anterior. */
  comparacion: {
    /** Ventas de hoy vs. ayer (porcentaje). */
    ventas_hoy: { actual: number; anterior: number; pct: number | null };
    /** Pedidos de hoy vs. ayer (diferencia absoluta). */
    pedidos_hoy: { actual: number; anterior: number; delta: number | null };
    /** Ticket promedio del rango vs. el periodo anterior equivalente (porcentaje). */
    ticket_promedio: { actual: number; anterior: number; pct: number | null };
  };
  ventas_por_dia: SerieVentaDia[];
  pedidos_por_estado: Array<{ estado: string; cantidad: number }>;
  top_productos: Array<{ sku: string; nombre: string; unidades: number; ingresos: number; unidades_anterior: number }>;
  stock_critico: StockCriticoRow[];
}

/** Clave YYYY-MM-DD de una fecha local (sin desfases de zona). */
function claveFecha(fecha: Date): string {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Rellena la serie con los días del rango que no tuvieron ventas (ingresos 0),
 * de lo más antiguo a hoy. Función pura, exportada para pruebas.
 */
export function completarSerieDias(
  dias: number,
  filas: VentaDiaRow[],
  hoy = new Date()
): SerieVentaDia[] {
  const mapa = new Map(filas.map((fila) => [fila.fecha, fila]));
  const serie: SerieVentaDia[] = [];
  for (let atras = dias - 1; atras >= 0; atras--) {
    const dia = new Date(hoy);
    dia.setDate(dia.getDate() - atras);
    const clave = claveFecha(dia);
    const fila = mapa.get(clave);
    serie.push({
      fecha: clave,
      ingresos: fila?.ingresos ?? 0,
      pedidos: fila?.pedidos ?? 0,
    });
  }
  return serie;
}

/**
 * Delta porcentual con un decimal ("↑ 12.8% vs. ayer"), como en el diseño.
 * Sin línea base (periodo anterior = 0) no hay comparación posible → null.
 * Función pura, exportada para pruebas.
 */
export function calcularDeltaPct(actual: number, anterior: number): number | null {
  if (anterior <= 0) return null;
  return Math.round(((actual - anterior) / anterior) * 1000) / 10;
}

export const analyticsService = {
  /** Módulo analítico del dashboard (HUs del backlog post-sprint 4). */
  async obtenerDashboard(dias: number): Promise<ApiResponse<DashboardAnalytics>> {
    const [ventasFilas, kpis, estados, top, stockCritico, diaAnterior, ticketAnterior] =
      await Promise.all([
        analyticsRepository.ventasPorDia(dias),
        analyticsRepository.obtenerKpis(dias),
        analyticsRepository.pedidosPorEstado(dias),
        analyticsRepository.topProductos(dias),
        analyticsRepository.stockCritico(),
        analyticsRepository.comparacionDiaAnterior(),
        analyticsRepository.ticketPeriodoAnterior(dias),
      ]);

    return {
      success: true,
      message: 'Métricas del dashboard',
      data: {
        rango_dias: dias,
        kpis: {
          ventas_hoy: kpis.ingresos_hoy,
          pedidos_hoy: kpis.pedidos_hoy,
          ticket_promedio: kpis.ticket_promedio,
          pedidos_cancelados: kpis.cancelados_rango,
        },
        comparacion: {
          ventas_hoy: {
            actual: kpis.ingresos_hoy,
            anterior: diaAnterior.ingresos_ayer,
            pct: calcularDeltaPct(kpis.ingresos_hoy, diaAnterior.ingresos_ayer),
          },
          pedidos_hoy: {
            actual: kpis.pedidos_hoy,
            anterior: diaAnterior.pedidos_ayer,
            delta:
              diaAnterior.pedidos_ayer > 0 || kpis.pedidos_hoy > 0
                ? kpis.pedidos_hoy - diaAnterior.pedidos_ayer
                : null,
          },
          ticket_promedio: {
            actual: kpis.ticket_promedio,
            anterior: ticketAnterior.ticket_anterior,
            pct: calcularDeltaPct(kpis.ticket_promedio, ticketAnterior.ticket_anterior),
          },
        },
        ventas_por_dia: completarSerieDias(dias, ventasFilas),
        pedidos_por_estado: estados.map((fila) => ({
          estado: fila.estado,
          cantidad: fila.cantidad,
        })),
        top_productos: top.map((fila: TopProductoRow) => ({
          sku: fila.sku,
          nombre: fila.nombre,
          unidades: fila.unidades,
          ingresos: fila.ingresos,
          unidades_anterior: fila.unidades_anterior,
          imagen_url: fila.imagen_url,
        })),
        stock_critico: stockCritico.map((fila) => ({
          producto_id: fila.producto_id,
          sku: fila.sku,
          nombre: fila.nombre,
          stock_actual: fila.stock_actual,
          stock_minimo: fila.stock_minimo,
        })),
      },
    };
  },
};
