import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Lock,
  Package,
  Search,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { formatearPrecio } from '../../lib/storefront';
import {
  ETIQUETA_ESTADO,
  SIGUIENTE_ESTADO,
  pedidosApi,
  type PedidoDetalle,
  type PedidosAdminLista,
} from '../../lib/pedidos';
import { useApiData } from '../../lib/useApiData';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';

/**
 * HU022: gestión de pedidos del backoffice (ADMIN y SUPER_ADMIN).
 * Tema monocromático esmeralda: tabla densa, radios 6px, códigos en mono.
 * Cadena fija de estados: PENDIENTE → PAGADO → EN_CAMINO → ENTREGADO (+ CANCELADO con motivo).
 */

const ESTADO_OPTIONS = [
  { value: '', label: 'Todos los estados' },
  { value: 'PENDIENTE', label: 'Pendiente' },
  { value: 'PAGADO', label: 'Pagado' },
  { value: 'EN_CAMINO', label: 'En camino' },
  { value: 'ENTREGADO', label: 'Entregado' },
  { value: 'CANCELADO', label: 'Cancelado' },
];

const METODO_OPTIONS = [
  { value: '', label: 'Todos los métodos' },
  { value: 'TARJETA', label: 'Tarjeta' },
  { value: 'YAPE_PLIN', label: 'Yape' },
];

/** Colores de badge del backoffice (tenues sobre canvas, radios 6px). */
const BADGES_ADMIN: Record<string, string> = {
  PENDIENTE: 'bg-amber-500/10 text-amber-300 border border-amber-500/30',
  PAGADO: 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30',
  EN_CAMINO: 'bg-sky-500/10 text-sky-300 border border-sky-500/30',
  ENTREGADO: 'bg-ink/5 text-ink-soft border border-hairline',
  CANCELADO: 'bg-red-500/10 text-red-300 border border-red-500/30',
};

export function OrdersPage(): React.ReactElement {
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState('');
  const [metodo, setMetodo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [detalleId, setDetalleId] = useState<string | null>(null);

  const filtros = { busqueda: busqueda.trim(), estado, metodo, pagina, limite: 10 };
  const lista = useApiData<PedidosAdminLista>(
    `/api/v1/pedidos?${new URLSearchParams(Object.entries(filtros).map(([k, v]) => [k, String(v)]))}`
  );

  const hayFiltros = Boolean(busqueda.trim() || estado || metodo);

  const limpiar = useCallback(() => {
    setBusqueda('');
    setEstado('');
    setMetodo('');
    setPagina(1);
  }, []);

  return (
    <div>
      <div className="mb-xl flex flex-wrap items-end justify-between gap-md">
        <div>
          <h1 className="text-heading-lg font-medium text-ink">Pedidos</h1>
          <p className="mt-xs text-sm text-ink-mute">Órdenes de venta y su trazabilidad de estados.</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="mb-md flex flex-wrap items-center gap-sm">
        <div className="relative min-w-[240px] flex-1">
          <Search size={14} className="pointer-events-none absolute left-sm top-1/2 -translate-y-1/2 text-ink-faint" aria-hidden="true" />
          <Input
            type="search"
            value={busqueda}
            onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }}
            placeholder="Buscar por código ORD o documento…"
            aria-label="Buscar pedido por código o documento"
            className="pl-xl font-mono"
          />
        </div>
        <Select
          value={estado}
          onChange={(v) => { setEstado(v); setPagina(1); }}
          options={ESTADO_OPTIONS}
          aria-label="Filtrar por estado"
          containerClassName="min-w-[180px]"
        />
        <Select
          value={metodo}
          onChange={(v) => { setMetodo(v); setPagina(1); }}
          options={METODO_OPTIONS}
          aria-label="Filtrar por método de pago"
          containerClassName="min-w-[180px]"
        />
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-sm border border-hairline bg-canvas">
        {lista.estado.status === 'loading' && <TablaSkeleton />}
        {lista.estado.status === 'error' && (
          <div className="flex flex-col items-center gap-sm py-huge">
            <p className="text-sm text-ink">No pudimos cargar los pedidos</p>
            <Button variant="secondary" onClick={lista.recargar} className="rounded-sm">Reintentar</Button>
          </div>
        )}
        {lista.estado.status === 'success' && lista.estado.data.pedidos.length === 0 && (
          <div className="flex flex-col items-center gap-sm py-huge">
            <Package size={28} className="text-ink-faint" aria-hidden="true" />
            <p className="text-sm text-ink-soft">
              {hayFiltros ? 'Ningún pedido coincide con los filtros aplicados.' : 'Aún no hay pedidos registrados.'}
            </p>
            {hayFiltros && (
              <Button variant="secondary" onClick={limpiar} className="rounded-sm">Limpiar filtros</Button>
            )}
          </div>
        )}
        {lista.estado.status === 'success' && lista.estado.data.pedidos.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-hairline bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-ink-mute">
                  <th className="px-md py-sm font-medium">Código</th>
                  <th className="px-md py-sm font-medium">Comprador</th>
                  <th className="px-md py-sm font-medium">Fecha</th>
                  <th className="px-md py-sm font-medium text-right">Total</th>
                  <th className="px-md py-sm font-medium">Método</th>
                  <th className="px-md py-sm font-medium">Estado</th>
                  <th className="px-md py-sm font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-cool">
                {lista.estado.data.pedidos.map((pedido) => (
                  <tr key={pedido.pedido_id} className="transition-colors hover:bg-ink/[0.03]">
                    <td className="px-md py-sm font-mono text-xs text-ink">{pedido.codigo}</td>
                    <td className="px-md py-sm">
                      <p className="text-sm text-ink">{pedido.comprador}</p>
                      <p className="font-mono text-xs text-ink-mute">{pedido.documento}</p>
                    </td>
                    <td className="px-md py-sm text-xs text-ink-mute">
                      {formatearFechaCorta(pedido.creado_en)}
                    </td>
                    <td className="px-md py-sm text-right font-mono text-sm text-ink">
                      {formatearPrecio(pedido.total)}
                    </td>
                    <td className="px-md py-sm text-xs text-ink-soft">
                      {pedido.metodo_pago === 'TARJETA' ? 'Tarjeta' : 'Yape'}
                    </td>
                    <td className="px-md py-sm">
                      <span className={cn('rounded-sm px-2 py-0.5 text-xs font-medium', BADGES_ADMIN[pedido.estado])}>
                        {ETIQUETA_ESTADO[pedido.estado] ?? pedido.estado}
                      </span>
                    </td>
                    <td className="px-md py-sm text-right">
                      <button
                        type="button"
                        onClick={() => setDetalleId(pedido.pedido_id)}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Detalle
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Paginación */}
      {lista.estado.status === 'success' && lista.estado.data.total_paginas > 1 && (
        <div className="mt-sm flex items-center justify-between text-xs text-ink-mute">
          <span>
            {lista.estado.data.total} pedido{lista.estado.data.total === 1 ? '' : 's'} · página{' '}
            {lista.estado.data.pagina} de {lista.estado.data.total_paginas}
          </span>
          <div className="flex gap-xs">
            <Button
              variant="secondary"
              className="rounded-sm px-sm py-xxs text-xs"
              disabled={pagina <= 1}
              onClick={() => setPagina((p) => Math.max(1, p - 1))}
            >
              Anterior
            </Button>
            <Button
              variant="secondary"
              className="rounded-sm px-sm py-xxs text-xs"
              disabled={pagina >= lista.estado.data.total_paginas}
              onClick={() => setPagina((p) => p + 1)}
            >
              Siguiente
            </Button>
          </div>
        </div>
      )}

      {detalleId && (
        <DrawerPedido
          pedidoId={detalleId}
          onCerrar={() => setDetalleId(null)}
          onActualizado={lista.recargar}
        />
      )}
    </div>
  );
}

/* ─── Drawer de detalle y gestión (HU022 CA02/CA03) ─────────────────────────── */

function DrawerPedido({
  pedidoId,
  onCerrar,
  onActualizado,
}: {
  pedidoId: string;
  onCerrar: () => void;
  onActualizado: () => void;
}): React.ReactElement {
  const [detalle, setDetalle] = useState<PedidoDetalle | null>(null);
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando');
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);
  const [transicion, setTransicion] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState('');

  const cargar = useCallback(async (): Promise<void> => {
    setEstado('cargando');
    try {
      const respuesta = await pedidosApi.detalleAdmin(pedidoId);
      if (!respuesta.success) {
        setEstado('error');
        return;
      }
      setDetalle(respuesta.data);
      setEstado('listo');
    } catch {
      setEstado('error');
    }
  }, [pedidoId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function cambiar(nuevoEstado: string, motivo?: string): Promise<void> {
    if (!detalle) return;
    setTransicion(true);
    setMensaje(null);
    try {
      const respuesta = await pedidosApi.cambiarEstado(detalle ? pedidoId : '', nuevoEstado, motivo);
      if (!respuesta.success) {
        setMensaje({ tipo: 'error', texto: respuesta.error.message });
        return;
      }
      setMensaje({ tipo: 'exito', texto: respuesta.message });
      await cargar();
      onActualizado();
      if (nuevoEstado === 'CANCELADO') setCancelando(false);
    } catch {
      setMensaje({ tipo: 'error', texto: 'No se pudo actualizar el pedido' });
    } finally {
      setTransicion(false);
    }
  }

  const siguiente = detalle ? SIGUIENTE_ESTADO[detalle.estado] ?? '' : '';

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`Detalle del pedido ${detalle?.codigo ?? ''}`}>
      <button type="button" aria-label="Cerrar detalle" onClick={onCerrar} className="absolute inset-0 w-full cursor-default bg-black/60" />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-[480px] flex-col gap-y-4 overflow-y-auto bg-canvas border-l border-hairline p-lg shadow-xl">
        {/* Cabecera */}
        <div className="flex items-center gap-3">
          <h2 className="flex-1 font-mono text-lg font-medium text-ink">{detalle?.codigo ?? '…'}</h2>
          {detalle && (
            <span className={cn('rounded-sm px-2 py-0.5 text-xs font-medium', BADGES_ADMIN[detalle.estado])}>
              {ETIQUETA_ESTADO[detalle.estado] ?? detalle.estado}
            </span>
          )}
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="flex h-8 w-8 items-center justify-center rounded-sm text-ink hover:bg-ink/5">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {estado === 'cargando' && (
          <div className="flex animate-pulse flex-col gap-3" aria-hidden="true">
            <div className="h-16 rounded-sm bg-ink/5" />
            <div className="h-40 rounded-sm bg-ink/5" />
          </div>
        )}
        {estado === 'error' && (
          <p className="text-sm text-ink">No pudimos cargar el pedido.</p>
        )}

        {estado === 'listo' && detalle && (
          <>
            {mensaje && (
              <p
                role="status"
                aria-live="polite"
                className={cn(
                  'rounded-sm px-sm py-xs text-xs font-medium',
                  mensaje.tipo === 'exito' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-red-500/10 text-red-300'
                )}
              >
                {mensaje.texto}
              </p>
            )}

            {/* Snapshot del comprador */}
            <section className="rounded-sm border border-hairline bg-ink/[0.03] p-sm text-xs text-ink-soft">
              <p className="mb-xs text-xs font-medium uppercase tracking-wide text-ink-mute">Comprador</p>
              <p className="text-sm text-ink">
                {detalle.comprador.nombres} {detalle.comprador.apellidos} ·{' '}
                <span className="font-mono">{detalle.comprador.numero_documento}</span>
              </p>
              <p className="mt-1">{detalle.direccion_envio}</p>
              <p className="mt-1">
                {detalle.tipo_comprobante}
                {detalle.tipo_comprobante === 'FACTURA' && ' (datos fiscales en la orden)'}
              </p>
            </section>

            {/* Ítems */}
            <section>
              <p className="mb-xs text-xs font-medium uppercase tracking-wide text-ink-mute">Ítems</p>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-hairline text-left text-ink-mute">
                    <th className="py-xs font-medium">SKU / Ítem</th>
                    <th className="py-xs text-right font-medium">Cant.</th>
                    <th className="py-xs text-right font-medium">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline-cool">
                  {detalle.items.map((item) => (
                    <tr key={item.sku || item.nombre}>
                      <td className="py-xs pr-sm">
                        <p className="text-ink">{item.nombre}</p>
                        <p className="font-mono text-ink-mute">{item.sku}</p>
                      </td>
                      <td className="py-xs text-right text-ink-soft">× {item.cantidad}</td>
                      <td className="py-xs text-right font-mono text-ink">
                        {formatearPrecio(item.precio_unitario * item.cantidad)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* Resumen */}
            <section className="rounded-sm border border-hairline bg-ink/[0.03] p-sm text-xs text-ink-soft">
              <div className="flex items-center justify-between">
                <span>Total</span>
                <span className="font-mono text-sm text-ink">{formatearPrecio(detalle.total)}</span>
              </div>
              <p className="mt-1">
                {detalle.metodo_pago === 'TARJETA' ? 'Tarjeta' : 'Yape'} ·{' '}
                {detalle.tipo_comprobante}
              </p>
              {detalle.referencia_pago && (
                <p className="mt-1 flex items-center gap-1.5">
                  <Lock size={12} aria-hidden="true" /> Ref. pasarela:
                  <span className="font-mono">{detalle.referencia_pago}</span>
                  <button
                    type="button"
                    aria-label="Copiar referencia de pago"
                    onClick={() => void navigator.clipboard.writeText(detalle.referencia_pago ?? '')}
                    className="text-ink-mute hover:text-ink"
                  >
                    <Copy size={12} aria-hidden="true" />
                  </button>
                </p>
              )}
            </section>

            {/* Timeline de estados (auditable) */}
            <section>
              <p className="mb-xs text-xs font-medium uppercase tracking-wide text-ink-mute">Historial de estados</p>
              <ol className="flex flex-col gap-2">
                {detalle.timeline.map((evento, i) => (
                  <li key={`${evento.estado}-${i}`} className="flex items-start gap-2 text-xs">
                    <span aria-hidden="true" className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <Check size={10} strokeWidth={2.4} />
                    </span>
                    <div>
                      <p className="font-medium text-ink">{ETIQUETA_ESTADO[evento.estado] ?? evento.estado}</p>
                      <p className="text-ink-mute">
                        {formatearFechaCorta(evento.creado_en)} · por {evento.actor ?? 'sistema'}
                      </p>
                      {evento.motivo && <p className="text-red-300">Motivo: {evento.motivo}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {/* Acciones según la cadena fija (decisión de negocio 2) */}
            {siguiente ? (
              <div className="mt-auto flex flex-col gap-2 border-t border-hairline pt-md">
                <p className="flex items-center gap-1.5 text-xs text-ink-mute">
                  <Truck size={14} aria-hidden="true" />
                  Los estados avanzan en orden y no se pueden revertir.
                </p>
                <Button
                  variant="primary"
                  className="rounded-sm"
                  disabled={transicion}
                  onClick={() => void cambiar(siguiente)}
                >
                  {transicion ? 'Actualizando…' : `Marcar ${ETIQUETA_ESTADO[siguiente] ?? siguiente}`}
                </Button>
                {detalle.estado === 'PENDIENTE' || detalle.estado === 'PAGADO' ? (
                  <Button
                    variant="secondary"
                    className="rounded-sm border-red-500/40 text-red-300"
                    disabled={transicion}
                    onClick={() => setCancelando(true)}
                  >
                    Cancelar pedido
                  </Button>
                ) : null}
              </div>
            ) : (
              <p className="mt-auto flex items-center gap-1.5 border-t border-hairline pt-md text-xs text-ink-mute">
                <ShieldCheck size={14} aria-hidden="true" />
                Pedido en estado final: solo consulta.
              </p>
            )}
          </>
        )}
      </aside>

      {/* Modal de cancelación: motivo obligatorio (HU022 CA03) */}
      {cancelando && (
        <Modal onClose={() => setCancelando(false)} labelledBy="titulo-cancelar" panelClassName="w-full max-w-md rounded-sm border border-hairline bg-canvas p-lg shadow-xl">
          <div className="flex flex-col gap-sm">
            <h3 id="titulo-cancelar" className="text-base font-medium text-ink">
              Cancelar pedido
            </h3>
            <p className="flex items-start gap-sm text-sm text-ink-soft">
              <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-red-400" />
              Se notificará al cliente por correo. El stock no se restaura automáticamente:
              ajústalo en Inventario si aplica.
            </p>
            <textarea
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={3}
              placeholder="Motivo de cancelación (mínimo 10 caracteres)…"
              aria-label="Motivo de cancelación"
              className="w-full rounded-sm border border-hairline bg-canvas px-sm py-xs text-sm text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <div className="flex justify-end gap-xs">
              <Button variant="secondary" className="rounded-sm" onClick={() => setCancelando(false)}>
                Volver
              </Button>
              <Button
                variant="primary"
                className="rounded-sm"
                disabled={motivo.trim().length < 10 || transicion}
                onClick={() => void cambiar('CANCELADO', motivo)}
              >
                {transicion ? 'Cancelando…' : 'Confirmar cancelación'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function TablaSkeleton(): React.ReactElement {
  return (
    <div className="flex flex-col gap-px p-sm" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-md">
          <div className="h-4 w-32 rounded-full bg-ink/5" />
          <div className="h-4 flex-1 rounded-full bg-ink/5" />
          <div className="h-4 w-20 rounded-full bg-ink/5" />
          <div className="h-4 w-16 rounded-full bg-ink/5" />
        </div>
      ))}
    </div>
  );
}

/** Fecha corta es-PE con hora: "19 nov 2026". */
function formatearFechaCorta(iso: string): string {
  return new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(iso)
  );
}


