import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '../../lib/utils';
import { formatearPrecio } from '../../lib/storefront';
import {
  CLASES_ESTADO,
  ETIQUETA_ESTADO,
  pedidosApi,
  type PedidoDetalle,
  type PedidoResumen,
} from '../../lib/pedidos';
import { useCarrito } from '../../context/CartContext';

/**
 * HU022: pestaña "Mis pedidos" del perfil (solo lectura, decisión de negocio 1).
 * Tarjetas resumen + detalle con timeline de estados.
 */
export function MisPedidos(): React.ReactElement {
  const { mostrarAviso } = useCarrito();
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando');
  const [pedidos, setPedidos] = useState<PedidoResumen[]>([]);
  const [abiertos, setAbiertos] = useState<Record<string, PedidoDetalle | null>>({});

  async function cargar(): Promise<void> {
    setEstado('cargando');
    try {
      const respuesta = await pedidosApi.mis();
      if (!respuesta.success) {
        setEstado('error');
        return;
      }
      setPedidos(respuesta.data);
      setEstado('listo');
    } catch {
      setEstado('error');
    }
  }

  useEffect(() => {
    void cargar();
  }, []);

  async function alternarDetalle(pedidoId: string): Promise<void> {
    if (abiertos[pedidoId] !== undefined) {
      setAbiertos((prev) => {
        const copia = { ...prev };
        delete copia[pedidoId];
        return copia;
      });
      return;
    }
    setAbiertos((prev) => ({ ...prev, [pedidoId]: null }));
    const respuesta = await pedidosApi.detalle(pedidoId);
    if (respuesta.success) {
      setAbiertos((prev) => ({ ...prev, [pedidoId]: respuesta.data }));
    } else {
      mostrarAviso({ tipo: 'error', texto: respuesta.error.message });
      setAbiertos((prev) => {
        const copia = { ...prev };
        delete copia[pedidoId];
        return copia;
      });
    }
  }

  if (estado === 'cargando') {
    return (
      <div className="flex flex-col gap-4" aria-hidden="true">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="animate-pulse rounded-lg border border-store-line bg-store-canvas p-5">
            <div className="h-4 w-40 rounded-full bg-store-line/50" />
            <div className="mt-3 h-3 w-64 rounded-full bg-store-line/50" />
          </div>
        ))}
      </div>
    );
  }

  if (estado === 'error') {
    return (
      <div className="flex flex-col items-center gap-3 py-lg text-center">
        <p className="text-sm font-medium text-store-ink">No pudimos cargar tus pedidos</p>
        <button
          type="button"
          onClick={() => void cargar()}
          className="text-sm font-semibold text-store-accent hover:underline"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (pedidos.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-lg text-center">
        <p className="text-sm font-semibold text-store-ink">Aún no tienes pedidos</p>
        <a href="/" className="text-sm font-semibold text-store-accent hover:underline">
          Explorar la tienda
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {pedidos.map((pedido) => {
        const detalle = abiertos[pedido.pedido_id];
        const abierto = detalle !== undefined;
        return (
          <article key={pedido.pedido_id} className="rounded-lg border border-store-line bg-store-canvas p-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-base font-bold text-store-ink">{pedido.codigo}</span>
              <BadgeEstado estado={pedido.estado} />
              <span className="flex-1" />
              <button
                type="button"
                onClick={() => void alternarDetalle(pedido.pedido_id)}
                aria-expanded={abierto}
                className="flex items-center gap-1 text-[13px] font-semibold text-store-accent hover:underline"
              >
                {abierto ? 'Ocultar detalle' : 'Ver detalle'}
                {abierto ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            </div>
            <p className="mt-2 text-[13px] text-store-ink-soft">
              {formatearFecha(pedido.creado_en)} · {pedido.metodo_pago === 'TARJETA' ? 'Tarjeta' : 'Yape'} ·{' '}
              <span className="font-mono">{formatearPrecio(pedido.total)}</span> · Incluye IGV
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-store-ink-soft">
              {pedido.items.slice(0, 3).map((item) => (
                <span key={item.nombre} className="rounded-full border border-store-line px-2.5 py-1">
                  {item.nombre} × {item.cantidad}
                </span>
              ))}
              {pedido.items.length > 3 && <span>+{pedido.items.length - 3} más</span>}
            </div>

            {abierto && (
              <div className="mt-4 border-t border-store-line pt-4">
                {!detalle ? (
                  <p className="text-[13px] text-store-ink-soft" aria-live="polite">
                    Cargando detalle…
                  </p>
                ) : (
                  <DetallePedido detalle={detalle} />
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

/** Detalle: timeline de estados + snapshot + ítems + resumen (solo lectura). */
export function DetallePedido({ detalle }: { detalle: PedidoDetalle }): React.ReactElement {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="flex flex-col gap-4">
        <TimelineEstados timeline={detalle.timeline} estadoActual={detalle.estado} />
        <div className="rounded-md bg-store-canvas p-3 text-[13px] text-store-ink-soft">
          <p className="font-semibold text-store-ink">Enviar a</p>
          <p className="mt-1">{detalle.direccion_envio}</p>
          <p className="mt-1">
            {detalle.comprador.nombres} {detalle.comprador.apellidos} · {detalle.comprador.tipo_documento}{' '}
            {detalle.comprador.numero_documento}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <ul className="flex flex-col gap-2">
          {detalle.items.map((item) => (
            <li key={item.sku || item.nombre} className="flex items-center justify-between text-[13px] text-store-ink-soft">
              <span className="min-w-0 truncate">
                {item.nombre} × {item.cantidad}
              </span>
              <span className="font-mono">{formatearPrecio(item.precio_unitario * item.cantidad)}</span>
            </li>
          ))}
        </ul>
        <hr className="border-t border-store-line" />
        <div className="flex items-center justify-between">
          <span className="text-[18px] font-bold text-store-ink">Total</span>
          <span className="font-mono text-[22px] font-bold text-store-ink">
            {formatearPrecio(detalle.total)}
          </span>
        </div>
        <p className="text-xs text-store-ink-soft">
          {detalle.tipo_comprobante} ·{' '}
          {detalle.metodo_pago === 'TARJETA' ? 'Tarjeta' : 'Yape'}
          {detalle.referencia_pago ? ` · Ref. ${detalle.referencia_pago}` : ''}
        </p>
      </div>
    </div>
  );
}

/** Timeline vertical de estados con la etapa activa resaltada (HU022). */
export function TimelineEstados({
  timeline,
  estadoActual,
}: {
  timeline: Array<{ estado: string; creado_en: string; actor?: string; motivo?: string | null }>;
  estadoActual: string;
}): React.ReactElement {
  const ORDEN = ['PENDIENTE', 'PAGADO', 'EN_CAMINO', 'ENTREGADO'];
  const indiceActual = ORDEN.indexOf(estadoActual);

  return (
    <ol className="flex flex-col gap-2" aria-label="Historial de estados del pedido">
      {timeline.map((evento, indice) => {
        const activo = evento.estado === estadoActual;
        return (
          <li key={`${evento.estado}-${indice}`} className="flex items-start gap-2.5 text-sm">
            <span
              aria-hidden="true"
              className={cn(
                'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white',
                activo ? 'bg-store-accent' : 'bg-store-ok'
              )}
            >
              <Check size={12} strokeWidth={2.4} />
            </span>
            <div className="min-w-0">
              <span className={cn('font-semibold', activo ? 'text-store-ink' : 'text-store-ink-soft')}>
                {ETIQUETA_ESTADO[evento.estado] ?? evento.estado}
              </span>
              <span className="ml-2 text-xs text-store-ink-mute">{formatearFecha(evento.creado_en)}</span>
              {evento.actor && (
                <span className="ml-2 text-xs text-store-ink-mute">por {evento.actor}</span>
              )}
              {evento.motivo && (
                <p className="text-xs text-store-offer">Motivo: {evento.motivo}</p>
              )}
            </div>
          </li>
        );
      })}
      {indiceActual === -1 && estadoActual === 'CANCELADO' && null}
    </ol>
  );
}

/** Badge de estado del pedido (pastilla 999 con color por estado). */
export function BadgeEstado({ estado }: { estado: string }): React.ReactElement {
  return (
    <span
      className={cn(
        'rounded-full px-3 py-1 text-[11px] font-semibold',
        CLASES_ESTADO[estado] ?? 'bg-store-line text-store-ink-soft'
      )}
      aria-label={`Estado: ${ETIQUETA_ESTADO[estado] ?? estado}`}
    >
      {ETIQUETA_ESTADO[estado] ?? estado}
    </span>
  );
}

/** Fecha corta es-PE: "19 nov 2026". */
export function formatearFecha(iso: string): string {
  return new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(iso)
  );
}
