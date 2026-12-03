import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CarritoPage } from './CarritoPage';
import { CartProvider } from '../../context/CartContext';
import { carritoApi } from '../../lib/carrito';
import { useAuth } from '../../context/AuthContext';
import type { Carrito } from '../../types/carrito.types';

vi.mock('../../lib/carrito', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/carrito')>();
  return { ...original, carritoApi: { obtener: vi.fn(), agregar: vi.fn(), actualizarCantidad: vi.fn(), eliminar: vi.fn(), fusionar: vi.fn() } };
});

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));

const useAuthMock = vi.mocked(useAuth);

const carritoApiMock = vi.mocked(carritoApi);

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
      cantidad: 2,
      stock: 1,
      stock_bajo: true,
      subtotal: 119.8,
    },
    {
      producto_id: 'p-2',
      sku: 'ZAP-002',
      nombre: 'Court Essential · Unisex',
      modelo_nombre: null,
      atributos: { COLOR: 'Blanco', SIZE: '40' },
      imagen_url: null,
      precio_regular: 249.9,
      precio_oferta: 149.9,
      precio_unitario: 149.9,
      cantidad: 1,
      stock: 10,
      stock_bajo: false,
      subtotal: 149.9,
    },
  ],
  total_items: 3,
  subtotal: 269.7,
};

function montar(): ReturnType<typeof render> {
  return render(
    <MemoryRouter>
      <CartProvider>
        <CarritoPage />
      </CartProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useAuthMock.mockReturnValue({
    isAuthenticated: true,
    isLoading: false,
    token: 't',
    usuario: { id: 'u-1', email: 'cli@verodata.com', rol: 'CLIENTE', nombre: 'Clara' },
    login: vi.fn(),
    logout: vi.fn(),
    actualizarSesion: vi.fn(),
  });
});

describe('CarritoPage (HU020: página de la bolsa)', () => {
  it('lista los ítems y el resumen con envío GRATIS sobre S/ 99', async () => {
    carritoApiMock.obtener.mockResolvedValue({ success: true, message: 'ok', data: CARRITO });
    montar();

    await waitFor(() => {
      expect(screen.getByText('Polo Everyday · Hombre')).toBeInTheDocument();
    });

    expect(screen.getByText('Court Essential · Unisex')).toBeInTheDocument();
    expect(screen.getByText('3 productos en tu bolsa')).toBeInTheDocument();
    expect(screen.getByText('GRATIS')).toBeInTheDocument();
    expect(screen.getByText('Incluye IGV')).toBeInTheDocument();
    // CTA canónico del resumen: navega al checkout (ola 2 activa la ruta)
    expect(screen.getByRole('button', { name: 'Continuar con el pago' })).toBeEnabled();
  });

  it('avisa stock bajo en el ítem al tope ("Última 1 unidad")', async () => {
    carritoApiMock.obtener.mockResolvedValue({ success: true, message: 'ok', data: CARRITO });
    montar();

    await waitFor(() => {
      expect(screen.getByText(/Última 1 unidad/)).toBeInTheDocument();
    });
  });

  it('aumenta la cantidad vía el stepper del ítem', async () => {
    carritoApiMock.obtener.mockResolvedValue({ success: true, message: 'ok', data: CARRITO });
    carritoApiMock.actualizarCantidad.mockResolvedValue({
      success: true,
      message: 'ok',
      data: CARRITO,
    });
    montar();

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Aumentar cantidad' })[1]).toBeEnabled();
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Aumentar cantidad' })[1]);

    await waitFor(() => {
      expect(carritoApiMock.actualizarCantidad).toHaveBeenCalledWith('p-2', 2);
    });
  });

  it('muestra el empty state con CTA a la tienda', async () => {
    carritoApiMock.obtener.mockResolvedValue({
      success: true,
      message: 'ok',
      data: { items: [], total_items: 0, subtotal: 0 },
    });
    montar();

    await waitFor(() => {
      expect(screen.getByText('Tu bolsa está vacía')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Explorar la tienda' })).toBeInTheDocument();
    expect(screen.queryByText('Resumen de compra')).toBeNull();
  });
});
