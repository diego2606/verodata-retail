/**
 * Integración del Custom Checkout de Culqi (checkout-js) — HU019.
 *
 * La tokenización de tarjeta/Yape la ejecuta el SDK de Culqi dentro de un
 * iframe: los datos sensibles JAMÁS pasan por nuestros servidores (evita el
 * requisito de certificación PCI DSS de la API directa). Nosotros solo
 * recibimos el token efímero (5 min, un solo uso) y lo enviamos a
 * POST /api/v1/pedidos.
 */

export interface CulqiToken {
  id: string;
}

interface CulqiInstance {
  open(): void;
  close(): void;
  culqi?: () => void;
  token?: CulqiToken | null;
  order?: unknown;
  error?: { mensaje?: string; user_message?: string } | null;
}

export type { CulqiInstance };

declare global {
  interface Window {
    CulqiCheckout?: new (publicKey: string, config: unknown) => CulqiInstance;
  }
}

/** Metodos habilitados para esta ola (Anexo 7): tarjeta y Yape. */
export type MetodoCulqi = 'tarjeta' | 'yape';

const SCRIPT_URL = 'https://js.culqi.com/checkout-js';
let cargaEnCurso: Promise<void> | null = null;

/** Carga el SDK de Culqi una sola vez (equivalente al lazy de Google Maps). */
export function cargarCulqi(): Promise<void> {
  if (window.CulqiCheckout) return Promise.resolve();
  if (cargaEnCurso) return cargaEnCurso;

  cargaEnCurso = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.onload = () => resolve();
    script.onerror = () => {
      cargaEnCurso = null;
      reject(new Error('No se pudo cargar el formulario de pago de Culqi'));
    };
    document.body.appendChild(script);
  });
  return cargaEnCurso;
}

export interface ConfiguracionCulqi {
  publicKey: string;
  /** Total en soles (el SDK lo convierte a centavos internamente). */
  totalSoles: number;
  email: string;
  nombres: string;
  apellidos: string;
  metodos: MetodoCulqi[];
  /** id del div donde embeber el formulario (solo modo embebido). */
  containerId?: string;
  /** true = modal centrado y responsive de Culqi (recomendado). */
  modal: boolean;
  /** Texto del botón de pago de Culqi, ej. "Pagar S/ 119.80". */
  textoBoton: string;
  logo?: string;
}

/** Config { settings, client, options, appearance } del Custom Checkout (pura). */
export function construirConfigCulqi(config: ConfiguracionCulqi): unknown {
  const { metodos, logo } = config;
  const paymentMethods: Record<string, boolean> = {
    tarjeta: metodos.includes('tarjeta'),
    yape: metodos.includes('yape'),
    billetera: false,
    bancaMovil: false,
    agente: false,
    cuotealo: false,
  };

  const options: Record<string, unknown> = {
    lang: 'auto',
    // Las cuotas reales del banco (installments_allowed del IIN) las resuelve Culqi.
    installments: true,
    modal: config.modal,
    paymentMethods,
    paymentMethodsSort: Object.keys(paymentMethods),
  };
  if (config.containerId) {
    options.container = `#${config.containerId}`;
  }

  return {
    settings: {
      title: 'VeroData Retail',
      currency: 'PEN',
      // Requerido para pagos Yape: monto en centavos (119.80 → 11980).
      amount: Math.round(config.totalSoles * 100),
    },
    client: {
      email: config.email,
      firstName: config.nombres,
      lastName: config.apellidos,
    },
    options,
    appearance: {
      theme: 'default',
      hiddenCulqiLogo: false,
      // El total ya se muestra en nuestro resumen; ocultamos el banner y su
      // barra de precio para no duplicar el botón "Pagar" dentro del modal.
      hiddenBanner: true,
      hiddenBannerContent: true,
      hiddenToolBarAmount: true,
      hiddenEmail: true, // El correo ya lo capturamos en el paso 2 (datos del comprador).
      menuType: 'select',
      logo: logo ?? null,
      defaultStyle: {
        bannerColor: '#2563EB',
        buttonBackground: '#2563EB',
        buttonTextColor: '#FFFFFF',
        menuColor: '#2563EB',
        linksColor: '#2563EB',
        priceColor: '#0F172A',
      },
      variables: {
        fontFamily: 'Inter',
        fontWeightNormal: '500',
        borderRadius: '8px',
        colorBackground: '#FFFFFF',
        colorPrimary: '#2563EB',
        colorPrimaryText: '#FFFFFF',
        colorText: '#0F172A',
        colorTextSecondary: '#475569',
        colorTextPlaceholder: '#94A3B8',
      },
    },
  };
}

/** Instancia el Custom Checkout de Culqi y conecta el callback de token. */
export function crearCheckoutCulqi(
  config: ConfiguracionCulqi,
  callbacks: {
    onToken: (token: CulqiToken) => void;
    onError: (mensaje: string) => void;
  }
): CulqiInstance {
  const SDK = window.CulqiCheckout;
  if (!SDK) throw new Error('El SDK de Culqi no está cargado');

  const instancia = new SDK(config.publicKey, construirConfigCulqi(config));
  instancia.culqi = () => {
    if (instancia.token) {
      callbacks.onToken(instancia.token);
      instancia.close();
    } else if (instancia.error) {
      callbacks.onError(
        instancia.error.user_message ?? instancia.error.mensaje ?? 'No pudimos procesar el pago'
      );
    }
  };
  return instancia;
}

/** Extrae la llave pública de las variables de entorno Vite. */
export function obtenerPublicKeyCulqi(): string | null {
  const key = import.meta.env.VITE_CULQI_PUBLIC_KEY;
  if (typeof key !== 'string') return null;
  const limpia = key.trim();
  return limpia.startsWith('pk_') ? limpia : null;
}
