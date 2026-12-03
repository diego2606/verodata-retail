import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  construirConfigCulqi,
  crearCheckoutCulqi,
  cargarCulqi,
  obtenerPublicKeyCulqi,
} from './pago';

describe('construirConfigCulqi (config del Custom Checkout, HU019)', () => {
  const base = {
    publicKey: 'pk_test_abc',
    totalSoles: 119.8,
    email: 'ana.garcia@email.com',
    nombres: 'Ana',
    apellidos: 'García Quispe',
    metodos: ['tarjeta' as const],
    modal: true,
    textoBoton: 'Pagar S/ 119.80',
  };

  it('convierte el total a centavos (119.80 → 11980) y usa PEN', () => {
    const config = construirConfigCulqi(base) as { settings: { amount: number; currency: string } };
    expect(config.settings.amount).toBe(11980);
    expect(config.settings.currency).toBe('PEN');
  });

  it('habilita solo los métodos pedidos y desactiva el resto', () => {
    const config = construirConfigCulqi({ ...base, metodos: ['tarjeta', 'yape'] }) as {
      options: { paymentMethods: Record<string, boolean> };
    };
    expect(config.options.paymentMethods.tarjeta).toBe(true);
    expect(config.options.paymentMethods.yape).toBe(true);
    expect(config.options.paymentMethods.cuotealo).toBe(false);
    expect(config.options.paymentMethods.agente).toBe(false);
  });

  it('abre en modal, oculta el banner duplicado y el email (ya está en el paso 2)', () => {
    const config = construirConfigCulqi(base) as {
      options: { modal: boolean; installments: boolean; container?: string };
      appearance: {
        hiddenEmail: boolean;
        hiddenBanner: boolean;
        hiddenToolBarAmount: boolean;
        buttonCardPayText?: string;
        defaultStyle: { buttonBackground: string };
      };
    };
    expect(config.options.modal).toBe(true);
    expect(config.options.container).toBeUndefined();
    expect(config.options.installments).toBe(true);
    expect(config.appearance.hiddenEmail).toBe(true);
    // Sin banner ni toolbar: evita el botón "Pagar" duplicado dentro del modal.
    expect(config.appearance.hiddenBanner).toBe(true);
    expect(config.appearance.hiddenToolBarAmount).toBe(true);
    expect(config.appearance.buttonCardPayText).toBeUndefined();
    expect(config.appearance.defaultStyle.buttonBackground).toBe('#2563EB');
  });

  it('en modo embebido apunta al contenedor indicado', () => {
    const config = construirConfigCulqi({ ...base, modal: false, containerId: 'culqi-embed' }) as {
      options: { modal: boolean; container: string };
    };
    expect(config.options.modal).toBe(false);
    expect(config.options.container).toBe('#culqi-embed');
  });
});

describe('cargarCulqi + crearCheckoutCulqi (SDK checkout-js)', () => {
  beforeEach(() => {
    delete (window as { CulqiCheckout?: unknown }).CulqiCheckout;
    document.querySelectorAll('script[src*="culqi"]').forEach((n) => n.remove());
  });

  it('carga el script de checkout-js una sola vez', async () => {
    (window as { CulqiCheckout?: unknown }).CulqiCheckout = vi.fn();
    await cargarCulqi();
    await cargarCulqi();
    expect(document.querySelectorAll('script[src*="js.culqi.com/checkout-js"]').length).toBeLessThanOrEqual(1);
  });

  it('conecta el callback y devuelve el token al padre (HU019: token → POST /pedidos)', async () => {
    let capturado: (() => void) | undefined;
    class SDKFalso {
      culqi?: () => void;
      token = { id: 'tkn_test_123' };
      error = null;
      constructor(_key: string, _config: unknown) {
        capturado = () => undefined;
      }
      open(): void {
        // El SDK dispara el callback con el token tras tokenizar.
        this.culqi?.();
      }
      close(): void {
        // noop
      }
    }
    (window as { CulqiCheckout?: unknown }).CulqiCheckout = SDKFalso;
    await cargarCulqi();

    const onToken = vi.fn();
    const instancia = crearCheckoutCulqi(
      {
        publicKey: 'pk_test_abc',
        totalSoles: 10,
        email: 'a@b.com',
        nombres: 'A',
        apellidos: 'B',
        metodos: ['tarjeta'],
        modal: true,
        textoBoton: 'Pagar',
      },
      { onToken, onError: vi.fn() }
    );
    instancia.open();

    expect(onToken).toHaveBeenCalledWith({ id: 'tkn_test_123' });
    expect(instancia.close).toBeTruthy();
    expect(capturado).toBeInstanceOf(Function);
  });

  it('reporta el error de la pasarela al padre', async () => {
    class SDKFalsoError {
      culqi?: () => void;
      token = null;
      error = { user_message: 'Tarjeta rechazada por el banco emisor' };
      open(): void {
        this.culqi?.();
      }
      close(): void {
        // noop
      }
    }
    (window as { CulqiCheckout?: unknown }).CulqiCheckout = SDKFalsoError;
    await cargarCulqi();

    const onError = vi.fn();
    const instancia = crearCheckoutCulqi(
      {
        publicKey: 'pk_test_abc',
        totalSoles: 10,
        email: 'a@b.com',
        nombres: 'A',
        apellidos: 'B',
        metodos: ['yape'],
        modal: true,
        textoBoton: 'Pagar',
      },
      { onToken: vi.fn(), onError }
    );
    instancia.open();

    expect(onError).toHaveBeenCalledWith('Tarjeta rechazada por el banco emisor');
  });
});

describe('obtenerPublicKeyCulqi (llave pública desde VITE_)', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('devuelve la llave cuando empieza con pk_', () => {
    vi.stubEnv('VITE_CULQI_PUBLIC_KEY', 'pk_test_6LNS0wsGNvNILKOs');
    expect(obtenerPublicKeyCulqi()).toBe('pk_test_6LNS0wsGNvNILKOs');
  });

  it('devuelve null si falta o no es una llave pública', () => {
    vi.stubEnv('VITE_CULQI_PUBLIC_KEY', '');
    expect(obtenerPublicKeyCulqi()).toBeNull();
    vi.stubEnv('VITE_CULQI_PUBLIC_KEY', 'sk_test_secreto');
    expect(obtenerPublicKeyCulqi()).toBeNull();
  });
});
