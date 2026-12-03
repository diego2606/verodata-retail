import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProductDetailPage } from './ProductDetailPage';
import type { CatalogoPaginado, DetalleProducto, ProductoPublico } from '../../types/storefront.types';

const agregarSpy = vi.fn();

vi.mock('../../context/CartContext', () => ({
  useCarrito: () => ({ agregar: agregarSpy, totalItems: 0, abrirDrawer: vi.fn() }),
}));

function producto(over: Partial<ProductoPublico> = {}): ProductoPublico {
  return {
    id: 'p1',
    categoria_id: 1,
    categoria_nombre: 'Calzado',
    categoria_slug: 'calzado',
    sku: 'CAL-001',
    nombre: 'Zapatilla Court',
    descripcion: null,
    precio_regular: 240,
    precio_oferta: null,
    descuento_pct: 0,
    imagen_url: 'https://cdn.verodata.test/p1.png',
    modelo_id: '11111111-1111-1111-1111-111111111111',
      modelo_nombre: 'Court',
    atributos: { COLOR: 'Rojo' },
    disponible: true,
    stock_total: 2,
    variantes: 1,
    ...over,
  };
}

const DETALLE: DetalleProducto = {
  producto: producto(),
  variantes: [
    producto({ id: 'p2', sku: 'CAL-002', atributos: { COLOR: 'Azul' }, stock_total: 5 }),
  ],
};

const RELACIONADOS: CatalogoPaginado = {
  items: [
    producto({ id: 'r1', sku: 'CAL-010', nombre: 'Zapatilla Runner', modelo_id: '11111111-1111-1111-1111-111111111111', modelo_nombre: 'Runner' }),
    producto({ id: 'r2', sku: 'CAL-011', nombre: 'Zapatilla Trail', modelo_id: '22222222-2222-2222-2222-222222222222', modelo_nombre: 'Trail' }),
  ],
  pagina: 1,
  total_paginas: 1,
  total: 2,
};

const fetchMock = vi.fn();

function respuesta(payload: unknown): Response {
  return { status: 200, json: () => Promise.resolve(payload) } as unknown as Response;
}

function montar(): void {
  render(
    <MemoryRouter initialEntries={['/producto/p1']}>
      <Routes>
        <Route path="/producto/:id" element={<ProductDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  agregarSpy.mockClear();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockImplementation((url: string) => {
    const destino = String(url);
    if (destino.includes('/storefront/products?')) {
      return Promise.resolve(respuesta({ success: true, message: 'ok', data: RELACIONADOS }));
    }
    return Promise.resolve(respuesta({ success: true, message: 'ok', data: DETALLE }));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ProductDetailPage', () => {
  it('muestra el breadcrumb Inicio / categoría / producto', async () => {
    montar();
    expect(await screen.findByRole('heading', { name: 'Zapatilla Court' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Ruta de navegación' });
    expect(nav).toHaveTextContent('Inicio');
    expect(nav).toHaveTextContent('Calzado');
    expect(screen.getByRole('link', { name: 'Calzado' })).toHaveAttribute(
      'href',
      '/catalogo?categoria_id=1'
    );
  });

  it('ofrece financiamiento en 12 cuotas calculadas', async () => {
    montar();
    await screen.findByRole('heading', { name: 'Zapatilla Court' });
    expect(screen.getByText(/12 cuotas/)).toBeInTheDocument();
    expect(screen.getByText(/S\/\s*20\.00/)).toBeInTheDocument();
  });

  it('limita el stepper de cantidad al stock disponible', async () => {
    montar();
    await screen.findByRole('heading', { name: 'Zapatilla Court' });

    const aumentar = screen.getByRole('button', { name: 'Aumentar cantidad' });
    expect(aumentar).not.toBeDisabled();
    fireEvent.click(aumentar);
    expect(screen.getByText('2 en stock')).toBeInTheDocument();
    expect(aumentar).toBeDisabled();

    const disminuir = screen.getByRole('button', { name: 'Disminuir cantidad' });
    fireEvent.click(disminuir);
    expect(aumentar).not.toBeDisabled();
  });

  it('agrega al carrito la cantidad seleccionada', async () => {
    montar();
    await screen.findByRole('heading', { name: 'Zapatilla Court' });

    fireEvent.click(screen.getByRole('button', { name: 'Aumentar cantidad' }));
    fireEvent.click(screen.getByRole('button', { name: /Agregar 2 a la bolsa/ }));

    await waitFor(() => expect(agregarSpy).toHaveBeenCalledTimes(1));
    const [, cantidad] = agregarSpy.mock.calls[0];
    expect(cantidad).toBe(2);
  });

  it('muestra productos relacionados excluyendo el modelo actual', async () => {
    montar();
    expect(await screen.findByText('También te puede interesar')).toBeInTheDocument();
    expect(screen.getByText('Zapatilla Runner')).toBeInTheDocument();
    expect(screen.getByText('Zapatilla Trail')).toBeInTheDocument();
    // El modelo actual (ficha + variantes) no se repite en la sección de relacionados.
    expect(screen.queryByRole('link', { name: /Zapatilla Court/ })).not.toBeInTheDocument();
  });

  it('anuncia los swatches de color con su nombre y estado', async () => {
    montar();
    await screen.findByRole('heading', { name: 'Zapatilla Court' });

    const rojo = screen.getByRole('button', { name: 'Color: Rojo' });
    expect(rojo).toHaveAttribute('aria-pressed', 'true');
    const azul = screen.getByRole('button', { name: 'Color: Azul' });
    expect(azul).toHaveAttribute('aria-pressed', 'false');
  });
});
