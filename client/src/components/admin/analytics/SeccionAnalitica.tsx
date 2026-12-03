import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../../lib/utils';
import { formatearPrecio } from '../../../lib/storefront';
import type { DashboardAnalytics } from '../../../types/analytics.types';
import type { EstadoApi } from '../../../lib/useApiData';

export type RangoDias = 7 | 30;

const RANGOS: Array<{ dias: RangoDias; label: string }> = [
  { dias: 7, label: '7 días' },
  { dias: 30, label: '30 días' },
];

const ETIQUETAS_ESTADO: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  PAGADO: 'Pagado',
  EN_CAMINO: 'En camino',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

const COLORES_ESTADO: Record<string, string> = {
  PENDIENTE: '#b2b2b2',
  PAGADO: '#1a7f5a',
  EN_CAMINO: '#4ade80',
  ENTREGADO: '#24b47e',
  CANCELADO: '#dc2626',
};

const COMPACTO = new Intl.NumberFormat('es-PE', { notation: 'compact' });

interface SeccionAnaliticaProps {
  estado: EstadoApi<DashboardAnalytics>;
  rango: RangoDias;
  onRango: (rango: RangoDias) => void;
  onReintentar: () => void;
}

/** KPI card del dashboard comercial. */
function KpiCard({
  label,
  valor,
  sublabel,
  alerta,
}: {
  label: string;
  valor: string;
  sublabel: string;
  alerta?: boolean;
}): React.ReactElement {
  return (
    <div
      className={cn(
        'rounded-sm border bg-canvas p-md',
        alerta ? 'border-[#dc2626]/40' : 'border-hairline'
      )}
    >
      <p className="text-xs font-medium text-ink-mute">{label}</p>
      <p className={cn('mt-xs font-mono text-2xl font-semibold', alerta ? 'text-[#dc2626]' : 'text-ink')}>
        {valor}
      </p>
      <p className="mt-xxs text-xs text-ink-mute">{sublabel}</p>
    </div>
  );
}

/** Skeleton que calca la estructura de la sección analítica. */
function SkeletonAnalitica(): React.ReactElement {
  return (
    <div className="flex animate-pulse flex-col gap-md" aria-hidden="true">
      <div className="grid grid-cols-2 gap-md sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-sm border border-hairline bg-canvas" />
        ))}
      </div>
      <div className="grid gap-md lg:grid-cols-3">
        <div className="h-72 rounded-sm border border-hairline bg-canvas lg:col-span-2" />
        <div className="h-72 rounded-sm border border-hairline bg-canvas" />
      </div>
      <div className="grid gap-md lg:grid-cols-2">
        <div className="h-56 rounded-sm border border-hairline bg-canvas" />
        <div className="h-56 rounded-sm border border-hairline bg-canvas" />
      </div>
    </div>
  );
}

/** Tooltip del gráfico de ventas con importes en PEN. */
function TooltipVentas({
  activo,
  payload,
  label,
}: {
  activo?: boolean;
  payload?: Array<{ value: number; payload: { pedidos: number } }>;
  label?: string;
}): React.ReactElement | null {
  if (!activo || !payload?.length) return null;
  return (
    <div className="rounded-sm border border-hairline bg-canvas px-sm py-xs text-xs shadow-sm">
      <p className="font-mono font-semibold text-ink">{label}</p>
      <p className="text-ink-secondary">Ingresos: {formatearPrecio(payload[0].value)}</p>
      <p className="text-ink-mute">{payload[0].payload.pedidos} pedidos</p>
    </div>
  );
}

/** Tooltip del gráfico de distribución por estado. */
function TooltipEstados({
  activo,
  payload,
}: {
  activo?: boolean;
  payload?: Array<{ name: string; value: number }>;
}): React.ReactElement | null {
  if (!activo || !payload?.length) return null;
  const entrada = payload[0];
  return (
    <div className="rounded-sm border border-hairline bg-canvas px-sm py-xs text-xs shadow-sm">
      <p className="font-semibold text-ink">{ETIQUETAS_ESTADO[entrada.name] ?? entrada.name}</p>
      <p className="text-ink-mute">
        {entrada.value} pedido{entrada.value === 1 ? '' : 's'}
      </p>
    </div>
  );
}

/** Título común de bloque. */
function TituloBloque({ children }: { children: React.ReactNode }): React.ReactElement {
  return <h3 className="text-sm font-medium text-ink">{children}</h3>;
}

/** Sección analítica del dashboard (módulo analítico del backlog post-sprint 4). */
export function SeccionAnalitica({ estado, rango, onRango, onReintentar }: SeccionAnaliticaProps): React.ReactElement {
  return (
    <section aria-label="Métricas comerciales" className="mt-xxl">
      <div className="mb-lg flex flex-wrap items-center justify-between gap-sm">
        <h2 className="text-sm font-medium text-ink">Métricas comerciales</h2>
        <div className="flex gap-xs" role="group" aria-label="Rango de fechas">
          {RANGOS.map((opcion) => (
            <button
              key={opcion.dias}
              type="button"
              onClick={() => onRango(opcion.dias)}
              aria-pressed={rango === opcion.dias}
              className={cn(
                'rounded-sm border px-sm py-xxs text-xs font-medium transition-colors',
                rango === opcion.dias
                  ? 'border-canvas-night bg-canvas-night text-white'
                  : 'border-hairline bg-canvas text-ink-mute hover:border-hairline-strong hover:text-ink'
              )}
            >
              {opcion.label}
            </button>
          ))}
        </div>
      </div>

      {estado.status === 'loading' && <SkeletonAnalitica />}

      {estado.status === 'error' && (
        <div className="flex flex-col items-start gap-sm rounded-sm border border-hairline bg-canvas p-lg">
          <p className="text-sm font-medium text-ink">No pudimos cargar las métricas comerciales</p>
          <p className="text-xs text-ink-mute">{estado.message}</p>
          <button
            type="button"
            onClick={onReintentar}
            className="rounded-sm bg-primary px-md py-xs text-xs font-semibold text-on-primary transition-colors hover:bg-primary-deep"
          >
            Reintentar
          </button>
        </div>
      )}

      {estado.status === 'success' && <Analitica data={estado.data} />}
    </section>
  );
}

function Analitica({ data }: { data: DashboardAnalytics }): React.ReactElement {
  const { kpis } = data;

  return (
    <div className="flex flex-col gap-md">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-md sm:grid-cols-4">
        <KpiCard
          label="Ventas de hoy"
          valor={formatearPrecio(kpis.ventas_hoy)}
          sublabel="pedidos no cancelados"
        />
        <KpiCard label="Pedidos de hoy" valor={String(kpis.pedidos_hoy)} sublabel="recibidos hoy" />
        <KpiCard
          label="Ticket promedio"
          valor={formatearPrecio(kpis.ticket_promedio)}
          sublabel={`últimos ${data.rango_dias} días`}
        />
        <KpiCard
          label="Cancelados"
          valor={String(kpis.pedidos_cancelados)}
          sublabel={`últimos ${data.rango_dias} días`}
          alerta={kpis.pedidos_cancelados > 0}
        />
      </div>

      {/* Ventas por día + distribución por estado */}
      <div className="grid gap-md lg:grid-cols-3">
        <div className="rounded-sm border border-hairline bg-canvas p-md lg:col-span-2">
          <TituloBloque>Ingresos por día</TituloBloque>
          <div className="mt-md h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.ventas_por_dia} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ededed" vertical={false} />
                <XAxis
                  dataKey="fecha"
                  tick={{ fontSize: 10, fill: '#707070' }}
                  tickFormatter={(v: string) => v.slice(5)}
                  interval="preserveStartEnd"
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#707070' }}
                  tickFormatter={(v: number) => COMPACTO.format(v)}
                  width={48}
                />
                <Tooltip content={<TooltipVentas />} cursor={{ fill: '#fafafa' }} />
                <Bar dataKey="ingresos" fill="#24b47e" radius={[3, 3, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-sm border border-hairline bg-canvas p-md">
          <TituloBloque>Pedidos por estado</TituloBloque>
          <div className="mt-md h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.pedidos_por_estado}
                  dataKey="cantidad"
                  nameKey="estado"
                  innerRadius="55%"
                  outerRadius="85%"
                  paddingAngle={2}
                  stroke="#ffffff"
                >
                  {data.pedidos_por_estado.map((entrada) => (
                    <Cell key={entrada.estado} fill={COLORES_ESTADO[entrada.estado] ?? '#b2b2b2'} />
                  ))}
                </Pie>
                <Tooltip content={<TooltipEstados />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-sm flex flex-col gap-xxs">
            {data.pedidos_por_estado.map((entrada) => (
              <li key={entrada.estado} className="flex items-center gap-xs text-xs text-ink-mute">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: COLORES_ESTADO[entrada.estado] ?? '#b2b2b2' }}
                  aria-hidden="true"
                />
                <span className="text-ink-secondary">{ETIQUETAS_ESTADO[entrada.estado] ?? entrada.estado}</span>
                <span className="ml-auto font-mono">{entrada.cantidad}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Top productos + alertas de stock */}
      <div className="grid gap-md lg:grid-cols-2">
        <div className="rounded-sm border border-hairline bg-canvas p-md">
          <TituloBloque>Top productos por ingresos</TituloBloque>
          <ul className="mt-md flex flex-col">
            {data.top_productos.length === 0 && (
              <li className="py-md text-center text-xs text-ink-mute">
                Aún no hay ventas registradas en el rango.
              </li>
            )}
            {data.top_productos.map((producto, indice) => (
              <li
                key={producto.sku}
                className="flex items-center gap-sm border-b border-hairline-cool py-xs last:border-b-0"
              >
                <span className="w-4 shrink-0 font-mono text-xs text-ink-faint">{indice + 1}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-ink-secondary" title={producto.nombre}>
                  {producto.nombre}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-ink-mute">{producto.sku}</span>
                <span className="w-14 shrink-0 text-right font-mono text-xs text-ink-secondary">
                  ×{producto.unidades}
                </span>
                <span className="w-24 shrink-0 text-right font-mono text-xs font-semibold text-ink">
                  {formatearPrecio(producto.ingresos)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-sm border border-hairline bg-canvas p-md">
          <TituloBloque>Alertas de stock</TituloBloque>
          {data.stock_critico.length === 0 ? (
            <p className="mt-md text-xs text-ink-mute">
              Ningún producto activo está en o bajo su stock mínimo. 👍
            </p>
          ) : (
            <>
              <p className="mt-xs flex items-center gap-xs text-xs text-[#dc2626]">
                <AlertTriangle size={14} aria-hidden="true" />
                {data.stock_critico.length} producto{data.stock_critico.length === 1 ? '' : 's'} en o bajo el mínimo
              </p>
              <ul className="mt-md flex flex-col">
                {data.stock_critico.map((producto) => (
                  <li
                    key={producto.producto_id}
                    className="flex items-center gap-sm border-b border-hairline-cool py-xs last:border-b-0"
                  >
                    <span className="min-w-0 flex-1 truncate text-xs text-ink-secondary" title={producto.nombre}>
                      {producto.nombre}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-ink-mute">{producto.sku}</span>
                    <span
                      className={cn(
                        'shrink-0 font-mono text-xs font-semibold',
                        producto.stock_actual === 0 ? 'text-[#dc2626]' : 'text-ink-secondary'
                      )}
                    >
                      {producto.stock_actual}/{producto.stock_minimo}
                    </span>
                    <Link
                      to={`/admin/reposiciones/nueva?producto_id=${producto.producto_id}`}
                      className="flex shrink-0 items-center gap-xxs rounded-sm border border-hairline px-xs py-xxs text-[11px] font-semibold text-primary-ink transition-colors hover:border-primary hover:bg-primary/10"
                      aria-label={`Reponer ${producto.sku}`}
                    >
                      Reponer
                      <ArrowRight size={12} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
