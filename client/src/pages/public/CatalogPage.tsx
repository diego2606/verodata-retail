import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useApiData } from '../../lib/useApiData';
import { aplanarCategorias, construirQueryCatalogo } from '../../lib/storefront';
import type { CategoriaOpcion } from '../../lib/storefront';
import { CONTENEDOR_TIENDA } from '../../lib/utils';
import { ProductCard } from '../../components/storefront/ProductCard';
import { EstadoError, EstadoVacio, GrillaSkeleton } from '../../components/storefront/Estados';
import { DrawerFiltros, PanelFiltros } from '../../components/storefront/FiltrosCatalogo';
import type { CatalogoPaginado, CategoriaPublicaNodo, FiltrosCatalogo } from '../../types/storefront.types';

const CONTENEDOR = CONTENEDOR_TIENDA;

const OPCIONES_ORDEN: Array<{ valor: FiltrosCatalogo['orden']; etiqueta: string }> = [
  { valor: 'novedades', etiqueta: 'Más novedades' },
  { valor: 'precio_asc', etiqueta: 'Menor precio' },
  { valor: 'precio_desc', etiqueta: 'Mayor precio' },
  { valor: 'nombre', etiqueta: 'Nombre (A–Z)' },
];

/** Chip removible de un filtro activo en la barra superior. */
function ChipFiltro({
  etiqueta,
  onQuitar,
}: {
  etiqueta: string;
  onQuitar: () => void;
}): React.ReactElement {
  return (
    <span className="inline-flex items-center gap-xs rounded-full border border-store-line bg-store-surface py-px pl-sm pr-xs text-xs text-store-ink-soft">
      {etiqueta}
      <button
        type="button"
        onClick={onQuitar}
        aria-label={`Quitar filtro ${etiqueta}`}
        className="rounded-full p-[2px] text-store-ink-mute transition-colors hover:bg-store-canvas hover:text-store-offer"
      >
        <X size={12} aria-hidden="true" />
      </button>
    </span>
  );
}

/** Skeleton de la sidebar: espeja la estructura real del panel. */
function SidebarSkeleton(): React.ReactElement {
  return (
    <div className="flex flex-col gap-lg" aria-hidden="true">
      {[1, 2, 3].map((seccion) => (
        <div key={seccion} className="flex flex-col gap-sm">
          <div className="h-3 w-20 animate-pulse rounded-sm bg-store-line" />
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-5 w-full animate-pulse rounded-sm bg-store-canvas" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CatalogPage(): React.ReactElement {
  const [params, setParams] = useSearchParams();

  const categoriaParam = params.get('categoria_id');
  const categoriaId = categoriaParam ? Number(categoriaParam) : undefined;
  const searchParam = params.get('search') ?? '';
  const ordenParam = params.get('orden') as FiltrosCatalogo['orden'] | null;
  const soloOfertas = params.get('solo_ofertas') === 'true';
  const conStock = params.get('con_stock') === 'true';

  const [texto, setTexto] = useState(searchParam);
  const [min, setMin] = useState(params.get('precio_min') ?? '');
  const [max, setMax] = useState(params.get('precio_max') ?? '');
  const [drawerAbierto, setDrawerAbierto] = useState(false);

  // Sincroniza el formulario cuando cambian los parámetros de la URL (p. ej. chips).
  useEffect(() => {
    setTexto(params.get('search') ?? '');
    setMin(params.get('precio_min') ?? '');
    setMax(params.get('precio_max') ?? '');
  }, [params]);

  const categorias = useApiData<CategoriaPublicaNodo[]>('/api/v1/storefront/categories');
  const opciones: CategoriaOpcion[] =
    categorias.estado.status === 'success' ? aplanarCategorias(categorias.estado.data) : [];

  const filtros: FiltrosCatalogo = {
    search: searchParam || undefined,
    categoria_id: categoriaId,
    precio_min: params.get('precio_min') ? Number(params.get('precio_min')) : undefined,
    precio_max: params.get('precio_max') ? Number(params.get('precio_max')) : undefined,
    orden: ordenParam ?? 'novedades',
    solo_ofertas: soloOfertas || undefined,
    con_stock: conStock || undefined,
    pagina: Number(params.get('pagina') ?? '1'),
    limite: 24,
  };
  const productos = useApiData<CatalogoPaginado>(
    `/api/v1/storefront/products${construirQueryCatalogo(filtros)}`
  );
  const resultado = productos.estado.status === 'success' ? productos.estado.data : null;

  const categoriaActual = opciones.find((opcion) => opcion.id === categoriaId);
  const hayFiltros = Boolean(
    searchParam || categoriaId || min || max || soloOfertas || conStock || ordenParam
  );

  function actualizar(cambios: Record<string, string | undefined>): void {
    const next = new URLSearchParams(params);
    for (const [clave, valor] of Object.entries(cambios)) {
      if (valor === undefined || valor === '') next.delete(clave);
      else next.set(clave, valor);
    }
    next.delete('pagina');
    setParams(next);
  }

  function buscarTexto(): void {
    actualizar({ search: texto.trim() || undefined });
  }

  function aplicarPrecio(): void {
    actualizar({ precio_min: min || undefined, precio_max: max || undefined });
  }

  function cambiarOrden(valor: string): void {
    actualizar({ orden: valor === 'novedades' ? undefined : valor });
  }

  function cambiarToggle(clave: 'solo_ofertas' | 'con_stock', activo: boolean): void {
    actualizar({ [clave]: activo ? 'true' : undefined });
  }

  function seleccionarCategoria(id?: number): void {
    actualizar({ categoria_id: id ? String(id) : undefined });
  }

  function quitarFiltro(clave: string): void {
    const next = new URLSearchParams(params);
    next.delete(clave);
    next.delete('pagina');
    setParams(next);
  }

  function limpiar(): void {
    setParams(new URLSearchParams());
  }

  function irPagina(pagina: number): void {
    const next = new URLSearchParams(params);
    next.set('pagina', String(pagina));
    setParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className={`${CONTENEDOR} flex flex-col gap-lg py-xl`}>
      {/* Encabezado */}
      <div className="flex flex-col gap-xs">
        <h1 className="text-display-md font-semibold text-store-ink">
          {categoriaActual ? categoriaActual.nombre : 'Catálogo'}
        </h1>
        {resultado && (
          <p className="text-sm text-store-ink-soft">
            {resultado.total} producto{resultado.total === 1 ? '' : 's'}
            {searchParam ? ` para “${searchParam}”` : ''}
          </p>
        )}
      </div>

      {/* Botón de filtros (móvil/tablet) */}
      <button
        type="button"
        onClick={() => setDrawerAbierto(true)}
        className="inline-flex items-center gap-sm self-start rounded-md border border-store-ink px-md py-sm text-sm font-semibold text-store-ink transition-colors hover:bg-store-ink hover:text-white lg:hidden"
        aria-expanded={drawerAbierto}
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
        Filtrar
        {hayFiltros && (
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-store-accent text-[10px] font-bold text-white">
            •
          </span>
        )}
      </button>

      {/* Layout sidebar + grilla */}
      <div className="grid gap-xl lg:grid-cols-[264px_minmax(0,1fr)]">
        {/* Sidebar fija (desktop) */}
        <aside
          className="hidden lg:sticky lg:top-[136px] lg:block lg:self-start lg:overflow-hidden"
          aria-label="Filtros del catálogo"
        >
          <div className="max-h-[calc(100vh_-_152px)] overflow-y-auto pr-sm pb-md">
            {categorias.estado.status === 'loading' ? (
              <SidebarSkeleton />
            ) : (
              <PanelFiltros
                texto={texto}
                onTextoChange={setTexto}
                onTextoSubmit={buscarTexto}
                opciones={opciones}
                categoriaId={categoriaId}
                onSeleccionarCategoria={seleccionarCategoria}
                precioMin={min}
                precioMax={max}
                onPrecioMinChange={setMin}
                onPrecioMaxChange={setMax}
                onPrecioSubmit={aplicarPrecio}
                soloOfertas={soloOfertas}
                conStock={conStock}
                onToggle={cambiarToggle}
                hayFiltros={hayFiltros}
                onLimpiar={limpiar}
              />
            )}
          </div>
        </aside>

        {/* Columna de resultados */}
        <div className="flex min-w-0 flex-col gap-md">
          {/* Barra de herramientas */}
          <div className="flex flex-wrap items-center justify-between gap-sm rounded-md border border-store-line bg-store-surface px-md py-sm">
            <p className="text-sm text-store-ink-soft" aria-live="polite">
              {resultado
                ? `${resultado.total} producto${resultado.total === 1 ? '' : 's'}`
                : 'Cargando…'}
            </p>
            <label className="flex items-center gap-xs text-sm text-store-ink-soft">
              Ordenar por
              <select
                value={ordenParam ?? 'novedades'}
                onChange={(event) => cambiarOrden(event.target.value)}
                className="rounded-sm border border-store-line bg-store-surface px-sm py-xs text-sm font-medium text-store-ink focus:border-store-accent focus:outline-none focus:ring-2 focus:ring-store-accent/20"
              >
                {OPCIONES_ORDEN.map((opcion) => (
                  <option key={opcion.valor} value={opcion.valor}>
                    {opcion.etiqueta}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Chips de filtros activos */}
          {hayFiltros && (
            <div className="flex flex-wrap items-center gap-xs">
              {searchParam && (
                <ChipFiltro etiqueta={`“${searchParam}”`} onQuitar={() => quitarFiltro('search')} />
              )}
              {categoriaActual && (
                <ChipFiltro
                  etiqueta={categoriaActual.nombre}
                  onQuitar={() => quitarFiltro('categoria_id')}
                />
              )}
              {(min || max) && (
                <ChipFiltro
                  etiqueta={`S/ ${min || '0'} – ${max || '∞'}`}
                  onQuitar={() => {
                    setMin('');
                    setMax('');
                    quitarFiltro('precio_min');
                    quitarFiltro('precio_max');
                  }}
                />
              )}
              {soloOfertas && (
                <ChipFiltro etiqueta="Solo ofertas" onQuitar={() => quitarFiltro('solo_ofertas')} />
              )}
              {conStock && (
                <ChipFiltro etiqueta="Con stock" onQuitar={() => quitarFiltro('con_stock')} />
              )}
              {ordenParam && (
                <ChipFiltro
                  etiqueta={OPCIONES_ORDEN.find((o) => o.valor === ordenParam)?.etiqueta ?? ordenParam}
                  onQuitar={() => quitarFiltro('orden')}
                />
              )}
              <button
                type="button"
                onClick={limpiar}
                className="rounded-full px-sm py-px text-xs font-semibold text-store-accent transition-colors hover:bg-store-accent/10"
              >
                Limpiar todo
              </button>
            </div>
          )}

          {/* Estados */}
          {productos.estado.status === 'loading' && <GrillaSkeleton cantidad={8} />}

          {productos.estado.status === 'error' && (
            <EstadoError mensaje={productos.estado.message} onReintentar={productos.recargar} />
          )}

          {resultado && resultado.items.length === 0 && (
            <EstadoVacio
              titulo={hayFiltros ? 'Sin resultados' : 'Catálogo vacío'}
              descripcion={
                hayFiltros
                  ? 'No encontramos productos con esos filtros. Prueba con otros criterios.'
                  : 'Todavía no hay productos publicados. Vuelve pronto.'
              }
              labelAccion={hayFiltros ? 'Limpiar filtros' : undefined}
              onAccion={hayFiltros ? limpiar : undefined}
            />
          )}

          {/* Grilla */}
          {resultado && resultado.items.length > 0 && (
            <>
              <div className="grid grid-cols-2 gap-md md:grid-cols-3 xl:grid-cols-4">
                {resultado.items.map((producto) => (
                  <ProductCard key={producto.id} producto={producto} />
                ))}
              </div>

              {resultado.total_paginas > 1 && (
                <nav
                  aria-label="Paginación del catálogo"
                  className="flex items-center justify-center gap-md pt-md"
                >
                  <button
                    type="button"
                    disabled={resultado.pagina <= 1}
                    onClick={() => irPagina(resultado.pagina - 1)}
                    className="rounded-sm border border-store-line px-md py-xs text-sm font-medium text-store-ink transition-colors hover:border-store-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Anterior
                  </button>
                  <span className="text-sm text-store-ink-soft">
                    Página {resultado.pagina} de {resultado.total_paginas}
                  </span>
                  <button
                    type="button"
                    disabled={resultado.pagina >= resultado.total_paginas}
                    onClick={() => irPagina(resultado.pagina + 1)}
                    className="rounded-sm border border-store-line px-md py-xs text-sm font-medium text-store-ink transition-colors hover:border-store-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Siguiente
                  </button>
                </nav>
              )}
            </>
          )}

          <span className="sr-only" aria-live="polite">
            {resultado
              ? `${resultado.total} resultados`
              : productos.estado.status === 'loading'
                ? 'Cargando resultados'
                : 'Error al cargar resultados'}
          </span>
        </div>
      </div>

      {/* Drawer de filtros (móvil/tablet) */}
      <DrawerFiltros
        abierto={drawerAbierto}
        onCerrar={() => setDrawerAbierto(false)}
        texto={texto}
        onTextoChange={setTexto}
        onTextoSubmit={buscarTexto}
        opciones={opciones}
        categoriaId={categoriaId}
        onSeleccionarCategoria={(id) => {
          seleccionarCategoria(id);
        }}
        precioMin={min}
        precioMax={max}
        onPrecioMinChange={setMin}
        onPrecioMaxChange={setMax}
        onPrecioSubmit={aplicarPrecio}
        soloOfertas={soloOfertas}
        conStock={conStock}
        onToggle={cambiarToggle}
        hayFiltros={hayFiltros}
        onLimpiar={limpiar}
        total={resultado?.total}
      />
    </div>
  );
}
