import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';
import { formatearPrecio } from '../../lib/storefront';
import { ProgresoCheckout } from '../../components/checkout/ProgresoCheckout';
import { LLAVE_PEDIDO, type PedidoConfirmado } from '../../lib/pedidos';

const CONTENEDOR = 'mx-auto w-full max-w-[1440px] px-6 py-8 md:px-16 lg:px-[100px]';

const ETAPAS_PEDIDO = ['Pendiente', 'Pagado', 'Preparado', 'En camino', 'Entregado'] as const;

/**
 * Paso 4 del checkout — Confirmación (HU022 CA01: código público de la orden).
 * Muestra el resultado del pago con la timeline de estados del pedido.
 */
export function ConfirmacionPage(): React.ReactElement {
  const navigate = useNavigate();
  const [pedido, setPedido] = useState<PedidoConfirmado | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(LLAVE_PEDIDO);
      if (raw) setPedido(JSON.parse(raw) as PedidoConfirmado);
    } catch {
      setPedido(null);
    }
  }, []);

  if (!pedido) {
    return (
      <div className={CONTENEDOR}>
        <div className="flex flex-col items-center gap-4 rounded-xl bg-store-surface px-8 py-8 text-center">
          <p className="text-[32px] font-bold leading-tight text-store-ink">No encontramos tu pedido</p>
          <p className="text-base text-store-ink-soft">
            Si completaste una compra, revisa el correo de confirmación con el código de tu orden.
          </p>
          <button
            type="button"
            onClick={() => void navigate('/')}
            className="flex h-12 w-64 items-center justify-center rounded-md bg-store-accent text-sm font-semibold text-white transition-colors hover:bg-store-accent/90"
          >
            Ir al inicio
          </button>
        </div>
      </div>
    );
  }

  const pagado = pedido.estado === 'PAGADO';
  const indiceEstado = pagado ? 1 : 0;
  const metodoTexto = pedido.metodo_pago === 'TARJETA' ? 'Tarjeta' : 'Yape';

  return (
    <div className={CONTENEDOR}>
      <div className="flex flex-col gap-6">
        <ProgresoCheckout pasoActual={4} />

        <div className="flex flex-col items-center gap-4 rounded-xl bg-store-surface px-8 py-8 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#F0FDF4]">
            <Check size={40} strokeWidth={2.4} aria-hidden="true" className="text-[#15803D]" />
          </span>
          <p className="text-[32px] font-bold leading-tight text-store-ink">
            {pagado ? '¡Pedido confirmado!' : 'Pedido registrado'}
          </p>

          <p className="font-mono text-2xl font-bold text-store-ink" aria-live="polite">
            {pedido.codigo}
          </p>

          <div className="flex flex-col gap-1 text-[13px] text-store-ink-soft">
            <span>
              {metodoTexto} · {formatearPrecio(pedido.total)} · Incluye IGV
            </span>
            <span>Te enviamos la confirmación al correo con tu número de seguimiento.</span>
          </div>

          {pagado ? (
            <div className="mt-2 flex w-full max-w-xl flex-col gap-2 rounded-md bg-[#F0FDF4] px-3.5 py-3.5 text-[13px] font-medium text-[#15803D]">
              <span className="flex items-center justify-center gap-2">
                <Check size={18} strokeWidth={1.7} aria-hidden="true" />
                Pago aprobado por la pasarela
              </span>
            </div>
          ) : (
            <div className="mt-2 w-full max-w-xl rounded-md bg-amber-50 px-3.5 py-3.5 text-[13px] font-medium text-[#B45309]">
              Tu pedido está PENDIENTE de validación de pago, te avisaremos por correo.
            </div>
          )}

          {/* Timeline de estados (HU022) */}
          <ol className="mt-4 flex w-full max-w-xl flex-col gap-2" aria-label="Estados del pedido">
            {ETAPAS_PEDIDO.map((etapa, indice) => {
              const completado = indice <= indiceEstado;
              return (
                <li
                  key={etapa}
                  className={cn(
                    'flex items-center gap-2.5 text-sm',
                    completado ? 'font-semibold text-store-ink' : 'text-store-ink-mute'
                  )}
                >
                  <span
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white',
                      completado ? 'bg-store-accent' : 'bg-store-line'
                    )}
                    aria-hidden="true"
                  >
                    {completado ? <Check size={12} strokeWidth={2.4} /> : indice + 1}
                  </span>
                  {etapa}
                </li>
              );
            })}
          </ol>

          <div className="mt-4 flex w-full max-w-xl flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              to="/seguimiento"
              className="flex h-12 flex-1 items-center justify-center rounded-md bg-store-accent px-6 text-sm font-semibold text-white transition-colors hover:bg-store-accent/90"
            >
              Rastrear mi pedido
            </Link>
            <Link
              to="/"
              className="flex h-12 flex-1 items-center justify-center rounded-md border border-store-ink px-6 text-sm font-semibold text-store-ink transition-colors hover:bg-store-ink hover:text-white"
            >
              Seguir comprando
            </Link>
          </div>
          <p className="text-[13px] text-store-ink-soft">Todo tu estilo, en una sola bolsa.</p>
        </div>
      </div>
    </div>
  );
}

export function pedidoFueConfirmado(): boolean {
  return sessionStorage.getItem(LLAVE_PEDIDO) !== null;
}
