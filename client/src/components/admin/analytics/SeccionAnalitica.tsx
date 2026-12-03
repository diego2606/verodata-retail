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
  PENDIENTE: '#707070',
  PAGADO: '#1a7f5a',
  EN_CAMINO: '#4ade80',
  ENTREGADO: '#24b47e',
  CANCELADO: '#dc2626',
};

const COMPACTO = new Intl.NumberFormat('es-PE', { notation: 'compact' });

/** Fecha corta "04 nov" para el subtítulo del rango. */
function fechaCorta(valor: Date): string {
  return valor.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' });
}

/** Caption de delta del diseño: "↑ 12.8% vs. ayer" (verde) / "↓ 3.2%" (rojo). */
interface Delta {
  texto: string;
  positivo: boolean;
}

function flecha(valor: number): string {
  return valor >= 0 ? '↑' : '↓';
}

function captionDelta(valor: number | null, sufijo: string, esMonto: boolean): Delta | undefined {
  if (valor === null) return undefined;
  const formateado = esMonto ? `${Math.abs(valor).toFixed(1)}%` : `${Math.abs(valor).toFixed(1)}%`;
  return {
    texto: `${flecha(valor)} ${formateado} ${sufijo}`,
    positivo: valor >= 0,
  };
}

function captionAbsoluta(delta: number | null, sustantivo: string): Delta | undefined {
  if (delta === null) return undefined;
  const signo = delta >= 0 ? '↑' : '↓';
  const cantidad = Math.abs(delta);
  return {
    texto: `${signo} ${cantidad} ${sustantivo} vs. ayer`,
    positivo: delta >= 0,
  };
}

interface SeccionAnaliticaProps {
  estado: EstadoApi<DashboardAnalytics>;
  rango: RangoDias;
  onRango: (rango: RangoDias) => void;
  onReintentar: () => void;
}

/** KPI card del dashboard comercial, con caption de delta del diseño. */
function KpiCard({
  label,
  valor,
  sublabel,
  delta,
  alerta,
}: {
  label: string;
  valor: string;
  sublabel: string;
  delta?: Delta;
  alerta?: boolean;
}): React.ReactElement {
  return (
    <div
      className={cn(
        'flex flex-col gap-md rounded-sm border bg-canvas p-lg',
        alerta ? 'border-[#dc2626]/40' : 'border-hairline'
      )}
    >
      <p className="text-xs font-medium text-ink-mute">{label}</p>
      <p className={cn('font-mono text-2xl font-semibold', alerta ? 'text-[#dc2626]' : 'text-ink')}>
        {valor}
      </p>
      {delta ? (
        <p
          className={cn('text-[11px] font-medium', delta.positivo ? 'text-[#1a7f5a]' : 'text-[#dc2626]')}
        >
          {delta.texto}
        </p>
      ) : (
        <p className="text-[11px] text-ink-mute">{sublabel}</p>
      )}
    </div>
  );
}

/** Skeleton que calca la estructura de la sección analítica. */
function SkeletonAnalitica(): React.ReactElement {
  return (
    <div className="flex animate-pulse flex-col gap-xl" aria-hidden="true">
      <div className="grid grid-cols-2 gap-lg sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-[129px] rounded-sm border border-hairline bg-canvas" />
        ))}
      </div>
      <div className="grid gap-xl lg:grid-cols-3">
        <div className="h-[374px] rounded-sm border border-hairline bg-canvas lg:col-span-2" />
        <div className="h-[374px] rounded-sm border border-hairline bg-canvas" />
      </div>
      <div className="grid gap-xl lg:grid-cols-2">
        <div className="h-[471px] rounded-sm border border-hairline bg-canvas" />
        <div className="h-[471px] rounded-sm border border-hairline bg-canvas" />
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

/** Título común de bloque con subtítulo opcional. */
function TituloBloque({ children, subtitulo }: { children: React.ReactNode; subtitulo?: string }): React.ReactElement {
  return (
    <div>
      <h3 className="text-[18px] font-medium leading-tight text-ink">{children}</h3>
      {subtitulo && <p className="mt-xxs text-[11px] text-ink-mute">{subtitulo}</p>}
    </div>
  );
}

/** Tendencia de un top producto: ↑ verde, ↓ rojo, estable gris. */
function tendenciaDe(unidades: number, anterior: number): { simbolo: string; color: string } {
  if (unidades > anterior) return { simbolo: '↑', color: 'text-[#1a7f5a]' };
  if (unidades < anterior) return { simbolo: '↓', color: 'text-[#dc2626]' };
  return { simbolo: '·', color: 'text-ink-mute' };
}

/** Sección analítica del dashboard con los deltas del diseño. */
export function SeccionAnalitica({ estado, rango, onRango, onReintentar }: SeccionAnaliticaProps): React.ReactElement {
  const hoy = new Date();
  const inicio = new Date(hoy);
  inicio.setDate(hoy.getDate() - (rango - 1));
  const periodo = `${fechaCorta(inicio)} – ${fechaCorta(hoy)} ${hoy.getFullYear()} · Comparado con los ${rango} días`;

  return (
    <section aria-label="Métricas comerciales" className="flex flex-col gap-xl">
      <div className="flex flex-wrap items-end justify-between gap-sm">
        <div>
          <h2 className="text-display-md font-medium text-ink">El pulso de tu negocio</h2>
          <p className="mt-xxs text-[13px] text-ink-mute">{periodo}</p>
        </div>
        <div className="flex items-center gap-xs" role="group" aria-label="Rango de fechas">
          <div className="flex gap-1 rounded-sm border border-hairline bg-canvas-soft p-1">
            {RANGOS.map((opcion) => (
              <button
                key={opcion.dias}
                type="button"
                onClick={() => onRango(opcion.dias)}
                aria-pressed={rango === opcion.dias}
                className={cn(
                  'rounded-xs px-sm py-1 text-xs font-medium transition-colors',
                  rango === opcion.dias
                    ? 'bg-primary text-on-primary'
                    : 'text-ink-mute hover:text-ink'
                )}
              >
                {opcion.dias}d
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onReintentar}
            className="rounded-sm border border-hairline bg-canvas px-md py-xs text-xs font-medium text-ink transition-colors hover:border-hairline-strong"
          >
            Actualizar
          </button>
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
  const { kpis, comparacion } = data;
  const totalRango = data.ventas_por_dia.reduce((suma, dia) => suma + dia.ingresos, 0);
  const hoySerie = data.ventas_por_dia[data.ventas_por_dia.length - 1];

  return (
    <div className="flex flex-col gap-xl">
      {/* KPIs con deltas (diseño) */}
      <div className="grid grid-cols-2 gap-lg sm:grid-cols-4">
        <KpiCard
          label="Ventas de hoy"
          valor={formatearPrecio(kpis.ventas_hoy)}
          sublabel="sin comparación"
          delta={captionDelta(comparacion.ventas_hoy.pct, 'vs. ayer', true)}
        />
        <KpiCard
          label="Pedidos de hoy"
          valor={String(kpis.pedidos_hoy)}
          sublabel="sin comparación"
          delta={captionAbsoluta(comparacion.pedidos_hoy.delta, 'pedidos')}
        />
        <KpiCard
          label={`Ticket promedio · ${data.rango_dias}d`}
          valor={formatearPrecio(kpis.ticket_promedio)}
          sublabel="sin comparación"
          delta={captionDelta(comparacion.ticket_promedio.pct, 'vs. periodo anterior', true)}
        />
        <KpiCard
          label="Cancelados"
          valor={String(kpis.pedidos_cancelados)}
          sublabel={kpis.pedidos_cancelados > 0 ? 'Requiere seguimiento' : `últimos ${data.rango_dias} días`}
          alerta={kpis.pedidos_cancelados > 0}
        />
      </div>

      {/* Ventas por día + distribución por estado */}      <div className="grid gap-xl lg:grid-cols-3">
        <div className="flex flex-col gap-lg rounded-sm border border-hairline bg-canvas p-xl lg:col-span-2">
          <div className="flex items-start justify-between gap-md">
            <TituloBloque subtitulo={`${data.rango_dias} días · Ventas confirmadas`}>
              Ingresos por día
            </TituloBloque>
            <p className="text-[22px] font-medium leading-tight text-ink">{formatearPrecio(totalRango)}</p>
          </div>
          <div className="h-[214px]">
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
                <Bar dataKey="ingresos" radius={[3, 3, 0, 0]} maxBarSize={28}>
                  {data.ventas_por_dia.map((dia, indice) => (
                    <Cell
                      key={dia.fecha}
                      fill={indice === data.ventas_por_dia.length - 1 ? '#3ecf8e' : '#24b47e'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {hoySerie && (
            <div className="flex items-center gap-sm">
              <span className="rounded-full bg-[#ecfdf5] px-sm py-xxs text-[11px] text-[#1a7f5a]">HOY</span>
              <p className="font-mono text-xs text-ink">
                {hoySerie.fecha} · {formatearPrecio(hoySerie.ingresos)} · {hoySerie.pedidos} pedidos
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-lg rounded-sm border border-hairline bg-canvas p-xl">
          <TituloBloque>Pedidos por estado</TituloBloque>
          <div className="flex items-center gap-xl">
            <div className="relative shrink-0" style={{ width: 156, height: 156 }}>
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
                      <Cell key={entrada.estado} fill={COLORES_ESTADO[entrada.estado] ?? '#707070'} />
                    ))}
                  </Pie>
                  <Tooltip content={<TooltipEstados />} />
                </PieChart>
              </ResponsiveContainer>
              {/* Número central de la dona (diseño) */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <p className="font-mono text-2xl font-medium text-ink">
                  {data.pedidos_por_estado.reduce((suma, e) => suma + e.cantidad, 0)}
                </p>
                <p className="text-[11px] text-ink-mute">pedidos</p>
              </div>
            </div>
            {/* Leyenda por volumen, al lado de la dona (diseño) */}
            <ul className="flex min-w-0 flex-1 flex-col gap-md">
              {[...data.pedidos_por_estado]
                .sort((a, b) => b.cantidad - a.cantidad)
                .map((entrada) => (
                  <li key={entrada.estado} className="flex items-center gap-sm text-[13px]">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: COLORES_ESTADO[entrada.estado] ?? '#707070' }}
                      aria-hidden="true"
                    />
                    <span className="flex-1 truncate text-ink">{ETIQUETAS_ESTADO[entrada.estado] ?? entrada.estado}</span>
                    <span className="shrink-0 font-mono text-ink">{entrada.cantidad}</span>
                  </li>
                ))}
            </ul>
          </div>
          <div className="flex flex-col gap-sm">
            <p className="text-[11px] text-ink-mute">Estados ordenados por volumen.</p>
            <p className="text-[11px] text-ink-mute">Distribución ilustrativa del rango.</p>
          </div>
        </div>
      </div>

      {/* Notas del rango (diseño) */}
      <p className="text-[11px] text-ink-mute">
        Última actualización: {new Date().toLocaleString('es-PE')} · Deltas calculados contra el
        periodo inmediatamente anterior.
      </p>
    </div>
  );
}

/**
 * "Actividad reciente" del diseño: Top productos + Stock crítico. Va como
 * bloque separado (debajo de los Indicadores del negocio), por eso es un
 * componente propio con su propio estado de carga.
 */
export function ActividadReciente({
  estado,
}: {
  estado: EstadoApi<DashboardAnalytics>;
}): React.ReactElement | null {
  if (estado.status === 'loading') {
    return (
      <div className="grid animate-pulse gap-xl lg:grid-cols-2" aria-hidden="true">
        <div className="h-[471px] rounded-sm border border-hairline bg-canvas" />
        <div className="h-[471px] rounded-sm border border-hairline bg-canvas" />
      </div>
    );
  }

  // En error, el banner principal de la sección analítica ya comunica y
  // ofrece reintento; aquí no duplicamos el mensaje.
  if (estado.status !== 'success') return null;

  const data = estado.data;
  return (
    <div className="grid gap-xl lg:grid-cols-2">
      <div className="flex flex-col gap-lg rounded-sm border border-hairline bg-canvas p-xl">
        <div className="flex items-center justify-between gap-sm">
          <TituloBloque>Top productos</TituloBloque>
          <Link to="/admin/products" className="text-[13px] text-primary-ink hover:underline">
            Ver productos →
          </Link>
        </div>
        {/* Cabecera de columnas (diseño) */}
        <div className="flex items-center gap-sm text-[11px] uppercase tracking-wide text-ink-mute">
          <span className="min-w-0 flex-1 truncate">Producto / SKU</span>
          <span className="w-11 shrink-0">Ud.</span>
          <span className="w-[106px] shrink-0 text-right">Ingresos</span>
        </div>
        <ul className="mt-lg flex flex-col">
          {data.top_productos.length === 0 && (
            <li className="py-md text-center text-xs text-ink-mute">
              Aún no hay ventas registradas en el rango.
            </li>
          )}
          {data.top_productos.map((producto) => {
            const tendencia = tendenciaDe(producto.unidades, producto.unidades_anterior);
            return (
              <li
                key={producto.sku}
                className="flex min-h-[56px] items-center gap-md border-b border-hairline-cool py-sm last:border-b-0"
              >
                {/* Miniatura 40×40 radio 6 (diseño) */}
                <img
                  src={producto.imagen_url ?? '/brand/logo-verodata.svg'}
                  alt={producto.nombre}
                  className="h-10 w-10 shrink-0 rounded-xs border border-hairline object-cover"
                  loading="lazy"
                />
                {/* Nombre y SKU (columna del diseño) */}
                <span className="flex min-w-0 flex-1 flex-col gap-xs">
                  <span className="truncate text-[13px] font-medium text-ink" title={producto.nombre}>
                    {producto.nombre}
                  </span>
                  <span className="truncate font-mono text-[11px] text-ink-mute">{producto.sku}</span>
                </span>
                <span
                  className={cn('w-11 shrink-0 text-right font-mono text-[13px]', tendencia.color)}
                  title="Unidades vs. periodo anterior"
                >
                  {producto.unidades} {tendencia.simbolo}
                </span>
                <span className="w-[106px] shrink-0 text-right font-mono text-[13px] text-ink">
                  {formatearPrecio(producto.ingresos)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="rounded-sm border border-hairline bg-canvas p-md">
        <div className="flex items-center justify-between gap-sm">
          <TituloBloque subtitulo="Agotados primero. Prioriza lo que necesita repos.">
            Stock crítico
          </TituloBloque>
          {data.stock_critico.length > 0 && (
            <span className="rounded-full bg-[#fff7ed] px-sm py-xxs text-[11px] text-[#b45309]">
              {data.stock_critico.length} alertas
            </span>
          )}
        </div>
        {data.stock_critico.length === 0 ? (
          <p className="mt-lg text-xs text-ink-mute">
            Ningún producto activo está en o bajo su stock mínimo. 👍
          </p>
        ) : (
          <>
            <ul className="flex flex-col">
              {data.stock_critico.map((producto) => (
                <li
                  key={producto.producto_id}
                  className="flex min-h-[56px] items-center gap-md border-b border-hairline-cool py-sm last:border-b-0"
                >
                  <span className="min-w-0 flex-1 truncate text-xs text-ink-secondary" title={producto.nombre}>
                    {producto.nombre}
                    <span className="ml-1 font-mono text-[11px] text-ink-mute">
                      · Stock {producto.stock_actual} / mín. {producto.stock_minimo}
                    </span>
                  </span>
                  {producto.stock_actual === 0 ? (
                    <span className="shrink-0 rounded-full bg-[#fef2f2] px-sm py-xxs text-[11px] text-[#dc2626]">
                      AGOTADO
                    </span>
                  ) : (
                    <span className="shrink-0 font-mono text-xs font-medium text-[#b45309]">
                      Faltan {producto.stock_minimo - producto.stock_actual}
                    </span>
                  )}
                  <Link
                    to={`/admin/reposiciones/nueva?producto_id=${producto.producto_id}`}
                    className="shrink-0 text-xs font-medium text-primary-ink transition-colors hover:underline"
                    aria-label={`Reponer ${producto.sku}`}
                  >
                    Reponer →
                  </Link>
                </li>
              ))}
            </ul>
            <Link to="/admin/inventory" className="mt-lg inline-block text-xs text-primary-ink hover:underline">
              Ver las {data.stock_critico.length} alertas →
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
