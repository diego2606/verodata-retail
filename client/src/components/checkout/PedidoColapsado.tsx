import React, { useState } from 'react';
import { ChevronDown, ChevronUp, ShoppingBag } from 'lucide-react';
import { formatearPrecio } from '../../lib/storefront';
import { useCarrito } from '../../context/CartContext';

/**
 * Barra plegable del pedido en el checkout (Anexo 6): "N productos · S/ X"
 * con "Ver detalle ⌄" que expande la lista de ítems.
 */
export function PedidoColapsado(): React.ReactElement {
  const { carrito } = useCarrito();
  const [abierto, setAbierto] = useState(false);

  const items = carrito?.items ?? [];
  const total = carrito?.total_items ?? 0;
  const subtotal = carrito?.subtotal ?? 0;

  return (
    <div className="rounded-lg border border-store-line bg-store-surface px-[18px] py-3.5">
      <div className="flex items-center gap-3">
        <ShoppingBag size={20} strokeWidth={1.7} aria-hidden="true" className="text-store-ink" />
        <span className="flex-1 text-sm font-semibold text-store-ink">
          {total} {total === 1 ? 'producto' : 'productos'} · {formatearPrecio(subtotal)}
        </span>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setAbierto((v) => !v)}
            aria-expanded={abierto}
            className="flex items-center gap-1 text-[13px] font-medium text-store-accent hover:underline"
          >
            {abierto ? 'Ocultar detalle' : 'Ver detalle'}
            {abierto ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
          </button>
        )}
      </div>

      {abierto && (
        <ul className="mt-3 flex flex-col gap-2 border-t border-store-line pt-3" aria-live="polite">
          {items.map((item) => (
            <li key={item.producto_id} className="flex items-center justify-between gap-2 text-[13px] text-store-ink-soft">
              <span className="min-w-0 truncate">
                {item.nombre} × {item.cantidad}
              </span>
              <span className="font-mono">{formatearPrecio(item.subtotal)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
