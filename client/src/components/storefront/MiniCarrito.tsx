import React from 'react';
import { Link } from 'react-router-dom';
import { Check, Minus, Plus, ShoppingBag, Trash2, Truck, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { formatearPrecio } from '../../lib/storefront';
import { textoVariantes, textoEnvio } from '../../lib/carrito';
import { useCarrito } from '../../context/CartContext';

/**
 * Mini-carrito (drawer lateral, HU020). Patrón `ItemBolsaCompacto` del brief
 * de Figma: foto 80×80, título 14px, stepper y footer con subtotal + CTA.
 */
export function MiniCarrito(): React.ReactElement | null {
  const {
    carrito,
    cargando,
    drawerAbierto,
    aviso,
    subtotal,
    cerrarDrawer,
    actualizarCantidad,
    eliminar,
  } = useCarrito();

  if (!drawerAbierto) return null;

  const items = carrito?.items ?? [];
  const envio = textoEnvio(subtotal);
  const hayItems = items.length > 0;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Mi bolsa">
      {/* Overlay cierra al hacer clic */}
      <button
        type="button"
        aria-label="Cerrar bolsa"
        onClick={cerrarDrawer}
        className="absolute inset-0 w-full cursor-default bg-ink/20"
      />

      <aside className="absolute right-0 top-0 flex h-full w-full max-w-[400px] flex-col gap-y-5 overflow-y-auto bg-store-surface p-6 shadow-xl">
        {/* Header */}
        <div className="flex items-center gap-3">
          <h2 className="flex-1 text-2xl font-bold leading-tight text-store-ink">
            Mi bolsa ({carrito?.total_items ?? 0})
          </h2>
          <button
            type="button"
            onClick={cerrarDrawer}
            aria-label="Cerrar"
            className="flex h-8 w-8 items-center justify-center rounded-md text-store-ink hover:bg-store-canvas"
          >
            <X size={24} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>

        {aviso && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              'flex items-start gap-2.5 rounded-md px-3.5 py-3.5 text-[13px] font-medium',
              aviso.tipo === 'exito'
                ? 'bg-[#F0FDF4] text-[#15803D]'
                : 'bg-red-50 text-store-offer'
            )}
          >
            <Check size={18} strokeWidth={1.7} aria-hidden="true" className="mt-px shrink-0" />
            {aviso.texto}
          </div>
        )}

        {/* Contenido */}
        {cargando && items.length === 0 ? (
          <SkeletonDrawer />
        ) : !hayItems ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <ShoppingBag size={48} strokeWidth={1.2} className="text-store-ink-mute" aria-hidden="true" />
            <p className="text-base font-semibold text-store-ink">Tu bolsa está vacía</p>
            <Link to="/catalogo" onClick={cerrarDrawer} className="text-sm font-semibold text-store-accent hover:underline">
              Explorar la tienda
            </Link>
          </div>
        ) : (
          <>
            {/* Lista — ItemBolsaCompacto */}
            <ul className="flex flex-col gap-y-5" aria-label="Productos en tu bolsa">
              {items.map((item) => (
                <li key={item.producto_id} className="flex flex-col gap-4">
                  <div className="flex items-start gap-3">
                    <img
                      src={item.imagen_url ?? '/brand/logo-verodata.svg'}
                      alt={item.nombre}
                      className="h-20 w-20 shrink-0 rounded-md border border-store-line object-cover"
                      loading="lazy"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="text-[10px] font-medium uppercase text-store-ink-soft">
                        {item.modelo_nombre ?? item.sku}
                      </span>
                      <span className="text-sm font-semibold leading-tight text-store-ink">
                        {item.nombre}
                      </span>
                      <span className="text-xs text-store-ink-soft">{textoVariantes(item.atributos)}</span>
                      <div className="flex items-baseline gap-2.5 font-mono">
                        <span className="text-[15px] font-bold text-store-offer">
                          {formatearPrecio(item.precio_unitario)}
                        </span>
                        {item.precio_oferta !== null && (
                          <span className="text-xs text-store-ink-mute line-through">
                            {formatearPrecio(item.precio_regular)}
                          </span>
                        )}
                      </div>
                      <span className="flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
                        <Truck size={16} strokeWidth={1.7} aria-hidden="true" />
                        Llega Mañana
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start justify-between">
                    <StepperCompacto
                      cantidad={item.cantidad}
                      stock={item.stock}
                      onCambio={(nueva) => void actualizarCantidad(item.producto_id, nueva)}
                    />
                    <button
                      type="button"
                      onClick={() => void eliminar(item.producto_id)}
                      className="flex items-center gap-1.5 text-xs font-medium text-store-ink-soft hover:text-store-offer"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Eliminar
                    </button>
                  </div>

                  <hr className="border-t border-store-line" />
                </li>
              ))}
            </ul>

            {/* Footer */}
            <div className="mt-auto flex flex-col gap-3 pt-5">
              <hr className="border-t border-store-line" />
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-store-ink">
                  Subtotal ({carrito?.total_items ?? 0} productos)
                </span>
                <span className="font-mono text-[22px] font-bold text-store-ink">
                  {formatearPrecio(subtotal)}
                </span>
              </div>
              <p className={cn('text-xs font-medium', envio.gratis ? 'text-[#15803D]' : 'text-store-ink-soft')}>
                {envio.gratis
                  ? 'Envío GRATIS · Compras mayores a S/ 99.00'
                  : envio.falta !== null
                    ? `Te faltan ${formatearPrecio(envio.falta)} para envío GRATIS`
                    : 'El costo de envío se calcula al continuar'}
              </p>
              <Link
                to="/checkout"
                onClick={cerrarDrawer}
                className="flex h-12 w-full items-center justify-center rounded-md bg-store-accent text-sm font-semibold text-white transition-colors hover:bg-store-accent/90"
              >
                Continuar con el pago
              </Link>
              <Link
                to="/carrito"
                onClick={cerrarDrawer}
                className="text-center text-[13px] font-semibold text-store-accent hover:underline"
              >
                Ver carrito completo
              </Link>
              <p className="flex items-center justify-center gap-2 text-xs text-store-ink-soft">
                Compra segura. Precios incluyen IGV.
              </p>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

interface StepperCompactoProps {
  cantidad: number;
  stock: number;
  onCambio: (cantidad: number) => void;
}

/** Stepper 110×38 con tope de stock (botón + deshabilitado al llegar al máximo). */
function StepperCompacto({ cantidad, stock, onCambio }: StepperCompactoProps): React.ReactElement {
  const alMaximo = cantidad >= stock;
  return (
    <div className="flex h-[38px] w-[110px] items-center rounded-md border border-store-line bg-store-surface">
      <button
        type="button"
        aria-label="Disminuir cantidad"
        onClick={() => onCambio(cantidad - 1)}
        disabled={cantidad <= 1}
        className="flex h-9 w-9 items-center justify-center text-store-ink disabled:cursor-not-allowed disabled:text-store-ink-mute"
      >
        <Minus size={16} strokeWidth={1.7} aria-hidden="true" />
      </button>
      <span className="flex h-9 flex-1 items-center justify-center text-sm font-semibold text-store-ink" aria-live="polite">
        {cantidad}
      </span>
      <button
        type="button"
        aria-label="Aumentar cantidad"
        onClick={() => onCambio(cantidad + 1)}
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
  );
}

function SkeletonDrawer(): React.ReactElement {
  return (
    <div className="flex flex-1 flex-col gap-5" aria-hidden="true">
      {Array.from({ length: 2 }).map((_, index) => (
        <div key={index} className="animate-pulse">
          <div className="flex gap-3">
            <div className="h-20 w-20 rounded-md bg-store-line/50" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-20 rounded-full bg-store-line/50" />
              <div className="h-4 w-full rounded-full bg-store-line/50" />
              <div className="h-3 w-28 rounded-full bg-store-line/50" />
            </div>
          </div>
          <div className="mt-4 h-[38px] w-[110px] rounded-md bg-store-line/50" />
        </div>
      ))}
    </div>
  );
}
