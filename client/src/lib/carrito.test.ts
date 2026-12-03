import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  calcularEnvio,
  calcularTotal,
  textoEnvio,
  textoVariantes,
  errorCarrito,
  UMBRAL_ENVIO_GRATIS,
  COSTO_ENVIO,
} from './carrito';

vi.mock('./apiClient', () => ({
  ApiClientError: class extends Error {},
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

import { apiClient } from './apiClient';
import { carritoApi } from './carrito';

const apiMock = vi.mocked(apiClient);

describe('calcularEnvio (HU020 CA03: tarifa plana S/ 9.90, gratis > S/ 99)', () => {
  it('cobra la tarifa plana debajo del umbral', () => {
    expect(calcularEnvio(50)).toBe(COSTO_ENVIO);
    expect(calcularEnvio(UMBRAL_ENVIO_GRATIS)).toBe(COSTO_ENVIO);
  });

  it('no cobra envío sobre el umbral ni con bolsa vacía', () => {
    expect(calcularEnvio(UMBRAL_ENVIO_GRATIS + 0.1)).toBe(0);
    expect(calcularEnvio(0)).toBe(0);
  });
});

describe('calcularTotal (HU020 CA03: total en PEN)', () => {
  it('suma el envío cuando corresponde', () => {
    expect(calcularTotal(50)).toBe(Number((50 + COSTO_ENVIO).toFixed(2)));
  });

  it('es igual al subtotal con envío gratis', () => {
    expect(calcularTotal(150)).toBe(150);
  });
});

describe('textoEnvio (aviso del drawer)', () => {
  it('indica cuánto falta para el envío gratis', () => {
    expect(textoEnvio(79)).toEqual({ falta: 20, gratis: false });
  });

  it('confirma el envío gratis superado el umbral', () => {
    expect(textoEnvio(120)).toEqual({ falta: null, gratis: true });
  });

  it('sin productos no promete nada', () => {
    expect(textoEnvio(0)).toEqual({ falta: null, gratis: false });
  });
});

describe('textoVariantes (variante legible del SKU)', () => {
  it('une los valores ordenados por clave con " · "', () => {
    expect(textoVariantes({ SIZE: 'M', COLOR: 'Azul marino' })).toBe('Azul marino · M');
  });

  it('devuelve vacío sin atributos', () => {
    expect(textoVariantes({})).toBe('');
    expect(textoVariantes(null)).toBe('');
  });
});

describe('carritoApi (wrappers HTTP, HU020/HU021)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('obtener consulta GET /carrito', () => {
    carritoApi.obtener();
    expect(apiMock.get).toHaveBeenCalledWith('/api/v1/carrito', undefined);
  });

  it('agregar publica el producto y la cantidad', () => {
    carritoApi.agregar('p-1', 2);
    expect(apiMock.post).toHaveBeenCalledWith(
      '/api/v1/carrito/items',
      { producto_id: 'p-1', cantidad: 2 },
      undefined
    );
  });

  it('actualizarCantidad envía PATCH con el cuerpo correcto', () => {
    carritoApi.actualizarCantidad('p-1', 3);
    expect(apiMock.patch).toHaveBeenCalledWith('/api/v1/carrito/items/p-1', { cantidad: 3 }, undefined);
  });

  it('eliminar envía DELETE del ítem', () => {
    carritoApi.eliminar('p-1');
    expect(apiMock.delete).toHaveBeenCalledWith('/api/v1/carrito/items/p-1', undefined);
  });

  it('fusionar envía los ítems del carrito temporal (HU021)', () => {
    carritoApi.fusionar([{ producto_id: 'p-1', cantidad: 2 }]);
    expect(apiMock.post).toHaveBeenCalledWith(
      '/api/v1/carrito/fusionar',
      { items: [{ producto_id: 'p-1', cantidad: 2 }] },
      undefined
    );
  });
});

describe('errorCarrito (mapeo del envelope de error)', () => {
  class ApiClientErrorFake extends Error {}

  it('extrae el error de dominio del backend', () => {
    const error = { error: { code: 'STOCK_INSUFICIENTE', message: 'Sin stock', details: null } };
    expect(errorCarrito(error)?.code).toBe('STOCK_INSUFICIENTE');
  });

  it('devuelve null ante un error de red (ApiClientError)', () => {
    const red = Object.assign(new ApiClientErrorFake('red'), { name: 'ApiClientError' });
    expect(errorCarrito(red)).toBeNull();
  });

  it('devuelve null ante errores desconocidos', () => {
    expect(errorCarrito(null)).toBeNull();
  });
});
