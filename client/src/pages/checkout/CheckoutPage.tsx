import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, MapPin, ShieldCheck } from 'lucide-react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { cn } from '../../lib/utils';
import { formatearPrecio } from '../../lib/storefront';
import { textoEnvio } from '../../lib/carrito';
import {
  CTA_CHECKOUT,
  TIPOS_DOCUMENTO,
  comprobanteSchema,
  compradorSchema,
  direccionSchema,
  errorDocumento,
  type CompradorFormValues,
  type DireccionFormValues,
  type TipoComprobante,
} from '../../lib/checkout';
import { cuentaApi } from '../../lib/cuenta';
import { LLAVE_ENTREGA, type DatosEntrega } from '../../lib/pedidos';
import { useAuth } from '../../context/AuthContext';
import { useCarrito } from '../../context/CartContext';
import { ProgresoCheckout } from '../../components/checkout/ProgresoCheckout';
import { PedidoColapsado } from '../../components/checkout/PedidoColapsado';
import { Select } from '../../components/ui/Select';
import type { DireccionItem, PerfilCliente } from '../../types/cuenta.types';

/** El picker de mapa se descarga solo cuando el usuario lo pide (HU017 CA05). */
const MapaUbicacionPicker = React.lazy(
  () => import('../../components/storefront/MapaUbicacionPicker')
);

const CAMPO =
  'h-12 w-full rounded-md border bg-store-surface px-3.5 text-sm text-store-ink placeholder:text-store-ink-mute focus:outline-none focus:ring-1 focus:ring-store-accent';
const BORDE = 'border-store-line focus:border-store-accent';
const OPCIONES_DOCUMENTO = TIPOS_DOCUMENTO.map((tipo) => ({
  value: tipo,
  label: tipo === 'CARNET_EXTRANJERIA' ? 'Carné de extranjería' : tipo,
}));

/** Contenedor angosto del checkout (Anexo 6): 1240px con lateral 100px. */
const CONTENEDOR = 'mx-auto w-full max-w-[1440px] px-6 py-8 md:px-16 lg:px-[100px]';

/** Estado que la sección de dirección reporta a la página (para "Continuar"). */
export interface EstadoDireccion {
  fuente: 'guardada' | 'formulario';
  elegida: DireccionItem | null;
  valores: DireccionFormValues | null;
  valida: boolean;
}

export function CheckoutPage(): React.ReactElement {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: sesionCargando } = useAuth();
  const { carrito, subtotal, mostrarAviso, aviso } = useCarrito();

  // Estado levantado del paso 2 para armar el payload del paso 3 (HU018).
  const [datosComprador, setDatosComprador] = useState<CompradorFormValues | null>(null);
  const [comprobante, setComprobante] = useState<{
    tipo: TipoComprobante;
    ruc: string;
    razon: string;
  }>({ tipo: 'BOLETA', ruc: '', razon: '' });
  const [estadoDireccion, setEstadoDireccion] = useState<EstadoDireccion | null>(null);
  const [continuando, setContinuando] = useState(false);

  /** Valida todo y guarda los datos de entrega para el paso de Pago. */
  async function continuar(): Promise<void> {
    if (continuando) return;
    setContinuando(true);
    try {
      if (!datosComprador) {
        mostrarAviso({ tipo: 'error', texto: 'Completa los datos del comprador' });
        return;
      }
      const comprobanteParsed = comprobanteSchema.safeParse({
        tipo_comprobante: comprobante.tipo,
        ruc_factura: comprobante.tipo === 'FACTURA' ? comprobante.ruc : undefined,
        razon_social_factura: comprobante.tipo === 'FACTURA' ? comprobante.razon : undefined,
      });
      if (!comprobanteParsed.success) {
        mostrarAviso({ tipo: 'error', texto: 'Revisa el comprobante (RUC y razón social)' });
        return;
      }

      let direccion: DatosEntrega['direccion'] | null = null;
      if (estadoDireccion?.fuente === 'guardada' && estadoDireccion.elegida) {
        const elegida = estadoDireccion.elegida;
        direccion = {
          departamento: elegida.departamento,
          provincia: elegida.provincia,
          distrito: elegida.distrito,
          direccion_linea: elegida.direccion_linea,
          referencia: elegida.referencia ?? undefined,
        };
      } else if (estadoDireccion?.fuente === 'formulario') {
        if (!estadoDireccion.valida || !estadoDireccion.valores) {
          mostrarAviso({ tipo: 'error', texto: 'Completa tu dirección de entrega' });
          return;
        }
        const { departamento, provincia, distrito, direccion_linea, referencia } =
          estadoDireccion.valores;
        direccion = { departamento, provincia, distrito, direccion_linea, referencia: referencia || undefined };
      }
      if (!direccion) {
        mostrarAviso({ tipo: 'error', texto: 'Elige o completa tu dirección de entrega' });
        return;
      }

      const entrega: DatosEntrega = {
        comprador: {
          tipo_documento: datosComprador.tipo_documento,
          numero_documento: datosComprador.numero_documento,
          nombres: datosComprador.nombres,
          apellidos: datosComprador.apellidos,
          email: datosComprador.email,
          telefono: datosComprador.telefono,
        },
        direccion,
        tipo_comprobante: comprobante.tipo,
        ruc_factura: comprobante.tipo === 'FACTURA' ? comprobante.ruc : undefined,
        razon_social_factura: comprobante.tipo === 'FACTURA' ? comprobante.razon : undefined,
      };
      sessionStorage.setItem(LLAVE_ENTREGA, JSON.stringify(entrega));
      void navigate('/checkout/pago');
    } finally {
      setContinuando(false);
    }
  }

  return (
    <div className={CONTENEDOR}>
      <div className="flex flex-col gap-6">
        <ProgresoCheckout
          pasoActual={2}
          onVolverAPaso={(paso) => {
            if (paso === 1) void navigate('/carrito');
          }}
        />

        <div>
          <h1 className="text-[32px] font-bold leading-tight text-store-ink">
            ¿Dónde recibes tu pedido?
          </h1>
          <p className="mt-2 text-sm text-store-ink-soft">
            Completa tus datos y elige una dirección de entrega.
          </p>
        </div>

        <PedidoColapsado />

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

        {sesionCargando ? (
          <SkeletonCheckout />
        ) : carrito && carrito.items.length === 0 ? (
          <BolsaVaciaCheckout />
        ) : (
          <div className="flex flex-col items-start gap-8 lg:flex-row">
            <div className="flex w-full flex-col gap-4 lg:max-w-[824px]">
              {!isAuthenticated && !sesionCargando && <RadioModoCompra />}
              <SeccionDatosComprador onListo={setDatosComprador} />
              <SeccionComprobante
                tipo={comprobante.tipo}
                ruc={comprobante.ruc}
                razon={comprobante.razon}
                onTipo={(tipo) => setComprobante((prev) => ({ ...prev, tipo }))}
                onRuc={(ruc) => setComprobante((prev) => ({ ...prev, ruc }))}
                onRazon={(razon) => setComprobante((prev) => ({ ...prev, razon }))}
              />
              <SeccionDireccion onEstado={setEstadoDireccion} />
              <ToastLlegada subtotal={subtotal} />
            </div>
            <aside className="w-full lg:max-w-[384px] lg:sticky lg:top-44">
              <ResumenCheckout onContinuar={() => void continuar()} continuando={continuando} />
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

/** Skeleton del checkout mientras se rehidrata la sesión (evita el flash del formulario). */
function SkeletonCheckout(): React.ReactElement {
  return (
    <div className="flex flex-col items-start gap-8 lg:flex-row" aria-hidden="true">
      <div className="flex w-full flex-col gap-4 lg:max-w-[824px]">
        {[1, 2, 3].map((seccion) => (
          <div
            key={seccion}
            className="animate-pulse rounded-lg border border-store-line bg-store-surface p-6"
          >
            <div className="h-5 w-56 rounded-full bg-store-line" />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="h-10 rounded-md bg-store-canvas" />
              <div className="h-10 rounded-md bg-store-canvas" />
              <div className="h-10 rounded-md bg-store-canvas" />
              <div className="h-10 rounded-md bg-store-canvas" />
            </div>
          </div>
        ))}
      </div>
      <div className="w-full animate-pulse rounded-lg border border-store-line bg-store-surface p-6 lg:max-w-[384px]">
        <div className="h-5 w-40 rounded-full bg-store-line" />
        <div className="mt-4 h-12 rounded-md bg-store-canvas" />
        <div className="mt-3 h-12 rounded-md bg-store-canvas" />
      </div>
    </div>
  );
}

/* ─── Modo de compra (HU014: checkout dual) ─────────────────────────────────── */

type ModoCompra = 'invitado' | 'cuenta';

function RadioModoCompra(): React.ReactElement {
  const [modo, setModo] = useState<ModoCompra>('invitado');

  function radio(modoOpcion: ModoCompra, texto: string): React.ReactElement {
    const activo = modo === modoOpcion;
    return (
      <label
        className={cn(
          'flex h-14 cursor-pointer flex-1 items-center gap-2.5 rounded-md border px-3.5 py-4 transition-colors',
          activo ? 'border-store-accent bg-[#EFF6FF]' : 'border-store-line bg-store-surface'
        )}
      >
        <input
          type="radio"
          name="modo-compra"
          checked={activo}
          onChange={() => setModo(modoOpcion)}
          className="h-5 w-5 cursor-pointer accent-[#2563EB]"
          aria-label={texto}
        />
        <span className="text-sm font-semibold text-store-ink">{texto}</span>
      </label>
    );
  }

  return (
    <section className="rounded-lg border border-store-line bg-store-surface p-6">
      <h2 className="text-xl font-bold text-store-ink">¿Cómo quieres continuar?</h2>
      <div className="mt-4 flex gap-4">
        {radio('invitado', 'Comprar como invitado')}
        {radio('cuenta', 'Ya tengo cuenta')}
      </div>
      {modo === 'cuenta' && <LoginInline />}
    </section>
  );
}

/** Login inline (HU015) con bloqueo de 5 minutos tras 3 intentos fallidos. */
function LoginInline(): React.ReactElement {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [bloqueadoHasta, setBloqueadoHasta] = useState<number | null>(null);
  const [restante, setRestante] = useState(0);

  useEffect(() => {
    if (bloqueadoHasta === null) return;
    const intervalo = window.setInterval(() => {
      const falta = Math.max(0, Math.ceil((bloqueadoHasta - Date.now()) / 1000));
      setRestante(falta);
      if (falta === 0) setBloqueadoHasta(null);
    }, 1000);
    return () => window.clearInterval(intervalo);
  }, [bloqueadoHasta]);

  async function enviar(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    try {
      const respuesta = await cuentaApi.login({ email: email.trim(), password });
      if (respuesta.success) {
        login(respuesta.data.token, respuesta.data.usuario, false);
      } else if (respuesta.error.code === 'MAX_LOGIN_ATTEMPTS') {
        setBloqueadoHasta(Date.now() + 5 * 60 * 1000);
        setError('Demasiados intentos fallidos. Tu acceso se bloqueó por seguridad.');
      } else {
        setError('Credenciales incorrectas');
      }
    } catch {
      setError('No se pudo conectar con el servidor');
    }
  }

  const bloqueado = bloqueadoHasta !== null;

  return (
    <form onSubmit={(e) => void enviar(e)} className="mt-4 flex flex-col gap-3 border-t border-store-line pt-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-store-ink">Correo electrónico</span>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={bloqueado}
          autoComplete="email"
          className={cn(CAMPO, BORDE)}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-store-ink">Contraseña</span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={bloqueado}
          autoComplete="current-password"
          className={cn(CAMPO, BORDE)}
        />
      </label>
      {error && (
        <p role="alert" className="flex items-start gap-2 text-[13px] font-medium text-store-offer">
          <AlertTriangle size={16} aria-hidden="true" className="mt-px shrink-0" />
          {error}
          {bloqueado && restante > 0 && (
            <span className="font-mono">({Math.floor(restante / 60)}:{String(restante % 60).padStart(2, '0')})</span>
          )}
        </p>
      )}
      <div className="flex items-center justify-between">
        <Link to="/cuenta/recuperar" className="text-[13px] font-semibold text-store-accent hover:underline">
          ¿Olvidaste tu contraseña?
        </Link>
        <button
          type="submit"
          disabled={bloqueado}
          className="h-10 rounded-md bg-store-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-store-ink/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {CTA_CHECKOUT.INICIAR_SESION}
        </button>
      </div>
    </form>
  );
}

/* ─── Datos del comprador (HU014 CA02, validación en vivo) ──────────────────── */

function SeccionDatosComprador({ onListo }: { onListo: (datos: CompradorFormValues | null) => void }): React.ReactElement {
  const { isAuthenticated } = useAuth();
  const [perfil, setPerfil] = useState<PerfilCliente | null>(null);

  const { register, watch, control, getValues, formState: { errors, isValid }, reset } = useForm<CompradorFormValues>({
    resolver: zodResolver(compradorSchema),
    mode: 'onChange',
    defaultValues: {
      nombres: '',
      apellidos: '',
      tipo_documento: 'DNI',
      numero_documento: '',
      email: '',
      telefono: '',
    },
  });

  // Reporta a la página los valores válidos (para armar el payload del pago).
  // El efecto por `isValid` cubre el prellenado del perfil: si el usuario no
  // toca nada pero los datos precargados son válidos, también se reportan.
  useEffect(() => {
    const suscripcion = watch((valores) => {
      onListo(isValid ? ({ ...valores } as CompradorFormValues) : null);
    });
    return () => suscripcion.unsubscribe();
  }, [watch, isValid, onListo]);

  useEffect(() => {
    onListo(isValid ? ({ ...getValues() } as CompradorFormValues) : null);
  }, [isValid, onListo, getValues]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void cuentaApi
      .obtenerPerfil()
      .then((respuesta) => {
        if (!respuesta.success) return;
        setPerfil(respuesta.data);
        reset({
          nombres: respuesta.data.nombres ?? '',
          apellidos: respuesta.data.apellidos ?? '',
          tipo_documento: respuesta.data.tipo_documento ?? 'DNI',
          numero_documento: respuesta.data.numero_documento ?? '',
          email: respuesta.data.email,
          telefono: respuesta.data.telefono ?? '',
        });
      })
      .catch(() => undefined);
  }, [isAuthenticated, reset]);

  const tipoDocumento = watch('tipo_documento');
  const numeroDocumento = watch('numero_documento');
  const avisoDocumento = numeroDocumento ? errorDocumento(tipoDocumento, numeroDocumento) : null;

  return (
    <section className="rounded-lg border border-store-line bg-store-surface p-6">
      <h2 className="text-xl font-bold text-store-ink">Datos del comprador</h2>
      <p className="mt-1 text-[13px] text-store-ink-soft">
        Usaremos esta información para tu comprobante y entrega.
      </p>
      {!isAuthenticated && perfil === null && (
        <p className="mt-2 text-xs text-store-ink-mute">
          Completa tus datos como invitado. Al crear cuenta después se guardarán en tu perfil.
        </p>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Campo label="Nombres" error={errors.nombres?.message}>
          <input {...register('nombres')} className={cn(CAMPO, BORDE, errors.nombres && 'border-store-offer')} placeholder="Ana" />
        </Campo>
        <Campo label="Apellidos" error={errors.apellidos?.message}>
          <input {...register('apellidos')} className={cn(CAMPO, BORDE, errors.apellidos && 'border-store-offer')} placeholder="García Quispe" />
        </Campo>
        <Campo label="Tipo de documento">
          <Controller
            name="tipo_documento"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                options={OPCIONES_DOCUMENTO}
                aria-label="Tipo de documento"
              />
            )}
          />
        </Campo>
        <Campo label="Número de documento" error={errors.numero_documento?.message ?? avisoDocumento ?? undefined}>
          <input
            {...register('numero_documento')}
            className={cn(CAMPO, BORDE, (errors.numero_documento || avisoDocumento) && 'border-store-offer')}
            inputMode={tipoDocumento === 'DNI' ? 'numeric' : 'text'}
            maxLength={12}
          />
        </Campo>
        <Campo label="Correo electrónico" error={errors.email?.message}>
          <input
            {...register('email')}
            type="email"
            autoComplete="email"
            className={cn(CAMPO, BORDE, errors.email && 'border-store-offer')}
            placeholder="ana.garcia@email.com"
          />
        </Campo>
        <Campo label="Celular" error={errors.telefono?.message}>
          <input
            {...register('telefono')}
            inputMode="numeric"
            maxLength={9}
            className={cn(CAMPO, BORDE, errors.telefono && 'border-store-offer')}
            placeholder="987654321"
          />
        </Campo>
      </div>
    </section>
  );
}

/* ─── Comprobante (BOLETA / FACTURA, requerido por pedidos) ─────────────────── */

interface SeccionComprobanteProps {
  tipo: TipoComprobante;
  ruc: string;
  razon: string;
  onTipo: (tipo: TipoComprobante) => void;
  onRuc: (ruc: string) => void;
  onRazon: (razon: string) => void;
}

function SeccionComprobante({ tipo, ruc, razon, onTipo, onRuc, onRazon }: SeccionComprobanteProps): React.ReactElement {
  const [errores, setErrores] = useState<string[]>([]);

  // Validación en vivo de Factura con el mismo esquema que consumirá el backend.
  useEffect(() => {
    if (tipo !== 'FACTURA') {
      setErrores([]);
      return;
    }
    const parsed = comprobanteSchema.safeParse({
      tipo_comprobante: tipo,
      ruc_factura: ruc,
      razon_social_factura: razon,
    });
    if (parsed.success) {
      setErrores([]);
      return;
    }
    const mensajes: string[] = [];
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === 'ruc_factura') mensajes[0] = issue.message;
      if (issue.path[0] === 'razon_social_factura') mensajes[1] = issue.message;
    }
    setErrores(mensajes);
  }, [tipo, ruc, razon]);

  return (
    <section className="rounded-lg border border-store-line bg-store-surface p-6">
      <h2 className="text-xl font-bold text-store-ink">Comprobante</h2>
      <div className="mt-4 flex gap-4">
        {(['BOLETA', 'FACTURA'] as const).map((opcion) => (
          <label
            key={opcion}
            className={cn(
              'flex h-14 cursor-pointer flex-1 items-center gap-2.5 rounded-md border px-3.5 py-4 transition-colors',
              tipo === opcion ? 'border-store-accent bg-[#EFF6FF]' : 'border-store-line bg-store-surface'
            )}
          >
            <input
              type="radio"
              name="comprobante"
              checked={tipo === opcion}
              onChange={() => onTipo(opcion)}
              className="h-5 w-5 cursor-pointer accent-[#2563EB]"
              aria-label={opcion}
            />
            <span className="text-sm font-semibold text-store-ink">{opcion === 'BOLETA' ? 'Boleta' : 'Factura'}</span>
          </label>
        ))}
      </div>
      {tipo === 'FACTURA' && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Campo label="RUC" error={errores[0]}>
            <input
              value={ruc}
              onChange={(e) => onRuc(e.target.value.replace(/\D/g, '').slice(0, 11))}
              inputMode="numeric"
              className={cn(CAMPO, BORDE)}
              placeholder="20123456789"
            />
          </Campo>
          <Campo label="Razón social" error={errores[1]}>
            <input
              value={razon}
              onChange={(e) => onRazon(e.target.value)}
              className={cn(CAMPO, BORDE)}
              placeholder="Comercial Andina S.A.C."
            />
          </Campo>
        </div>
      )}
    </section>
  );
}

/* ─── Dirección de entrega (HU017: libreta del registrado / formulario del invitado) ── */

function SeccionDireccion({ onEstado }: { onEstado: (estado: EstadoDireccion) => void }): React.ReactElement {
  const { isAuthenticated } = useAuth();
  const { mostrarAviso } = useCarrito();
  const [direcciones, setDirecciones] = useState<DireccionItem[]>([]);
  const [elegida, setElegida] = useState<DireccionItem | null>(null);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [mapaAbierto, setMapaAbierto] = useState(false);

  /** Reporta fuente=guardada cuando el usuario elige una dirección de la libreta. */
  function reportarGuardada(direccion: DireccionItem): void {
    setElegida(direccion);
    onEstado({ fuente: 'guardada', elegida: direccion, valores: null, valida: true });
  }

  useEffect(() => {
    if (!isAuthenticated) {
      setMostrarFormulario(true); // El invitado escribe su dirección directamente (HU014).
      return;
    }
    void cuentaApi
      .listarDirecciones()
      .then((respuesta) => {
        if (!respuesta.success) return;
        setDirecciones(respuesta.data);
        const principal = respuesta.data.find((d) => d.es_principal) ?? respuesta.data[0] ?? null;
        setElegida(principal);
        if (principal) onEstado({ fuente: 'guardada', elegida: principal, valores: null, valida: true });
        setMostrarFormulario(respuesta.data.length === 0);
      })
      .catch(() => undefined);
  }, [isAuthenticated, onEstado]);

  /** Persiste en la libreta (registrado, HU017) o adopta la dirección (invitado). */
  async function guardarDireccion(valores: DireccionFormValues): Promise<void> {
    if (!isAuthenticated) {
      // El invitado no tiene libreta: la dirección queda en el estado local del paso.
      mostrarAviso({ tipo: 'exito', texto: 'Dirección lista para tu pedido' });
      return;
    }
    try {
      const respuesta = await cuentaApi.crearDireccion({
        departamento: valores.departamento,
        provincia: valores.provincia,
        distrito: valores.distrito,
        direccion_linea: valores.direccion_linea,
        referencia: valores.referencia || null,
        latitud: valores.latitud ?? null,
        longitud: valores.longitud ?? null,
      });
      if (!respuesta.success) {
        mostrarAviso({ tipo: 'error', texto: 'No pudimos guardar tu dirección' });
        return;
      }
      setDirecciones((previas) => [...previas, respuesta.data]);
      setElegida(respuesta.data);
      setMostrarFormulario(false);
      mostrarAviso({ tipo: 'exito', texto: 'Dirección guardada en tu libreta' });
    } catch {
      mostrarAviso({ tipo: 'error', texto: 'No pudimos guardar tu dirección' });
    }
  }

  return (
    <section className="rounded-lg border border-store-line bg-store-surface p-6">
      <h2 className="text-xl font-bold text-store-ink">
        {isAuthenticated && direcciones.length > 0 && !mostrarFormulario ? 'Elige una dirección' : 'Dirección de entrega'}
      </h2>

      {isAuthenticated && direcciones.length > 0 && !mostrarFormulario && (
        <ul className="mt-4 flex flex-col gap-3">
          {direcciones.map((direccion) => {
            const activa = elegida?.id === direccion.id;
            return (
              <li key={direccion.id}>
                <label
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-md border px-4 py-3.5 transition-colors',
                    activa ? 'border-store-accent bg-[#EFF6FF]' : 'border-store-line bg-store-surface'
                  )}
                >
                  <input
                    type="radio"
                    name="direccion-entrega"
                    checked={activa}
                    onChange={() => reportarGuardada(direccion)}
                    className="h-5 w-5 cursor-pointer accent-[#2563EB]"
                    aria-label={direccion.es_principal ? 'Dirección principal' : direccion.direccion_linea}
                  />
                  <span className="flex flex-col gap-1">
                    <span className="text-sm font-semibold text-store-ink">
                      {direccion.es_principal ? 'Principal' : direccion.distrito}
                    </span>
                    <span className="text-[13px] text-store-ink-soft">
                      {direccion.direccion_linea}
                      {direccion.referencia ? ` · ${direccion.referencia}` : ''} · {direccion.distrito} {direccion.provincia}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {isAuthenticated && direcciones.length > 0 && !mostrarFormulario && (
        <button
          type="button"
          onClick={() => setMostrarFormulario(true)}
          className="mt-3 text-[13px] font-semibold text-store-accent hover:underline"
        >
          + Nueva dirección
        </button>
      )}

      {mostrarFormulario && (
        <FormularioDireccion
          onMapa={() => setMapaAbierto(true)}
          mapaAbierto={mapaAbierto}
          onCerrarMapa={() => setMapaAbierto(false)}
          onGuardar={(valores) => guardarDireccion(valores)}
          onEstado={onEstado}
          esRegistrado={isAuthenticated && direcciones.length > 0}
          onCancelar={() => setMostrarFormulario(false)}
        />
      )}
    </section>
  );
}

interface FormularioDireccionProps {
  onMapa: () => void;
  mapaAbierto: boolean;
  onCerrarMapa: () => void;
  /** Recibe la dirección validada; el padre decide si persiste o solo la adopta. */
  onGuardar: (valores: DireccionFormValues) => void | Promise<void>;
  /** Reporta el estado del formulario al paso (valores + validez). */
  onEstado: (estado: EstadoDireccion) => void;
  esRegistrado: boolean;
  onCancelar: () => void;
}

function FormularioDireccion({
  onMapa,
  mapaAbierto,
  onCerrarMapa,
  onGuardar,
  onEstado,
  esRegistrado,
  onCancelar,
}: FormularioDireccionProps): React.ReactElement {
  const [guardando, setGuardando] = useState(false);
  const { register, watch, setValue, formState: { errors, isValid } } = useForm<DireccionFormValues>({
    resolver: zodResolver(direccionSchema),
    mode: 'onChange',
    defaultValues: { departamento: 'Lima', provincia: 'Lima', distrito: '', direccion_linea: '', referencia: '' },
  });

  // Reporta los valores y la validez al pasar (para "Continuar con el pago").
  useEffect(() => {
    const suscripcion = watch((valores) => {
      onEstado({
        fuente: 'formulario',
        elegida: null,
        valores: isValid ? ({ ...valores } as DireccionFormValues) : null,
        valida: isValid,
      });
    });
    return () => suscripcion.unsubscribe();
  }, [watch, isValid, onEstado]);

  const valores = watch();

  const aplicarUbicacion = useCallback(
    (ubicacion: { latitud: number; longitud: number; distrito: string | null; direccion_linea: string | null; departamento: string | null; provincia: string | null }) => {
      if (ubicacion.departamento) setValue('departamento', ubicacion.departamento, { shouldValidate: true });
      if (ubicacion.provincia) setValue('provincia', ubicacion.provincia, { shouldValidate: true });
      if (ubicacion.distrito) setValue('distrito', ubicacion.distrito, { shouldValidate: true });
      if (ubicacion.direccion_linea) setValue('direccion_linea', ubicacion.direccion_linea, { shouldValidate: true });
      setValue('latitud', ubicacion.latitud);
      setValue('longitud', ubicacion.longitud);
      onCerrarMapa();
    },
    [onCerrarMapa, setValue]
  );

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Campo label="Departamento" error={errors.departamento?.message}>
          <input {...register('departamento')} className={cn(CAMPO, BORDE)} />
        </Campo>
        <Campo label="Provincia" error={errors.provincia?.message}>
          <input {...register('provincia')} className={cn(CAMPO, BORDE)} />
        </Campo>
        <Campo label="Distrito" error={errors.distrito?.message}>
          <input {...register('distrito')} className={cn(CAMPO, BORDE)} placeholder="Miraflores" />
        </Campo>
      </div>
      <Campo label="Dirección" error={errors.direccion_linea?.message}>
        <input
          {...register('direccion_linea')}
          className={cn(CAMPO, BORDE)}
          placeholder="Av. José Larco 123, dep. 402"
        />
      </Campo>
      <Campo label="Referencia (opcional)" error={errors.referencia?.message}>
        <input
          {...register('referencia')}
          className={cn(CAMPO, BORDE)}
          placeholder="Casa de color verde, frente al parque"
        />
      </Campo>

      <button
        type="button"
        onClick={onMapa}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-store-ink text-sm font-semibold text-white transition-colors hover:bg-store-ink/90"
      >
        <MapPin size={18} aria-hidden="true" />
        {CTA_CHECKOUT.MAPA}
      </button>

      {mapaAbierto && (
        <Suspense fallback={<div className="h-72 animate-pulse rounded-md bg-store-line/40" aria-hidden="true" />}>
          <MapaUbicacionPicker centroInicial={null} onConfirmar={aplicarUbicacion} onCancelar={onCerrarMapa} />
        </Suspense>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          disabled={!isValid || !valores.direccion_linea || guardando}
          onClick={() => {
            if (!isValid) return;
            const resultado = onGuardar(valores);
            if (resultado instanceof Promise) {
              setGuardando(true);
              void Promise.resolve(resultado).finally(() => setGuardando(false));
            }
          }}
          className="h-12 flex-1 rounded-md bg-store-accent text-sm font-semibold text-white transition-colors hover:bg-store-accent/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {guardando ? 'Guardando…' : CTA_CHECKOUT.GUARDAR_DIRECCION}
        </button>
        {esRegistrado && (
          <button
            type="button"
            onClick={onCancelar}
            className="h-12 rounded-md border border-store-line px-5 text-sm font-semibold text-store-ink hover:bg-store-canvas"
          >
            Cancelar
          </button>
        )}
      </div>
    </div>
  );
}

/* ─── Piezas de apoyo ───────────────────────────────────────────────────────── */

function ToastLlegada({ subtotal }: { subtotal: number }): React.ReactElement {
  const envio = textoEnvio(subtotal);
  return (
    <div className="flex items-start gap-2.5 rounded-md bg-[#F0FDF4] px-3.5 py-3.5 text-[13px] font-medium text-[#15803D]">
      <Check size={18} strokeWidth={1.7} aria-hidden="true" className="mt-px shrink-0" />
      {envio.gratis ? 'Llega mañana · Envío gratis' : 'Llega en 2-4 días'}
    </div>
  );
}

function ResumenCheckout({
  onContinuar,
  continuando,
}: {
  onContinuar: () => void;
  continuando: boolean;
}): React.ReactElement {
  const { carrito, subtotal, total } = useCarrito();
  const envio = textoEnvio(subtotal);
  const items = carrito?.items ?? [];

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg border border-store-line bg-store-surface p-6">
        <h2 className="text-xl font-bold text-store-ink">Resumen de compra</h2>
        <p className="mt-1 text-[13px] text-store-ink-soft">
          {carrito?.total_items ?? 0} productos en tu bolsa
        </p>
        <ul className="mt-3 flex flex-col gap-2">
          {items.map((item) => (
            <li key={item.producto_id} className="text-xs leading-[15px] text-store-ink">
              {item.nombre} · Cantidad: {item.cantidad} · {formatearPrecio(item.subtotal)}
            </li>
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
          onClick={onContinuar}
          disabled={continuando}
          className="mt-4 flex h-12 w-full items-center justify-center rounded-md bg-store-accent text-sm font-semibold text-white transition-colors hover:bg-store-accent/90 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {continuando ? 'Continuando…' : CTA_CHECKOUT.CONTINUAR}
        </button>

        <p className="mt-3 flex items-center gap-2 text-xs font-medium text-store-ink-soft">
          <ShieldCheck size={16} strokeWidth={1.7} aria-hidden="true" />
          Tu compra está protegida
        </p>
        <p className="mt-1 text-xs text-store-ink-soft">Cambios y devoluciones fáciles hasta 30 días.</p>
      </div>
    </div>
  );
}

function BolsaVaciaCheckout(): React.ReactElement {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl bg-store-surface px-8 py-8 text-center">
      <p className="text-[32px] font-bold leading-tight text-store-ink">Tu bolsa está vacía</p>
      <p className="text-base text-store-ink-soft">Agrega productos para continuar con tu compra</p>
      <Link
        to="/catalogo"
        className="flex h-12 w-64 items-center justify-center rounded-md bg-store-accent text-sm font-semibold text-white transition-colors hover:bg-store-accent/90"
      >
        Explorar la tienda
      </Link>
    </div>
  );
}

interface CampoProps {
  label: string;
  error?: string | null;
  children: React.ReactNode;
}

function Campo({ label, error, children }: CampoProps): React.ReactElement {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-store-ink">{label}</span>
      {children}
      {error && (
        <span role="alert" aria-live="polite" className="text-xs text-store-offer">
          {error}
        </span>
      )}
    </label>
  );
}
