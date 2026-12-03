import React, { useEffect, useRef } from 'react';
import { Check, ChevronRight, Search, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { CategoriaOpcion } from '../../lib/storefront';

/**
 * Sidebar de filtros del catálogo (HU013/HU016).
 * Un solo panel reutilizado en dos modos:
 *  - `aside`: columna fija en desktop (lg+).
 *  - `drawer`: dentro del drawer deslizable en móvil/tablet.
 */

export interface PanelFiltrosProps {
  /** Búsqueda por texto. */
  texto: string;
  onTextoChange: (valor: string) => void;
  onTextoSubmit: () => void;
  /** Categorías aplanadas con su nivel de profundidad. */
  opciones: CategoriaOpcion[];
  categoriaId?: number;
  onSeleccionarCategoria: (id?: number) => void;
  /** Rango de precio (strings para inputs controlados). */
  precioMin: string;
  precioMax: string;
  onPrecioMinChange: (valor: string) => void;
  onPrecioMaxChange: (valor: string) => void;
  onPrecioSubmit: () => void;
  /** Interruptores de disponibilidad. */
  soloOfertas: boolean;
  conStock: boolean;
  onToggle: (clave: 'solo_ofertas' | 'con_stock', activo: boolean) => void;
  hayFiltros: boolean;
  onLimpiar: () => void;
  /** Total de resultados (para el botón de cierre del drawer). */
  total?: number;
}

function TituloSeccion({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <h2 className="text-xs font-bold uppercase tracking-wider text-store-ink-mute">{children}</h2>
  );
}

/** Ítem de categoría con indentación por nivel y estado activo. */
function FilaCategoria({
  opcion,
  activo,
  onClick,
}: {
  opcion: CategoriaOpcion;
  activo: boolean;
  onClick: () => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={activo ? 'true' : undefined}
      className={cn(
        'flex w-full items-center justify-between rounded-sm px-sm py-xs text-left text-sm transition-colors',
        activo
          ? 'bg-store-accent/10 font-semibold text-store-accent'
          : 'text-store-ink-soft hover:bg-store-canvas hover:text-store-ink'
      )}
      style={{ paddingLeft: `${12 + opcion.nivel * 16}px` }}
    >
      <span className="truncate">{opcion.nombre}</span>
      {opcion.nivel > 0 && (
        <ChevronRight size={12} className="shrink-0 text-store-ink-mute" aria-hidden="true" />
      )}
    </button>
  );
}

/** Interruptor tipo checkbox con indicador visual (accesible con teclado nativo). */
function Interruptor({
  etiqueta,
  descripcion,
  activo,
  onChange,
}: {
  etiqueta: string;
  descripcion: string;
  activo: boolean;
  onChange: (activo: boolean) => void;
}): React.ReactElement {
  return (
    <label className="flex cursor-pointer items-start gap-sm rounded-sm px-sm py-xs transition-colors hover:bg-store-canvas">
      <input
        type="checkbox"
        checked={activo}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          'mt-[2px] flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border transition-colors',
          activo ? 'border-store-accent bg-store-accent' : 'border-store-line bg-store-surface',
          'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-store-accent'
        )}
      >
        {activo && <Check size={12} strokeWidth={3} className="text-white" />}
      </span>
      <span className="flex flex-col">
        <span className={cn('text-sm', activo ? 'font-semibold text-store-ink' : 'text-store-ink-soft')}>
          {etiqueta}
        </span>
        <span className="text-xs text-store-ink-mute">{descripcion}</span>
      </span>
    </label>
  );
}

export function PanelFiltros(props: PanelFiltrosProps): React.ReactElement {
  const esDrawer = props.total !== undefined;

  return (
    <div className="flex flex-col gap-lg">
      {/* Búsqueda */}
      <section className="flex flex-col gap-sm" aria-label="Buscar en el catálogo">
        <TituloSeccion>Buscar</TituloSeccion>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            props.onTextoSubmit();
          }}
          className="flex gap-xs"
        >
          <input
            type="search"
            value={props.texto}
            onChange={(event) => props.onTextoChange(event.target.value)}
            placeholder="Nombre, marca o SKU"
            aria-label="Buscar producto"
            className="w-full rounded-sm border border-store-line bg-store-surface px-sm py-xs text-sm text-store-ink placeholder:text-store-ink-mute focus:border-store-accent focus:outline-none focus:ring-2 focus:ring-store-accent/20"
          />
          <button
            type="submit"
            aria-label="Buscar"
            className="shrink-0 rounded-sm bg-store-ink px-sm text-white transition-colors hover:bg-store-ink/90"
          >
            <Search size={16} aria-hidden="true" />
          </button>
        </form>
      </section>

      {/* Categorías */}
      {props.opciones.length > 0 && (
        <section className="flex flex-col gap-sm" aria-label="Categorías">
          <TituloSeccion>Categorías</TituloSeccion>
          <div className="flex flex-col">
            <FilaCategoria
              opcion={{ id: 0, nombre: 'Todas las categorías', nivel: 0 }}
              activo={!props.categoriaId}
              onClick={() => props.onSeleccionarCategoria(undefined)}
            />
            {props.opciones.map((opcion) => (
              <FilaCategoria
                key={opcion.id}
                opcion={opcion}
                activo={props.categoriaId === opcion.id}
                onClick={() => props.onSeleccionarCategoria(opcion.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Precio */}
      <section className="flex flex-col gap-sm" aria-label="Rango de precio">
        <TituloSeccion>Precio (S/)</TituloSeccion>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            props.onPrecioSubmit();
          }}
          className="flex items-center gap-sm"
        >
          <input
            type="number"
            min={0}
            value={props.precioMin}
            onChange={(event) => props.onPrecioMinChange(event.target.value)}
            placeholder="Mín."
            aria-label="Precio mínimo"
            className="w-full rounded-sm border border-store-line bg-store-surface px-sm py-xs font-mono text-sm text-store-ink placeholder:text-store-ink-mute focus:border-store-accent focus:outline-none focus:ring-2 focus:ring-store-accent/20"
          />
          <span className="text-store-ink-mute">–</span>
          <input
            type="number"
            min={0}
            value={props.precioMax}
            onChange={(event) => props.onPrecioMaxChange(event.target.value)}
            placeholder="Máx."
            aria-label="Precio máximo"
            className="w-full rounded-sm border border-store-line bg-store-surface px-sm py-xs font-mono text-sm text-store-ink placeholder:text-store-ink-mute focus:border-store-accent focus:outline-none focus:ring-2 focus:ring-store-accent/20"
          />
          <button
            type="submit"
            className="shrink-0 rounded-sm border border-store-ink px-sm py-xs text-xs font-semibold text-store-ink transition-colors hover:bg-store-ink hover:text-white"
          >
            Aplicar
          </button>
        </form>
      </section>

      {/* Disponibilidad */}
      <section className="flex flex-col gap-sm" aria-label="Disponibilidad">
        <TituloSeccion>Disponibilidad</TituloSeccion>
        <div className="flex flex-col">
          <Interruptor
            etiqueta="Solo ofertas"
            descripcion="Productos con precio rebajado"
            activo={props.soloOfertas}
            onChange={(activo) => props.onToggle('solo_ofertas', activo)}
          />
          <Interruptor
            etiqueta="Solo con stock"
            descripcion="Excluye productos agotados"
            activo={props.conStock}
            onChange={(activo) => props.onToggle('con_stock', activo)}
          />
        </div>
      </section>

      {/* Limpiar (footer del drawer / cierre del aside) */}
      <div className={cn('flex items-center gap-sm', esDrawer && 'pt-sm')}>
        {props.hayFiltros && (
          <button
            type="button"
            onClick={props.onLimpiar}
            className="rounded-sm px-sm py-xs text-sm font-medium text-store-accent transition-colors hover:bg-store-accent/10"
          >
            Limpiar todos los filtros
          </button>
        )}
      </div>
    </div>
  );
}

interface DrawerFiltrosProps extends PanelFiltrosProps {
  abierto: boolean;
  onCerrar: () => void;
}

/**
 * Drawer deslizable (móvil/tablet < lg) que aloja el mismo PanelFiltros.
 * Cierra con Escape, clic en el fondo o el botón de resultados.
 */
export function DrawerFiltros({
  abierto,
  onCerrar,
  total,
  ...panel
}: DrawerFiltrosProps): React.ReactElement | null {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return undefined;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Filtros del catálogo">
      <button
        type="button"
        aria-label="Cerrar filtros"
        onClick={onCerrar}
        className="absolute inset-0 h-full w-full cursor-default bg-ink/40 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        className="absolute inset-y-0 left-0 flex w-[85vw] max-w-[320px] flex-col bg-store-surface shadow-xl animate-entrar-izquierda"
      >
        <div className="flex items-center justify-between border-b border-store-line px-md py-sm">
          <span className="text-base font-semibold text-store-ink">Filtros</span>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar filtros"
            className="rounded-sm p-xs text-store-ink-soft transition-colors hover:bg-store-canvas hover:text-store-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-md py-md">
          <PanelFiltros {...panel} total={total} />
        </div>
        <div className="border-t border-store-line p-md">
          <button
            type="button"
            onClick={onCerrar}
            className="w-full rounded-sm bg-store-accent py-sm text-sm font-semibold text-white transition-colors hover:bg-store-accent/90"
          >
            Ver {total ?? ''} resultado{total === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
}
