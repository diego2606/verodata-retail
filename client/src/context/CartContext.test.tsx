import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CartProvider, useCarrito } from './CartContext';
import { carritoApi } from '../lib/carrito';
import type { Carrito } from '../types/carrito.types';

vi.mock('./AuthContext', () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from './AuthContext';

const useAuthMock = vi.mocked(useAuth);

vi.mock('../lib/carrito', async (importOriginal) => {
  const original = await importOriginal<typeof import('../lib/carrito')>();
  return {
    ...original,
    carritoApi: {
      obtener: vi.fn(),
      agregar: vi.fn(),
      actualizarCantidad: vi.fn(),
      eliminar: vi.fn(),
      fusionar: vi.fn(),
    },
  };
});

const carritoApiMock = vi.mocked(carritoApi);

const PRODUCTO = {
  id: 'p-1',
  sku: 'POLO-001',
  nombre: 'Polo Everyday · Hombre',
  modelo_id: null,
    modelo_nombre: null,
  atributos: { COLOR: 'Azul marino', SIZE: 'M' },
  imagen_url: null,
  precio_regular: 99.9,
  precio_oferta: 59.9,
  precio_unitario: 59.9,
  stock: 1,
};

function carrito(parcial: Partial<Carrito>): Carrito {
  return { items: [], total_items: 0, subtotal: 0, ...parcial };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useAuthMock.mockReturnValue({
    isAuthenticated: false,
    isLoading: false,
    token: null,
    usuario: null,
    login: vi.fn(),
    logout: vi.fn(),
    actualizarSesion: vi.fn(),
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('CartContext — modo invitado (HU020 CA04)', () => {
  it('agrega al carrito anónimo y persiste en localStorage', async () => {
    const { result } = renderHook(() => useCarrito(), { wrapper: Wrapper });

    act(() => result.current.agregar(PRODUCTO, 1));

    expect(result.current.totalItems).toBe(1);
    expect(result.current.carrito?.items[0].producto_id).toBe('p-1');
    expect(result.current.carrito?.items[0].stock_bajo).toBe(true);
    expect(result.current.drawerAbierto).toBe(true);

    const guardado = JSON.parse(localStorage.getItem('verodata_carrito') ?? '{}') as Carrito;
    expect(guardado.items).toHaveLength(1);
  });

  it('respeta el tope de stock al agregar más de lo disponible (CA02)', async () => {
    const { result } = renderHook(() => useCarrito(), { wrapper: Wrapper });

    act(() => result.current.agregar(PRODUCTO, 5));

    expect(result.current.carrito?.items[0].cantidad).toBe(1);
  });

  it('actualiza cantidad sin exceder el stock', async () => {
    const { result } = renderHook(() => useCarrito(), { wrapper: Wrapper });
    act(() => result.current.agregar({ ...PRODUCTO, stock: 10 }, 1));

    await act(async () => {
      await result.current.actualizarCantidad('p-1', 4);
    });

    expect(result.current.carrito?.items[0].cantidad).toBe(4);
    expect(result.current.carrito?.items[0].subtotal).toBe(Number((59.9 * 4).toFixed(2)));
  });

  it('elimina ítems del carrito anónimo', async () => {
    const { result } = renderHook(() => useCarrito(), { wrapper: Wrapper });
    act(() => result.current.agregar(PRODUCTO, 1));

    await act(async () => {
      await result.current.eliminar('p-1');
    });

    expect(result.current.totalItems).toBe(0);
    expect(JSON.parse(localStorage.getItem('verodata_carrito') ?? '{}')).toMatchObject({
      items: [],
    });
  });
});

describe('CartContext — modo cuenta (HU021: fusión al login)', () => {
  it('fusiona el carrito temporal al iniciar sesión y lo limpia (CA02/CA04)', async () => {
    localStorage.setItem(
      'verodata_carrito',
      JSON.stringify(
        carrito({
          items: [
            {
              ...PRODUCTO,
              producto_id: 'p-1',
              cantidad: 2,
              stock_bajo: true,
              subtotal: 119.8,
            },
          ],
          total_items: 2,
          subtotal: 119.8,
        })
      )
    );
    carritoApiMock.fusionar.mockResolvedValue({
      success: true,
      message: 'ok',
      data: carrito({ items: [], total_items: 2, subtotal: 119.8 }),
    });

    useAuthMock.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      token: 't',
      usuario: { id: 'u-1', email: 'cli@verodata.com', rol: 'CLIENTE' },
      login: vi.fn(),
      logout: vi.fn(),
      actualizarSesion: vi.fn(),
    });

    const { result } = renderHook(() => useCarrito(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.cargando).toBe(false);
    });

    expect(carritoApiMock.fusionar).toHaveBeenCalledWith([
      { producto_id: 'p-1', cantidad: 2 },
    ]);
    expect(JSON.parse(localStorage.getItem('verodata_carrito') ?? '{}')).toMatchObject({
      items: [],
    });
  });

  it('sin carrito temporal solo consulta el carrito del servidor', async () => {
    carritoApiMock.obtener.mockResolvedValue({
      success: true,
      message: 'ok',
      data: carrito({ total_items: 3 }),
    });

    useAuthMock.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      token: 't',
      usuario: { id: 'u-1', email: 'cli@verodata.com', rol: 'CLIENTE' },
      login: vi.fn(),
      logout: vi.fn(),
      actualizarSesion: vi.fn(),
    });

    const { result } = renderHook(() => useCarrito(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.cargando).toBe(false);
    });

    expect(carritoApiMock.fusionar).not.toHaveBeenCalled();
    expect(result.current.totalItems).toBe(3);
  });
});

describe('CartContext — cálculos derivados (HU020 CA03)', () => {
  it('calcula envío y total según el umbral de S/ 99', async () => {
    const { result } = renderHook(() => useCarrito(), { wrapper: Wrapper });
    act(() => result.current.agregar({ ...PRODUCTO, stock: 10 }, 1));

    expect(result.current.subtotal).toBe(59.9);
    expect(result.current.envio).toBe(9.9);
    expect(result.current.total).toBe(69.8);
  });
});

function Wrapper({ children }: { children: React.ReactNode }): React.ReactElement {
  return <CartProvider>{children}</CartProvider>;
}
