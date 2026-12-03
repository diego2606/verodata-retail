import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Lock, ShieldCheck } from 'lucide-react';
import { cn } from '../../lib/utils';
import { formatearPrecio } from '../../lib/storefront';
import { textoEnvio } from '../../lib/carrito';
import { useCarrito } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { pedidosApi, type DatosEntrega, type PedidoConfirmado } from '../../lib/pedidos';
import {
  cargarCulqi,
  crearCheckoutCulqi,
  obtenerPublicKeyCulqi,
  type CulqiInstance,
  type MetodoCulqi,
} from '../../lib/pago';
import { ProgresoCheckout } from '../../components/checkout/ProgresoCheckout';
import { PedidoColapsado } from '../../components/checkout/PedidoColapsado';
import { LLAVE_ENTREGA, LLAVE_PEDIDO } from '../../lib/pedidos';
import type { ItemCarrito } from '../../types/carrito.types';

const CONTENEDOR = 'mx-auto w-full max-w-[1440px] px-6 py-8 md:px-16 lg:px-[100px]';

/**
 * Paso 3 del checkout — Pago (HU019, Anexo 7 del brief): solo Tarjeta y Yape.
 * El formulario sensible lo renderiza el SDK de Culqi embebido y estilizado;
 * nosotros solo recibimos el token efímero y lo enviamos a POST /api/v1/pedidos.
 */
export function PasoPagoPage(): React.ReactElement {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { carrito, subtotal, total, limpiar, mostrarAviso } = useCarrito();

  const [metodo, setMetodo] = useState<MetodoCulqi>('tarjeta');
  const [estadoSdk, setEstadoSdk] = useState<'cargando' | 'listo' | 'sin-llave' | 'error'>('cargando');
  const [pagando, setPagando] = useState(false);
  const [errorPago, setErrorPago] = useState<string | null>(null);
  const [instanciaLista, setInstanciaLista] = useState(false);
  const instanciaRef = useRef<CulqiInstance | null>(null);

  const entrega = React.useMemo<DatosEntrega | null>(() => {
    try {
      const raw = sessionStorage.getItem(LLAVE_ENTREGA);
      return raw ? (JSON.parse(raw) as DatosEntrega) : null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!entrega) {
      void navigate('/checkout', { replace: true });
    }
  }, [entrega, navigate]);

  // Carga perezosa del SDK de Culqi.
  useEffect(() => {
    if (obtenerPublicKeyCulqi() === null) {
      setEstadoSdk('sin-llave');
      return;
    }
    void cargarCulqi()
      .then(() => setEstadoSdk('listo'))
      .catch(() => setEstadoSdk('error'));
  }, []);

  const items = React.useMemo(() => carrito?.items ?? [], [carrito]);

  const pagar = useCallback(
    async (tokenPago: string): Promise<void> => {
      if (!entrega) return;
      setPagando(true);
      setErrorPago(null);
      try {
        // El backend (schemas/pedido.schemas.ts) espera el comprador en el
        // primer nivel del JSON, no anidado (verificado en E2E).
        const respuesta = await pedidosApi.crear({
          tipo_documento: entrega.comprador.tipo_documento,
          numero_documento: entrega.comprador.numero_documento,
          nombres: entrega.comprador.nombres,
          apellidos: entrega.comprador.apellidos,
          email: entrega.comprador.email,
          telefono: entrega.comprador.telefono,
          direccion: entrega.direccion,
          tipo_comprobante: entrega.tipo_comprobante,
          ruc_factura: entrega.ruc_factura,
          razon_social_factura: entrega.razon_social_factura,
          metodo_pago: metodo === 'tarjeta' ? 'TARJETA' : 'YAPE_PLIN',
          token_pago: tokenPago,
          // Solo el invitado envía sus ítems; el registrado usa el carrito del servidor.
          items:
            isAuthenticated || !items.length
              ? undefined
              : items.map((item) => ({ producto_id: item.producto_id, cantidad: item.cantidad })),
        });
        if (!respuesta.success) {
          // Muestra el campo exacto que rechazó la validación (03-guidelines §3).
          const detalles = respuesta.error.details as Record<string, string[]> | null;
          let texto = respuesta.error.message;
          if (detalles && typeof detalles === 'object') {
            const campos = Object.entries(detalles).map(([campo, mensajes]) =>
              `${campo}: ${mensajes.join(', ')}`
            );
            if (campos.length > 0) texto = `${respuesta.error.message} → ${campos.join(' | ')}`;
          }
          setErrorPago(texto);
          mostrarAviso({ tipo: 'error', texto });
          return;
        }
        sessionStorage.setItem(LLAVE_PEDIDO, JSON.stringify(respuesta.data));
        await limpiar();
        void navigate('/checkout/confirmacion', { replace: true });
      } catch {
        setErrorPago('No se pudo conectar con el servidor');
      } finally {
        setPagando(false);
      }
    },
    [entrega, metodo, isAuthenticated, items, limpiar, mostrarAviso, navigate]
  );

  // Crea la instancia del checkout de Culqi (modal) al cambiar el método.
  useEffect(() => {
    if (estadoSdk !== 'listo') return;
    const publicKey = obtenerPublicKeyCulqi();
    if (!publicKey || !entrega) return;

    const instancia = crearCheckoutCulqi(
      {
        publicKey,
        totalSoles: total,
        email: entrega.comprador.email,
        nombres: entrega.comprador.nombres,
        apellidos: entrega.comprador.apellidos,
        metodos: [metodo],
        modal: true,
        textoBoton: `Pagar ${formatearPrecio(total)}`,
        logo: `${window.location.origin}/brand/logo-verodata.svg`,
      },
      {
        onToken: (token) => void pagar(token.id),
        onError: (mensaje) => setErrorPago(mensaje),
      }
    );
    instanciaRef.current = instancia;
    setInstanciaLista(true);

    return () => {
      instanciaRef.current = null;
      setInstanciaLista(false);
    };
    // total/pagar cambian con el carrito; recrear en cada cambio es más seguro
    // que mutar settings del SDK (no expone API para eso).
  }, [metodo, estadoSdk, total, entrega, pagar]);

  /** Abre el modal seguro de Culqi (botón "Pagar S/ X" del resumen). */
  function abrirPago(): void {
    setErrorPago(null);
    instanciaRef.current?.open();
  }

  if (!entrega) return <div className={CONTENEDOR} />;

  const envio = textoEnvio(subtotal);

  return (
    <div className={CONTENEDOR}>
      <div className="flex flex-col gap-6">
        <ProgresoCheckout
          pasoActual={3}
          onVolverAPaso={(paso) => {
            if (paso === 1) void navigate('/carrito');
            if (paso === 2) void navigate('/checkout');
          }}
        />

        <div>
          <h1 className="text-[32px] font-bold leading-tight text-store-ink">Elige cómo pagar</h1>
          <p className="mt-2 text-sm text-store-ink-soft">
            Selecciona tu método de pago y completa tu compra de forma segura.
          </p>
        </div>

        <PedidoColapsado />

        {errorPago && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md bg-red-50 px-3.5 py-3.5 text-[13px] font-medium text-store-offer"
          >
            <AlertTriangle size={18} aria-hidden="true" className="mt-px shrink-0" />
            {errorPago}
          </div>
        )}

        <div className="flex flex-col items-start gap-8 lg:flex-row">
          {/* Métodos (Anexo 7: solo Tarjeta y Yape) */}
          <div className="flex w-full flex-col gap-3 lg:max-w-[824px]">
            {metodoCard('tarjeta', 'Tarjeta', 'Crédito o débito')}
            {metodoCard('yape', 'Yape', 'Paga desde tu app Yape')}

            <p className="flex items-center gap-2 text-xs font-medium text-[#15803D]">
              <Lock size={18} strokeWidth={1.7} aria-hidden="true" />
              Pago protegido · PCI DSS · Tus datos se transmiten de forma cifrada.
            </p>
            {pagando && (
              <p className="text-[13px] font-medium text-store-ink" aria-live="polite">
                Confirmando tu pedido…
              </p>
            )}
          </div>

          {/* Resumen SOLO LECTURA (Anexo 7): el monto queda congelado aquí */}
          <aside className="w-full lg:max-w-[384px] lg:sticky lg:top-44">
            <div className="rounded-lg border border-store-line bg-store-surface p-6">
              <h2 className="text-xl font-bold text-store-ink">Resumen de compra</h2>
              <p className="mt-1 text-[13px] text-store-ink-soft">
                {carrito?.total_items ?? 0} productos en tu bolsa
              </p>
              <ul className="mt-3 flex flex-col gap-3">
                {items.map((item) => (
                  <ItemSoloLectura key={item.producto_id} item={item} />
                ))}
              </ul>
              <hr className="my-3 border-t border-store-line" />
              <div className="flex items-center justify-between text-sm">
                <span className="text-store-ink-soft">Subtotal</span>
                <span className="font-semibold text-store-ink">{formatearPrecio(subtotal)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-store-ink-soft">Envío</span>
                <span className={cn('font-semibold', envio.gratis ? 'text-[#15803D]' : 'text-store-ink')}>
                  {envio.gratis ? 'GRATIS' : formatearPrecio(total - subtotal)}
                </span>
              </div>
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
                onClick={abrirPago}
                disabled={!instanciaLista || pagando}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-md bg-store-accent text-sm font-semibold text-white transition-colors hover:bg-store-accent/90 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {pagando ? 'Confirmando…' : `Pagar ${formatearPrecio(total)}`}
              </button>
              {!instanciaLista && estadoSdk === 'cargando' && (
                <p className="mt-2 text-center text-[11px] text-store-ink-soft">
                  Cargando el formulario de pago seguro…
                </p>
              )}
              <p className="mt-3 flex items-center gap-2 text-xs font-medium text-store-ink-soft">
                <ShieldCheck size={16} strokeWidth={1.7} aria-hidden="true" />
                Tu compra está protegida
              </p>
              <p className="mt-1 text-xs text-store-ink-soft">Cambios y devoluciones fáciles hasta 30 días.</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );

  function metodoCard(id: MetodoCulqi, nombre: string, subtitulo: string): React.ReactElement {
    const seleccionado = metodo === id;
    return (
      <div
        className={cn(
          'rounded-lg border bg-store-surface p-5 transition-colors',
          seleccionado ? 'border-store-accent' : 'border-store-line'
        )}
      >
        <label className="flex cursor-pointer items-center gap-3">
          <input
            type="radio"
            name="metodo-pago"
            checked={seleccionado}
            onChange={() => setMetodo(id)}
            className="h-5 w-5 cursor-pointer accent-[#2563EB]"
            aria-label={nombre}
          />
          <span className="flex-1 text-base font-semibold text-store-ink">{nombre}</span>
          <span className={cn('text-xs font-medium', seleccionado ? 'text-store-accent' : 'text-store-ink-soft')}>
            {seleccionado ? 'Seleccionado' : subtitulo}
          </span>
        </label>

        {seleccionado && (
          <div className="mt-4 border-t border-store-line pt-4">
            {estadoSdk === 'cargando' && (
              <p className="text-[13px] text-store-ink-soft" aria-live="polite">
                Cargando el formulario de pago seguro…
              </p>
            )}
            {estadoSdk === 'sin-llave' && (
              <p className="text-[13px] font-medium text-store-offer" role="alert">
                La pasarela de pagos no está configurada (falta VITE_CULQI_PUBLIC_KEY).
              </p>
            )}
            {estadoSdk === 'error' && (
              <p className="text-[13px] font-medium text-store-offer" role="alert">
                No pudimos cargar el formulario de pago. Reintenta en unos segundos.
              </p>
            )}
            {estadoSdk === 'listo' && (
              <p className="text-[13px] text-store-ink-soft">
                Al pulsar <span className="font-semibold text-store-ink">Pagar {formatearPrecio(total)}</span> se
                abrirá el formulario seguro de {id === 'yape' ? 'Yape (celular + código de aprobación)' : 'tarjeta'}.
              </p>
            )}
          </div>
        )}
      </div>
    );
  }
}

/** Ítem de solo lectura con el patrón ItemBolsaCompacto pero sin acciones. */
function ItemSoloLectura({ item }: { item: ItemCarrito }): React.ReactElement {
  return (
    <li className="flex items-start gap-3">
      <img
        src={item.imagen_url ?? '/brand/logo-verodata.svg'}
        alt={item.nombre}
        className="h-20 w-20 shrink-0 rounded-md border border-store-line object-cover"
        loading="lazy"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-sm font-semibold leading-tight text-store-ink">{item.nombre}</span>
        <span className="font-mono text-[15px] font-bold text-store-offer">
          {formatearPrecio(item.precio_unitario)}
        </span>
        <span className="text-xs text-store-ink-soft">Cantidad: {item.cantidad}</span>
      </div>
    </li>
  );
}

export { LLAVE_PEDIDO, LLAVE_ENTREGA };
export type { PedidoConfirmado };
