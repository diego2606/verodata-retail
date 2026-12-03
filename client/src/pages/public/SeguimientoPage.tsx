import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';
import { formatearPrecio } from '../../lib/storefront';
import { pedidosApi, type Seguimiento } from '../../lib/pedidos';
import { BadgeEstado, TimelineEstados, formatearFecha } from '../../components/storefront/MisPedidos';

const CONTENEDOR = 'mx-auto w-full max-w-[1440px] px-6 py-8 md:px-16 lg:px-[100px]';
const PATRON_CODIGO = /^ORD-\d{4}-[0-9A-F]{5}$/i;

/** Skeleton que calca la tarjeta de resultado mientras se consulta el pedido. */
function SkeletonResultado(): React.ReactElement {
  return (
    <div
      className="animate-pulse rounded-lg border border-store-line bg-store-surface p-6"
      aria-hidden="true"
      aria-live="polite"
    >
      <span className="sr-only">Consultando el estado de tu pedido…</span>
      <div className="flex items-center gap-3">
        <div className="h-6 w-40 rounded-full bg-store-line" />
        <div className="h-6 w-24 rounded-full bg-store-line" />
      </div>
      <div className="mt-3 h-4 w-72 rounded-full bg-store-line" />
      <div className="mt-4 flex flex-col gap-3 border-t border-store-line pt-4">
        {[1, 2, 3].map((paso) => (
          <div key={paso} className="flex items-center gap-2.5">
            <div className="h-5 w-5 rounded-full bg-store-line" />
            <div className="h-4 w-48 rounded-full bg-store-line" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * HU022 CA01: seguimiento público para INVITADOS (sin cuenta).
 * Código ORD + correo del comprador → estado del pedido.
 */
export function SeguimientoPage(): React.ReactElement {
  const [codigo, setCodigo] = useState('');
  const [email, setEmail] = useState('');
  const [resultado, setResultado] = useState<Seguimiento | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);

  const codigoValido = PATRON_CODIGO.test(codigo.trim());
  const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  async function consultar(): Promise<void> {
    if (!codigoValido || !correoValido) {
      setError('Revisa el código (formato ORD-2026-XXXXX) y tu correo.');
      return;
    }
    setBuscando(true);
    setError(null);
    try {
      const respuesta = await pedidosApi.seguimiento(codigo.trim().toUpperCase(), email.trim());
      if (!respuesta.success) {
        setError(respuesta.error.message);
        setResultado(null);
        return;
      }
      setResultado(respuesta.data);
    } catch {
      setError('No se pudo conectar con el servidor');
    } finally {
      setBuscando(false);
    }
  }

  return (
    <div className={CONTENEDOR}>
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div className="text-center">
          <h1 className="text-[32px] font-bold leading-tight text-store-ink">Sigue tu pedido</h1>
          <p className="mt-2 text-sm text-store-ink-soft">
            Ingresa el código de tu orden y el correo con el que compraste.
          </p>
        </div>

        <div className="rounded-lg border border-store-line bg-store-surface p-6">
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-store-ink">Código de orden</span>
              <input
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                placeholder="ORD-2026-XXXXX"
                className={cn(
                  'h-12 w-full rounded-md border border-store-line bg-store-surface px-3.5 font-mono text-sm text-store-ink placeholder:text-store-ink-mute focus:outline-none focus:ring-1 focus:ring-store-accent'
                )}
                maxLength={20}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-store-ink">Correo electrónico</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ana.garcia@email.com"
                className="h-12 w-full rounded-md border border-store-line bg-store-surface px-3.5 text-sm text-store-ink placeholder:text-store-ink-mute focus:outline-none focus:ring-1 focus:ring-store-accent"
              />
            </label>
            {!codigoValido && codigo.trim().length > 0 && (
              <p role="alert" className="text-xs text-store-offer">
                El código debe tener el formato ORD-2026-XXXXX.
              </p>
            )}
            <button
              type="button"
              onClick={() => void consultar()}
              disabled={buscando}
              className="h-12 w-full rounded-md bg-store-accent text-sm font-semibold text-white transition-colors hover:bg-store-accent/90 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {buscando ? 'Consultando…' : 'Consultar estado'}
            </button>
          </div>
        </div>

        {buscando && <SkeletonResultado />}

        {error && (
          <div role="alert" className="rounded-md bg-red-50 px-3.5 py-3.5 text-[13px] font-medium text-store-offer">
            {error}
          </div>
        )}

        {resultado && (
          <article className="rounded-lg border border-store-line bg-store-surface p-6">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-lg font-bold text-store-ink">{resultado.codigo}</span>
              <BadgeEstado estado={resultado.estado} />
              <span className="flex-1" />
              <span className="text-[13px] text-store-ink-soft">{formatearFecha(resultado.creado_en)}</span>
            </div>
            <p className="mt-2 text-[13px] text-store-ink-soft">
              {resultado.comprador_abreviado} · Entrega en {resultado.distrito} ·{' '}
              {resultado.metodo_pago === 'TARJETA' ? 'Tarjeta' : 'Yape'} ·{' '}
              <span className="font-mono">{formatearPrecio(resultado.total)}</span>
            </p>

            {resultado.estado === 'CANCELADO' ? (
              <div className="mt-4 rounded-md bg-red-50 px-3.5 py-3.5 text-[13px] font-medium text-store-offer">
                Este pedido fue cancelado
                {resultado.timeline.find((t) => t.estado === 'CANCELADO')?.motivo
                  ? ` — ${resultado.timeline.find((t) => t.estado === 'CANCELADO')?.motivo}`
                  : ''}
                .
              </div>
            ) : (
              <div className="mt-4 border-t border-store-line pt-4">
                <TimelineEstados timeline={resultado.timeline} estadoActual={resultado.estado} />
              </div>
            )}

            <ul className="mt-4 flex flex-col gap-1.5 border-t border-store-line pt-4 text-[13px] text-store-ink-soft">
              {resultado.items.map((item) => (
                <li key={item.nombre} className="flex items-center justify-between">
                  <span>
                    {item.nombre} × {item.cantidad}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-center gap-2 text-xs text-[#15803D]">
              <Check size={16} strokeWidth={1.7} aria-hidden="true" />
              Te avisamos por correo ante cada cambio de estado.
            </p>
          </article>
        )}
      </div>
    </div>
  );
}
