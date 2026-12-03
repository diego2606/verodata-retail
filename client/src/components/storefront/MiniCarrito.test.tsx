import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MiniCarrito } from './MiniCarrito';
import { CartProvider, useCarrito } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import type { Carrito } from '../../types/carrito.types';

vi.mock('../../lib/carrito', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/carrito')>();
  return { ...original, carritoApi: { obtener: vi.fn(), agregar: vi.fn(), actualizarCantidad: vi.fn(), eliminar: vi.fn(), fusionar: vi.fn() } };
});

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));

const useAuthMock = vi.mocked(useAuth);

const CARRITO: Carrito = {
  items: [
    {
      producto_id: 'p-1',
      sku: 'POLO-001',
      nombre: 'Polo Everyday · Hombre',
      modelo_nombre: null,
      atributos: { COLOR: 'Azul marino', SIZE: 'M' },
      imagen_url: null,
      precio_regular: 99.9,
      precio_oferta: 59.9,
      precio_unitario: 59.9,
      cantidad: 1,
      stock: 1,
      stock_bajo: true,
      subtotal: 59.9,
    },
  ],
  total_items: 1,
  subtotal: 59.9,
};

/** Botón que abre el drawer (simula el ícono del header). */
function BotonAbrir(): React.ReactElement {
  const { abrirDrawer } = useCarrito();
  return <button type="button" onClick={abrirDrawer}>abrir</button>;
}

function montar(): ReturnType<typeof render> {
  return render(
    <MemoryRouter>
      <CartProvider>
        <BotonAbrir />
        <MiniCarrito />
      </CartProvider>
    </MemoryRouter>
  );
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

describe('MiniCarrito (HU020: drawer de la bolsa)', () => {
  it('no renderiza nada mientras está cerrado', () => {
    montar();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('muestra el título con el conteo y los ítems al abrirse (invitado vía localStorage)', async () => {
    localStorage.setItem('verodata_carrito', JSON.stringify(CARRITO));
    montar();

    fireEvent.click(screen.getByRole('button', { name: 'abrir' }));

    await waitFor(() => {
      expect(screen.getByText(/Mi bolsa \(1\)/)).toBeInTheDocument();
    });
    expect(screen.getByText('Polo Everyday · Hombre')).toBeInTheDocument();
    expect(screen.getByText('Azul marino · M')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aumentar cantidad' })).toBeDisabled();
  });

  it('elimina un ítem del carrito anónimo al pulsar Eliminar', async () => {
    localStorage.setItem('verodata_carrito', JSON.stringify(CARRITO));
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'abrir' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Eliminar/ })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Eliminar/ }));

    await waitFor(() => {
      const guardado = JSON.parse(localStorage.getItem('verodata_carrito') ?? '{}') as Carrito;
      expect(guardado.items).toHaveLength(0);
    });
  });

  it('muestra el estado vacío con llamada a la acción', async () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'abrir' }));

    await waitFor(() => {
      expect(screen.getByText('Tu bolsa está vacía')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Explorar la tienda' })).toBeInTheDocument();
  });
});
