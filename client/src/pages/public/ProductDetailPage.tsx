import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronRight, CreditCard, ImageOff, Minus, Plus, RefreshCcw, ShieldCheck, Truck } from 'lucide-react';
import { useApiData } from '../../lib/useApiData';
import { cn, CONTENEDOR_TIENDA } from '../../lib/utils';
import { formatearPrecio } from '../../lib/storefront';
import { UMBRAL_STOCK_BAJO } from '../../lib/carrito';
import { useColores } from '../../context/ColoresContext';
import { useCarrito } from '../../context/CartContext';
import { Button } from '../../components/ui/Button';
import { EstadoError, GrillaSkeleton } from '../../components/storefront/Estados';
import { ProductCard } from '../../components/storefront/ProductCard';
import type { CatalogoPaginado, DetalleProducto, ProductoPublico } from '../../types/storefront.types';

const CONTENEDOR = CONTENEDOR_TIENDA;

const ETIQUETAS_ATRIBUTO: Record<string, string> = {
  COLOR: 'Color',
  SIZE: 'Talla',
  CAPACITY: 'Capacidad',
  STORAGE_CAPACITY: 'Almacenamiento',
  BRAND: 'Marca',
  MODEL: 'Modelo',
  GENDER: 'Género',
  LINE: 'Línea',
};

/** Ejes que se ofrecen en el selector de variantes (solo si tienen >1 valor). */
const EJES_SELECTOR = ['COLOR', 'SIZE', 'STORAGE_CAPACITY', 'CAPACITY'];

function descripcionAtributos(producto: ProductoPublico): string {
  return Object.entries(producto.atributos)
    .map(([clave, valor]) => `${ETIQUETAS_ATRIBUTO[clave] ?? clave}: ${valor}`)
    .join(' · ');
}

export function ProductDetailPage(): React.ReactElement {
  const { id } = useParams<{ id: string }>();
  const detalle = useApiData<DetalleProducto>(id ? `/api/v1/storefront/products/${id}` : null);

  return (
    <div className={`${CONTENEDOR} flex flex-col gap-lg py-xl`}>
      {detalle.estado.status === 'loading' && <DetalleSkeleton />}

      {detalle.estado.status === 'error' && (
        <EstadoError mensaje={detalle.estado.message} onReintentar={detalle.recargar} />
      )}

      {detalle.estado.status === 'success' && (
        <Detalle key={id} producto={detalle.estado.data.producto} variantes={detalle.estado.data.variantes} />
      )}
    </div>
  );
}

/** Breadcrumb Inicio / categoría / producto. */
function MigasDePan({ producto }: { producto: ProductoPublico }): React.ReactElement {
  return (
    <nav aria-label="Ruta de navegación" className="flex flex-wrap items-center gap-xs text-sm text-store-ink-mute">
      <Link to="/" className="transition-colors hover:text-store-ink">Inicio</Link>
      <ChevronRight size={14} aria-hidden="true" />
      <Link
        to={`/catalogo?categoria_id=${producto.categoria_id}`}
        className="transition-colors hover:text-store-ink"
      >
        {producto.categoria_nombre}
      </Link>
      <ChevronRight size={14} aria-hidden="true" />
      <span className="truncate text-store-ink" aria-current="page">{producto.nombre}</span>
    </nav>
  );
}

/** Franja de financiamiento en cuotas (decision de la skill storefront). */
function FranjaCuotas({ precio }: { precio: number }): React.ReactElement {
  const cuota = precio / 12;
  return (
    <div className="flex flex-wrap items-center gap-md rounded-md border border-store-line bg-store-canvas px-md py-sm text-[13px] text-store-ink-soft">
      <CreditCard size={16} aria-hidden="true" className="shrink-0 text-store-accent" />
      <span>
        Hasta <strong className="text-store-ink">12 cuotas</strong> de{' '}
        <strong className="font-mono text-store-ink">{formatearPrecio(cuota)}</strong> sin interés con tu tarjeta
      </span>
      <span className="hidden gap-xs font-semibold text-store-ink-mute sm:flex">
        {['Visa', 'Mastercard', 'Yape'].map((medio) => (
          <span key={medio} className="rounded-sm border border-store-line bg-store-surface px-sm py-xxs text-[11px]">
            {medio}
          </span>
        ))}
      </span>
    </div>
  );
}

/** Stepper de cantidad con tope de stock (patrón del MiniCarrito). */
function StepperCantidad({
  cantidad,
  stock,
  onCambio,
}: {
  cantidad: number;
  stock: number;
  onCambio: (valor: number) => void;
}): React.ReactElement {
  const alMaximo = cantidad >= stock;
  return (
    <div className="flex items-center gap-md">
      <div className="flex h-11 w-32 items-center rounded-md border border-store-line bg-store-surface">
        <button
          type="button"
          aria-label="Disminuir cantidad"
          onClick={() => onCambio(cantidad - 1)}
          disabled={cantidad <= 1}
          className="flex h-10 w-10 items-center justify-center text-store-ink disabled:cursor-not-allowed disabled:text-store-ink-mute"
        >
          <Minus size={16} strokeWidth={1.7} aria-hidden="true" />
        </button>
        <span className="flex h-10 flex-1 items-center justify-center text-sm font-semibold text-store-ink" aria-live="polite">
          {cantidad}
        </span>
        <button
          type="button"
          aria-label="Aumentar cantidad"
          onClick={() => onCambio(cantidad + 1)}
          disabled={alMaximo}
          title={alMaximo ? 'No hay más stock disponible' : undefined}
          className={cn(
            'flex h-10 w-10 items-center justify-center transition-colors',
            alMaximo
              ? 'cursor-not-allowed rounded-md bg-store-canvas text-store-ink-mute'
              : 'text-store-ink hover:text-store-ink/80'
          )}
        >
          <Plus size={16} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
      <span className="text-xs text-store-ink-mute">
        {stock} en stock
      </span>
    </div>
  );
}

/** Productos relacionados de la misma categoría (reutiliza el catálogo público). */
function Relacionados({
  categoriaId,
  excluirIds,
}: {
  categoriaId: number;
  excluirIds: string[];
}): React.ReactElement | null {
  const relacionados = useApiData<CatalogoPaginado>(
    `/api/v1/storefront/products?categoria_id=${categoriaId}&limite=8&con_stock=true`
  );
  if (relacionados.estado.status !== 'success') return null;
  const items = relacionados.estado.data.items
    .filter((item) => !excluirIds.includes(item.id))
    .slice(0, 4);
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-md border-t border-store-line pt-lg" aria-label="Productos relacionados">
      <h2 className="text-lg font-semibold text-store-ink">También te puede interesar</h2>
      <div className="grid grid-cols-2 gap-md md:grid-cols-3 xl:grid-cols-4">
        {items.map((item) => (
          <ProductCard key={item.id} producto={item} />
        ))}
      </div>
    </section>
  );
}

interface DetalleProps {
  producto: ProductoPublico;
  variantes: ProductoPublico[];
}

function Detalle({ producto, variantes }: DetalleProps): React.ReactElement {
  const { hexDeColor } = useColores();
  const { agregar } = useCarrito();
  const [cantidad, setCantidad] = useState(1);
  const [zoomActivo, setZoomActivo] = useState(false);

  // Todas las fichas del modelo (la actual + sus hermanas), sin duplicar.
  const todas = useMemo(() => {
    const mapa = new Map<string, ProductoPublico>();
    for (const v of [producto, ...variantes]) mapa.set(v.id, v);
    return [...mapa.values()];
  }, [producto, variantes]);

  // Ejes de variante que realmente varían (ej. COLOR y SIZE).
  const ejes = useMemo(
    () =>
      EJES_SELECTOR.filter(
        (k) => new Set(todas.map((v) => v.atributos[k]).filter(Boolean)).size > 1
      ),
    [todas]
  );

  const [sel, setSel] = useState<Record<string, string | null>>(() => {
    const init: Record<string, string | null> = {};
    for (const k of EJES_SELECTOR) init[k] = producto.atributos[k] ?? null;
    return init;
  });

  // Variante mostrada según las selecciones (con fallback a una disponible).
  const variante =
    todas.find((v) => ejes.every((k) => (v.atributos[k] ?? null) === (sel[k] ?? null))) ??
    todas.find((v) => v.disponible) ??
    producto;

  const enOferta = variante.descuento_pct > 0 && variante.precio_oferta !== null;
  const atributos = descripcionAtributos(variante);

  const opcionesEje = (eje: string): string[] =>
    [...new Set(todas.map((v) => v.atributos[eje]).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, 'es', { numeric: true })
    );

  /** Variante que existe para (eje=valor) manteniendo las otras selecciones. */
  const varianteDe = (eje: string, valor: string): ProductoPublico | undefined =>
    todas.find(
      (v) =>
        (v.atributos[eje] ?? null) === valor &&
        ejes.filter((k) => k !== eje).every((k) => (v.atributos[k] ?? null) === (sel[k] ?? null))
    );

  const seleccionar = (eje: string, valor: string): void =>
    setSel((prev) => ({ ...prev, [eje]: valor }));

  // Cambiar de variante puede reducir el stock: ajusta la cantidad seleccionada.
  const stockMaximo = Math.max(variante.stock_total, 0);
  const cantidadValida = Math.min(cantidad, Math.max(stockMaximo, 1));

  /** HU020 CA01: agrega la variante vigente (x cantidad) al carrito y abre el mini-carrito. */
  function agregarABolsa(): void {
    agregar(
      {
        id: variante.id,
        sku: variante.sku,
        nombre: variante.nombre,
        modelo_nombre: variante.modelo_nombre,
        atributos: variante.atributos,
        imagen_url: variante.imagen_url,
        precio_regular: variante.precio_regular,
        precio_oferta: variante.precio_oferta,
        precio_unitario: variante.precio_oferta ?? variante.precio_regular,
        stock: variante.stock_total,
      },
      cantidadValida
    );
  }

  return (
    <div className="flex flex-col gap-xl">
      <MigasDePan producto={producto} />

      <div className="grid gap-xl md:grid-cols-2">
        {/* Galería con zoom suave al pasar el cursor */}
        <div
          className="relative aspect-square overflow-hidden rounded-lg border border-store-line bg-store-surface"
          onMouseEnter={() => setZoomActivo(true)}
          onMouseLeave={() => setZoomActivo(false)}
        >
          {variante.imagen_url ? (
            <img
              src={variante.imagen_url}
              alt={variante.nombre}
              className={cn(
                'h-full w-full object-contain p-xl transition-transform duration-300',
                zoomActivo && variante.disponible && 'scale-110'
              )}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-store-ink-mute">
              <ImageOff size={48} aria-hidden="true" />
            </div>
          )}
          {!variante.disponible && (
            <span className="absolute inset-0 flex items-center justify-center bg-store-surface/75 text-sm font-semibold uppercase tracking-wide text-store-ink">
              Agotado
            </span>
          )}
        </div>

        {/* Información */}
        <div className="flex flex-col gap-md">
          <span className="text-xs uppercase tracking-wide text-store-ink-mute">{variante.categoria_nombre}</span>
          <h1 className="text-display-md font-semibold text-store-ink">{variante.nombre}</h1>
          <span className="font-mono text-xs text-store-ink-mute">SKU {variante.sku}</span>

          <div className="flex flex-wrap items-baseline gap-md">
            {enOferta && variante.precio_oferta !== null ? (
              <>
                <span className="font-mono text-3xl font-semibold text-store-offer">
                  {formatearPrecio(variante.precio_oferta)}
                </span>
                <span className="font-mono text-lg text-store-ink-mute line-through">
                  {formatearPrecio(variante.precio_regular)}
                </span>
                <span className="rounded-full bg-store-offer px-sm py-xxs text-xs font-semibold text-white">
                  -{variante.descuento_pct}%
                </span>
              </>
            ) : (
              <span className="font-mono text-3xl font-semibold text-store-ink">
                {formatearPrecio(variante.precio_regular)}
              </span>
            )}
          </div>

          <FranjaCuotas precio={variante.precio_oferta ?? variante.precio_regular} />

          <p className={variante.disponible ? 'text-sm font-medium text-store-ok' : 'text-sm font-medium text-store-offer'}>
            {variante.disponible ? 'Disponible' : 'Agotado'}
          </p>

          {/* Selector de variantes (color → talla → …) */}
          {ejes.length > 0 && (
            <div className="flex flex-col gap-md">
              {ejes.map((eje) => {
                const valores = opcionesEje(eje);
                const esColor = eje === 'COLOR';
                return (
                  <div key={eje} className="flex flex-col gap-sm">
                    <span className="text-sm font-semibold text-store-ink">
                      {ETIQUETAS_ATRIBUTO[eje] ?? eje}:{' '}
                      <span className="font-normal text-store-ink-soft">{sel[eje] ?? '—'}</span>
                    </span>
                    <div className="flex flex-wrap gap-sm">
                      {valores.map((valor) => {
                        const vari = varianteDe(eje, valor);
                        const existe = Boolean(vari);
                        const agotado = existe && !vari?.disponible;
                        const activo = sel[eje] === valor;
                        const deshabilitado = !existe || agotado;
                        const etiqueta = !existe
                          ? `${ETIQUETAS_ATRIBUTO[eje] ?? eje}: ${valor} (no disponible)`
                          : agotado
                            ? `${ETIQUETAS_ATRIBUTO[eje] ?? eje}: ${valor} (agotado)`
                            : `${ETIQUETAS_ATRIBUTO[eje] ?? eje}: ${valor}`;

                        if (esColor) {
                          const hex = hexDeColor(valor);
                          return (
                            <button
                              key={valor}
                              type="button"
                              disabled={deshabilitado}
                              aria-pressed={activo}
                              aria-label={etiqueta}
                              onClick={() => seleccionar(eje, valor)}
                              className={cn(
                                'flex h-9 w-9 items-center justify-center rounded-full border-2 transition-colors',
                                activo ? 'border-store-ink' : 'border-store-line hover:border-store-ink-mute',
                                deshabilitado && 'cursor-not-allowed opacity-40'
                              )}
                            >
                              <span
                                className="h-6 w-6 rounded-full border border-store-line"
                                style={{ backgroundColor: hex ?? '#e5e7eb' }}
                                aria-hidden="true"
                              />
                            </button>
                          );
                        }

                        return (
                          <button
                            key={valor}
                            type="button"
                            disabled={deshabilitado}
                            aria-pressed={activo}
                            aria-label={etiqueta}
                            onClick={() => seleccionar(eje, valor)}
                            className={cn(
                              'min-w-[46px] rounded-md border px-md py-sm text-sm transition-colors',
                              activo
                                ? 'border-store-ink bg-store-ink text-white'
                                : 'border-store-line text-store-ink hover:border-store-ink',
                              !existe && 'cursor-not-allowed text-store-ink-mute line-through opacity-40',
                              agotado && 'cursor-not-allowed text-store-ink-mute line-through opacity-60'
                            )}
                          >
                            {valor}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {atributos && <p className="text-sm text-store-ink-soft">{atributos}</p>}

          {variante.descripcion && (
            <p className="whitespace-pre-line text-sm text-store-ink-soft">{variante.descripcion}</p>
          )}

          <div className="flex flex-col gap-sm pt-sm">
            {variante.disponible ? (
              <>
                <StepperCantidad
                  cantidad={cantidadValida}
                  stock={stockMaximo}
                  onCambio={setCantidad}
                />
                <Button
                  variant="primary"
                  onClick={agregarABolsa}
                  className="h-11 w-full rounded-md bg-store-ink text-white hover:bg-store-ink/90 md:w-auto md:px-xxl"
                >
                  Agregar {cantidadValida > 1 ? `${cantidadValida} ` : ''}a la bolsa
                  {cantidadValida > 1
                    ? ` · ${formatearPrecio((variante.precio_oferta ?? variante.precio_regular) * cantidadValida)}`
                    : ''}
                </Button>
                {variante.stock_total <= UMBRAL_STOCK_BAJO && (
                  <span className="text-xs font-medium text-[#B45309]">
                    Últimas {variante.stock_total} unidades
                  </span>
                )}
              </>
            ) : (
              <Button variant="secondary" disabled className="h-11 w-full rounded-md md:w-auto md:px-xxl">
                Agotado
              </Button>
            )}
          </div>

          {/* Beneficios */}
          <div className="grid gap-sm border-t border-store-line pt-md text-sm text-store-ink-soft">
            <span className="flex items-center gap-sm"><Truck size={16} aria-hidden="true" /> Envíos a todo el Perú</span>
            <span className="flex items-center gap-sm"><RefreshCcw size={16} aria-hidden="true" /> Cambios sin costo hasta 30 días</span>
            <span className="flex items-center gap-sm"><ShieldCheck size={16} aria-hidden="true" /> Compra protegida</span>
          </div>
        </div>
      </div>

      {/* Productos relacionados (misma categoría, sin los del modelo actual) */}
      <Relacionados
        categoriaId={producto.categoria_id}
        excluirIds={todas.map((v) => v.id)}
      />
    </div>
  );
}

function DetalleSkeleton(): React.ReactElement {
  return (
    <div className="flex flex-col gap-xl">
      <div className="h-4 w-64 animate-pulse rounded-full bg-store-line" />
      <div className="grid animate-pulse gap-xl md:grid-cols-2">
        <div className="aspect-square rounded-lg bg-store-line/60" />
        <div className="flex flex-col gap-md">
          <div className="h-3 w-24 rounded-full bg-store-line" />
          <div className="h-7 w-3/4 rounded-full bg-store-line" />
          <div className="h-8 w-40 rounded-full bg-store-line" />
          <div className="h-10 w-full rounded-md bg-store-line" />
          <div className="h-4 w-full rounded-full bg-store-line" />
          <div className="h-4 w-5/6 rounded-full bg-store-line" />
          <div className="h-11 w-48 rounded-xs bg-store-line" />
        </div>
      </div>
      <div className="border-t border-store-line pt-lg">
        <GrillaSkeleton cantidad={4} />
      </div>
    </div>
  );
}
