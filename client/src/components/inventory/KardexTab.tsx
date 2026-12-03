import React, { useState } from 'react';
import { History } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Select, type SelectOption } from '../ui/Select';
import { useApiData, type EstadoApi } from '../../lib/useApiData';
import type { KardexPaginado, TipoMovimiento } from '../../types/product.types';

/** Etiquetas y estilos de los tipos de movimiento (kardex, HU023). */
const TIPOS: Record<TipoMovimiento, { label: string; badge: string; signo: string }> = {
  ENTRADA_REPOSICION: {
    label: 'Ingreso',
    badge: 'border-primary/40 bg-primary/10 text-primary-ink',
    signo: '+',
  },
  SALIDA_VENTA: {
    label: 'Venta',
    badge: 'border-retail-red/40 bg-retail-red/10 text-ink',
    signo: '−',
  },
  AJUSTE: {
    label: 'Ajuste',
    badge: 'border-hairline-strong bg-canvas-soft text-ink-mute',
    signo: '',
  },
};

const TIPO_FILTER_OPTIONS: SelectOption[] = [
  { value: '', label: 'Todos los tipos' },
  { value: 'ENTRADA_REPOSICION', label: 'Ingresos (reposición)' },
  { value: 'SALIDA_VENTA', label: 'Ventas' },
  { value: 'AJUSTE', label: 'Ajustes manuales' },
];

const FORMATO_FECHA = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'short',
  timeStyle: 'short',
});

/** Etiqueta legible de la fila: prioriza el motivo del operador; si no hay, la referencia. */
function referenciaTexto(fila: KardexPaginado['filas'][number]): string | null {
  if (fila.motivo) return fila.motivo;
  if (!fila.referencia_tipo) return null;
  const idCorto = fila.referencia_id ? ` · ${fila.referencia_id.slice(0, 8)}` : '';
  return `${fila.referencia_tipo}${idCorto}`;
}

function TablaSkeleton(): React.ReactElement {
  return (
    <div className="overflow-x-auto" aria-busy="true" aria-label="Cargando movimientos">
      <table className="w-full border-collapse">
        <tbody className="divide-y divide-hairline-cool">
          {Array.from({ length: 8 }).map((_, i) => (
            <tr key={i}>
              {[16, 10, 40, 8, 10, 28, 24].map((w, c) => (
                <td key={c} className="px-3 py-2.5">
                  <div className="h-3 rounded-full bg-hairline-cool animate-pulse" style={{ width: `${w}ch` }} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ErrorState({ onReintentar }: { onReintentar: () => void }): React.ReactElement {
  return (
    <div className="flex flex-col items-center gap-sm p-xxl text-center">
      <History size={28} className="text-ink-faint" aria-hidden="true" />
      <p className="text-sm font-medium text-ink">No pudimos cargar el kardex</p>
      <p className="text-xs text-ink-mute">Verifica tu conexión e inténtalo de nuevo.</p>
      <button
        type="button"
        onClick={onReintentar}
        className="rounded-sm bg-primary px-md py-xs text-xs font-semibold text-on-primary transition-colors hover:bg-primary-deep"
      >
        Reintentar
      </button>
    </div>
  );
}

function EmptyState({ conFiltros }: { conFiltros: boolean }): React.ReactElement {
  return (
    <div className="flex flex-col items-center gap-sm p-xxl text-center">
      <History size={28} className="text-ink-faint" aria-hidden="true" />
      <p className="text-sm font-medium text-ink">
        {conFiltros ? 'Sin movimientos con esos filtros' : 'Aún no hay movimientos registrados'}
      </p>
      <p className="max-w-sm text-xs text-ink-mute">
        {conFiltros
          ? 'Prueba ampliando el rango de fechas o cambiando el tipo de movimiento.'
          : 'Cada venta, reposición y ajuste de inventario quedará registrado aquí (HU023).'}
      </p>
    </div>
  );
}

interface FilaMovimientoProps {
  fila: KardexPaginado['filas'][number];
}

function FilaMovimiento({ fila }: FilaMovimientoProps): React.ReactElement {
  const tipo = TIPOS[fila.tipo] ?? TIPOS.AJUSTE;
  // El ajuste manual lleva su signo según la cantidad (positivo/negativo).
  const signo =
    fila.tipo === 'AJUSTE' ? (fila.cantidad > 0 ? '+' : '−') : tipo.signo;
  return (
    <tr className="transition-colors duration-150 hover:bg-canvas-soft">
      <td className="whitespace-nowrap px-3 py-2.5 text-xs text-ink-mute">
        {FORMATO_FECHA.format(new Date(fila.creado_en))}
      </td>
      <td className="px-3 py-2.5">
        <span className={cn('inline-flex rounded-xs border px-xs py-xxs text-xs leading-none', tipo.badge)}>
          {tipo.label}
        </span>
      </td>
      <td
        className={cn(
          'px-3 py-2.5 font-mono text-sm tabular-nums',
          fila.cantidad > 0 ? 'text-primary-ink' : fila.cantidad < 0 ? 'text-retail-red' : 'text-ink'
        )}
      >
        {signo}
        {Math.abs(fila.cantidad)}
      </td>
      <td className="px-3 py-2.5 font-mono text-sm tabular-nums text-ink">{fila.stock_resultante}</td>
      <td className="px-3 py-2.5">
        <p className="max-w-[280px] truncate text-sm text-ink" title={fila.nombre}>{fila.nombre}</p>
        <p className="font-mono text-xs text-ink-mute">{fila.sku}</p>
      </td>
      <td className="max-w-[240px] px-3 py-2.5">
        <p className="truncate text-xs text-ink-secondary" title={fila.motivo ?? undefined}>
          {referenciaTexto(fila) ?? '—'}
        </p>
      </td>
      <td className="max-w-[200px] truncate px-3 py-2.5 font-mono text-xs text-ink-mute">
        {fila.usuario_email ?? 'Sistema'}
      </td>
    </tr>
  );
}

/**
 * HU023 CA05: pestaña de solo lectura con el kardex de inventario.
 * Filtros por tipo y rango de fechas + paginación server-side.
 */
export function KardexTab(): React.ReactElement {
  const [tipo, setTipo] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [pagina, setPagina] = useState(1);
  const LIMITE = 25;

  const params = new URLSearchParams();
  params.set('pagina', String(pagina));
  params.set('limite', String(LIMITE));
  if (tipo) params.set('tipo', tipo);
  if (desde) params.set('desde', desde);
  if (hasta) params.set('hasta', hasta);

  const kardex = useApiData<KardexPaginado>(`/api/v1/inventory/movements?${params.toString()}`);
  const estado: EstadoApi<KardexPaginado> = kardex.estado;
  const totalPaginas =
    estado.status === 'success' ? Math.max(1, Math.ceil(estado.data.total / LIMITE)) : 1;

  const cambiarFiltro = <T,>(setter: (v: T) => void) => (valor: T) => {
    setter(valor);
    setPagina(1);
  };

  return (
    <div className="flex flex-col gap-md">
      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-sm">
        <Select
          value={tipo}
          onChange={cambiarFiltro<string>(setTipo)}
          options={TIPO_FILTER_OPTIONS}
          aria-label="Filtrar por tipo de movimiento"
          containerClassName="min-w-[220px]"
        />
        <label className="flex flex-col gap-xxs">
          <span className="font-mono text-[10px] uppercase tracking-widest text-ink-mute">Desde</span>
          <input
            type="date"
            value={desde}
            onChange={(e) => cambiarFiltro<string>(setDesde)(e.target.value)}
            aria-label="Fecha inicial del kardex"
            className="h-[38px] rounded-sm border border-hairline bg-canvas px-sm font-mono text-xs text-ink focus:border-primary focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-xxs">
          <span className="font-mono text-[10px] uppercase tracking-widest text-ink-mute">Hasta</span>
          <input
            type="date"
            value={hasta}
            onChange={(e) => cambiarFiltro<string>(setHasta)(e.target.value)}
            aria-label="Fecha final del kardex"
            className="h-[38px] rounded-sm border border-hairline bg-canvas px-sm font-mono text-xs text-ink focus:border-primary focus:outline-none"
          />
        </label>
        {(tipo || desde || hasta) && (
          <button
            type="button"
            onClick={() => {
              setTipo('');
              setDesde('');
              setHasta('');
              setPagina(1);
            }}
            className="h-[38px] rounded-sm px-md text-xs font-medium text-ink-mute transition-colors hover:bg-canvas-soft hover:text-ink"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-sm border border-hairline bg-canvas" aria-label="Kardex de inventario">
        {estado.status === 'loading' && <TablaSkeleton />}
        {estado.status === 'error' && <ErrorState onReintentar={kardex.recargar} />}
        {estado.status === 'success' && estado.data.filas.length === 0 && (
          <EmptyState conFiltros={Boolean(tipo || desde || hasta)} />
        )}
        {estado.status === 'success' && estado.data.filas.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-hairline bg-canvas-soft">
                  {['Fecha', 'Tipo', 'Cant.', 'Stock final', 'Producto', 'Motivo / Referencia', 'Registró'].map(
                    (label) => (
                      <th
                        key={label}
                        className="px-3 py-2.5 text-left font-mono text-xs font-medium uppercase tracking-widest text-ink-mute"
                      >
                        {label}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-cool">
                {estado.data.filas.map((fila) => (
                  <FilaMovimiento key={fila.id} fila={fila} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pie: total + paginación */}
      {estado.status === 'success' && estado.data.filas.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <p className="text-xs text-ink-mute">
            {estado.data.total} movimiento{estado.data.total === 1 ? '' : 's'} en el kardex.
          </p>
          {totalPaginas > 1 && (
            <div className="flex items-center gap-sm">
              <button
                type="button"
                disabled={pagina <= 1}
                onClick={() => setPagina((p) => p - 1)}
                className="rounded-sm border border-hairline px-md py-xxs text-xs font-medium text-ink transition-colors hover:border-hairline-strong disabled:cursor-not-allowed disabled:opacity-40"
              >
                Anterior
              </button>
              <span className="font-mono text-xs text-ink-mute">
                Página {estado.data.pagina} de {totalPaginas}
              </span>
              <button
                type="button"
                disabled={pagina >= totalPaginas}
                onClick={() => setPagina((p) => p + 1)}
                className="rounded-sm border border-hairline px-md py-xxs text-xs font-medium text-ink transition-colors hover:border-hairline-strong disabled:cursor-not-allowed disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
