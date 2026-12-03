import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Lock, Minus, Plus, ShieldCheck, ShoppingBag, Trash2, Truck } from 'lucide-react';
import { cn } from '../../lib/utils';
import { formatearPrecio } from '../../lib/storefront';
import { textoVariantes, textoEnvio, UMBRAL_ENVIO_GRATIS } from '../../lib/carrito';
import { useCarrito } from '../../context/CartContext';
import type { ItemCarrito } from '../../types/carrito.types';

/**
 * Página del carrito completo (HU020): lista de ItemBolsa + resumen sticky.
 * Wizard paso 1 del brief de Figma; el ProgresoCheckout se integra en la
 * siguiente pantalla (checkout) para no duplicarlo aquí.
 */
export function CarritoPage(): React.ReactElement {
  const { carrito, cargando, aviso, subtotal, total, refrescar } = useCarrito();
  const navigate = useNavigate();

  useEffect(() => {
    void refrescar();
    // Carga única al montar; las mutaciones ya sincronizan el estado.
  }, [refrescar]);

  const items = carrito?.items ?? [];
  const envio = textoEnvio(subtotal);
  const hayItems = items.length > 0;

  return (
    <div className="mx-auto w-full max-w-[1440px] px-6 py-7 md:px-16 lg:px-16">
      <div className="flex flex-col gap-6">
        {/* Título */}
        <div className="flex items-center gap-4">
          <h1 className="text-[32px] font-bold leading-tight text-store-ink">Mi bolsa</h1>
          <span className="flex-1 text-sm text-store-ink-soft">
            {hayItems ? `${carrito?.total_items ?? 0} productos` : null}
          </span>
          {hayItems && (
            <Link to="/catalogo" className="text-[13px] font-semibold text-store-accent hover:underline">
              Seguir comprando
            </Link>
          )}
        </div>

        {aviso && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              'flex items-start gap-2.5 rounded-md px-3.5 py-3.5 text-[13px] font-medium',
              aviso.tipo === 'exito' ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-red-50 text-store-offer'
            )}
          >
            <Check size={18} strokeWidth={1.7} aria-hidden="true" className="mt-px shrink-0" />
            {aviso.texto}
          </div>
        )}

        {cargando && items.length === 0 ? (
          <SkeletonCarrito />
        ) : !hayItems ? (
          <BolsaVacia />
        ) : (
          <div className="flex flex-col items-start gap-8 lg:flex-row">
            {/* Columna izquierda — ItemBolsa */}
            <div className="flex w-full flex-col gap-4 lg:max-w-[824px]">
              {items.map((item) => (
                <ItemBolsa key={item.producto_id} item={item} />
              ))}

              {envio.gratis && (
                <div className="flex items-start gap-2.5 rounded-md bg-[#F0FDF4] px-3.5 py-3.5 text-[13px] font-medium text-[#15803D]" role="status">
                  <Check size={18} strokeWidth={1.7} aria-hidden="true" className="mt-px shrink-0" />
                  ¡Tu envío es GRATIS! Superaste los S/ 99.00.
                </div>
              )}

              <div className="rounded-lg border border-store-line bg-store-surface p-4">
                <span className="flex items-center gap-2.5 text-sm font-semibold text-[#15803D]">
                  <Truck size={20} strokeWidth={1.7} aria-hidden="true" />
                  Llega Mañana
                </span>
                <p className="mt-2 text-[13px] text-store-ink-soft">
                  Entrega estimada según tu distrito. Confirma tu dirección en el siguiente paso.
                </p>
              </div>
            </div>

            {/* Columna derecha — Resumen sticky */}
            <aside className="flex w-full flex-col gap-3 lg:max-w-[384px] lg:sticky lg:top-44">
              <div className="rounded-lg border border-store-line bg-store-surface p-6">
                <h2 className="text-xl font-bold text-store-ink">Resumen de compra</h2>
                <p className="mt-1 text-[13px] text-store-ink-soft">
                  {carrito?.total_items ?? 0} productos en tu bolsa
                </p>
                <hr className="my-3 border-t border-store-line" />

                <div className="flex items-center justify-between text-sm">
                  <span className="text-store-ink-soft">Subtotal</span>
                  <span className="font-mono font-semibold text-store-ink">{formatearPrecio(subtotal)}</span>
                </div>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-store-ink-soft">Envío</span>
                  <span className={cn('font-semibold', envio.gratis ? 'text-[#15803D]' : 'text-store-ink')}>
                    {envio.gratis ? 'GRATIS' : formatearPrecio(total - subtotal)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-store-ink-soft">
                  {envio.gratis
                    ? '¡Alcanzaste el envío gratis!'
                    : `Envío gratis en compras mayores a ${formatearPrecio(UMBRAL_ENVIO_GRATIS)}`}
                </p>
                <hr className="my-3 border-t border-store-line" />

                <div className="flex items-center justify-between">
                  <span className="text-[18px] font-bold text-store-ink">Total</span>
                  <span className="font-mono text-[26px] font-bold leading-tight text-store-ink">
                    {formatearPrecio(total)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-store-ink-soft">Incluye IGV</p>

                <button
                  type="button"
                  onClick={() => void navigate('/checkout')}
                  className="mt-4 flex h-12 w-full items-center justify-center rounded-md bg-store-accent text-sm font-semibold text-white transition-colors hover:bg-store-accent/90"
                >
                  Continuar con el pago
                </button>

                <p className="mt-3 flex items-center gap-2 text-xs font-medium text-store-ink-soft">
                  <Lock size={16} strokeWidth={1.7} aria-hidden="true" />
                  Tu compra está protegida
                </p>
                <p className="mt-1 text-xs text-store-ink-soft">
                  Cambios y devoluciones fáciles hasta 30 días.
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs font-medium text-store-ink-soft">
                <ShieldCheck size={18} strokeWidth={1.7} aria-hidden="true" />
                Paga seguro con tus medios favoritos
              </div>
              <div className="flex flex-wrap gap-2">
                {['Yape', 'Plin', 'Visa', 'Mastercard'].map((marca) => (
                  <span
                    key={marca}
                    className="flex h-[65px] w-[138px] flex-col items-center justify-center gap-1 rounded-md border border-store-line bg-store-canvas px-2 py-2 text-center"
                    title="Logo oficial pendiente de reemplazo"
                  >
                    <span className="text-xs font-semibold text-store-ink-soft">{marca}</span>
                    <span className="text-[9px] leading-tight text-store-ink-soft">LOGO OFICIAL</span>
                  </span>
                ))}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

/** Tarjeta ItemBolsa (patrón aprobado: foto 124, detalle, stepper, eliminar). */
function ItemBolsa({ item }: { item: ItemCarrito }): React.ReactElement {
  const { actualizarCantidad, eliminar } = useCarrito();
  const alMaximo = item.cantidad >= item.stock;

  return (
    <div className="flex flex-row items-start gap-4 rounded-lg border border-store-line bg-store-surface p-6">
      <img
        src={item.imagen_url ?? '/brand/logo-verodata.svg'}
        alt={item.nombre}
        className="h-[124px] w-[124px] shrink-0 rounded-md border border-store-line object-cover"
        loading="lazy"
      />

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-[10px] font-medium uppercase text-store-ink-soft">
          {item.modelo_nombre ?? item.sku}
        </span>
        <span className="text-base font-semibold leading-snug text-store-ink">{item.nombre}</span>
        <span className="text-xs text-store-ink-soft">{textoVariantes(item.atributos)}</span>
        <div className="mt-1 flex items-baseline gap-2.5 font-mono">
          <span className="text-[18px] font-bold text-store-offer">
            {formatearPrecio(item.precio_unitario)}
          </span>
          {item.precio_oferta !== null && (
            <span className="text-xs text-store-ink-mute line-through">
              {formatearPrecio(item.precio_regular)}
            </span>
          )}
        </div>
        <span className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
          <Truck size={16} strokeWidth={1.7} aria-hidden="true" />
          Llega Mañana
        </span>
      </div>

      <div className="flex w-[136px] shrink-0 flex-col items-start gap-2.5">
        <div className="flex h-[38px] w-[110px] items-center rounded-md border border-store-line bg-store-surface">
          <button
            type="button"
            aria-label="Disminuir cantidad"
            onClick={() => void actualizarCantidad(item.producto_id, item.cantidad - 1)}
            disabled={item.cantidad <= 1}
            className="flex h-9 w-9 items-center justify-center text-store-ink disabled:cursor-not-allowed disabled:text-store-ink-mute"
          >
            <Minus size={16} strokeWidth={1.7} aria-hidden="true" />
          </button>
          <span className="flex h-9 flex-1 items-center justify-center text-sm font-semibold text-store-ink">
            {item.cantidad}
          </span>
          <button
            type="button"
            aria-label="Aumentar cantidad"
            onClick={() => void actualizarCantidad(item.producto_id, item.cantidad + 1)}
            disabled={alMaximo}
            title={alMaximo ? 'No hay más stock disponible' : undefined}
            className={cn(
              'flex h-9 w-9 items-center justify-center transition-colors',
              alMaximo
                ? 'cursor-not-allowed rounded-md bg-store-canvas text-store-ink-mute'
                : 'text-store-ink hover:text-store-ink/80'
            )}
          >
            <Plus size={16} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
        {item.stock_bajo && (
          <span className="text-[11px] font-medium text-[#B45309]">
            Última {item.stock} {item.stock === 1 ? 'unidad' : 'unidades'}
          </span>
        )}
        <button
          type="button"
          onClick={() => void eliminar(item.producto_id)}
          className="flex items-center gap-1.5 text-xs font-medium text-store-ink-soft hover:text-store-offer"
        >
          <Trash2 size={14} aria-hidden="true" />
          Eliminar producto
        </button>
      </div>
    </div>
  );
}

/** Empty state del Anexo 4 del brief: bolsa vacía + recovery. */
function BolsaVacia(): React.ReactElement {
  return (
    <>
      <div className="flex flex-col items-center gap-4 rounded-xl bg-store-surface px-8 py-8 text-center">
        <ShoppingBag size={56} strokeWidth={1.2} className="text-store-ink-mute" aria-hidden="true" />
        <p className="text-[32px] font-bold leading-tight text-store-ink">Tu bolsa está vacía</p>
        <p className="text-base text-store-ink-soft">
          Encuentra tu próximo favorito entre cientos de marcas
        </p>
        <Link
          to="/catalogo"
          className="flex h-12 w-64 items-center justify-center rounded-md bg-store-accent text-sm font-semibold text-white transition-colors hover:bg-store-accent/90"
        >
          Explorar la tienda
        </Link>
        <p className="text-[13px] text-store-ink-soft">Todo tu estilo, en una sola bolsa.</p>
      </div>

      <div className="flex flex-col gap-4">
        <h2 className="text-[22px] font-bold text-store-ink">¿Por dónde empezamos?</h2>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            { nombre: 'Zapatillas', texto: 'Para cada paso de tu día' },
            { nombre: 'Ropa', texto: 'Básicos que combinan contigo' },
            { nombre: 'Accesorios', texto: 'El detalle que hace la diferencia' },
          ].map((categoria) => (
            <Link
              key={categoria.nombre}
              to={`/catalogo?search=${encodeURIComponent(categoria.nombre)}`}
              className="flex flex-col gap-1.5 rounded-lg border border-store-line bg-store-surface p-5 transition-colors hover:border-store-accent"
            >
              <span className="text-[17px] font-semibold text-store-accent">{categoria.nombre} →</span>
              <span className="text-[13px] text-store-ink-soft">{categoria.texto}</span>
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-store-ink-soft">
          <span className="flex items-center gap-2.5">
            <Truck size={20} strokeWidth={1.7} aria-hidden="true" />
            Envío gratis por compras mayores a S/ 99.00
          </span>
          <span className="flex items-center gap-2.5">
            <ShieldCheck size={20} strokeWidth={1.7} aria-hidden="true" />
            Pagos protegidos
          </span>
          <span className="flex items-center gap-2.5">
            <Check size={20} strokeWidth={1.7} aria-hidden="true" />
            Cambios hasta 30 días
          </span>
        </div>
      </div>
    </>
  );
}

/** Skeleton idéntico a la estructura final (Anexo: impeccable). */
function SkeletonCarrito(): React.ReactElement {
  return (
    <div className="flex flex-col items-start gap-8 lg:flex-row" aria-hidden="true">
      <div className="flex w-full flex-col gap-4 lg:max-w-[824px]">
        {Array.from({ length: 2 }).map((_, index) => (
          <div key={index} className="flex animate-pulse gap-4 rounded-lg border border-store-line bg-store-surface p-6">
            <div className="h-[124px] w-[124px] rounded-md bg-store-line/50" />
            <div className="flex-1 space-y-3">
              <div className="h-3 w-24 rounded-full bg-store-line/50" />
              <div className="h-5 w-3/4 rounded-full bg-store-line/50" />
              <div className="h-3 w-32 rounded-full bg-store-line/50" />
              <div className="h-6 w-40 rounded-full bg-store-line/50" />
            </div>
            <div className="h-[38px] w-[110px] rounded-md bg-store-line/50" />
          </div>
        ))}
      </div>
      <div className="h-72 w-full rounded-lg border border-store-line bg-store-surface p-6 lg:max-w-[384px]">
        <div className="h-5 w-40 animate-pulse rounded-full bg-store-line/50" />
        <div className="mt-4 h-3 w-full animate-pulse rounded-full bg-store-line/50" />
        <div className="mt-2 h-3 w-2/3 animate-pulse rounded-full bg-store-line/50" />
      </div>
    </div>
  );
}
