import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { KardexTab } from './KardexTab';
import type { KardexPaginado } from '../../types/product.types';

const fetchMock = vi.fn();

function respuestaJson(payload: unknown): Response {
  return { status: 200, json: () => Promise.resolve(payload) } as unknown as Response;
}

const DATA: KardexPaginado = {
  filas: [
    {
      id: 'm1',
      producto_id: 'p1',
      sku: 'CAL-001',
      nombre: 'Zapatilla Court',
      tipo: 'SALIDA_VENTA',
      cantidad: 2,
      stock_resultante: 8,
      referencia_tipo: 'PEDIDO',
      referencia_id: '11111111-1111-1111-1111-111111111111',
      motivo: null,
      usuario_email: null,
      creado_en: '2026-11-19T15:30:00Z',
    },
    {
      id: 'm2',
      producto_id: 'p1',
      sku: 'CAL-001',
      nombre: 'Zapatilla Court',
      tipo: 'AJUSTE',
      cantidad: -3,
      stock_resultante: 8,
      referencia_tipo: 'AJUSTE_MANUAL',
      referencia_id: null,
      motivo: 'Merma por rotura',
      usuario_email: 'ana@verodata.com',
      creado_en: '2026-11-19T14:00:00Z',
    },
  ],
  total: 2,
  pagina: 1,
  limite: 25,
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue(
    respuestaJson({ success: true, message: 'ok', data: DATA })
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('KardexTab (HU023 CA05)', () => {
  it('muestra skeleton mientras carga', () => {
    render(<KardexTab />);
    expect(screen.getByLabelText('Kardex de inventario')).toBeInTheDocument();
    expect(screen.queryByText('Zapatilla Court')).not.toBeInTheDocument();
  });

  it('lista movimientos con tipo, cantidad firmada y actor', async () => {
    render(<KardexTab />);

    expect(await screen.findAllByText('Zapatilla Court')).toHaveLength(2);
    expect(screen.getByText('Venta')).toBeInTheDocument();
    expect(screen.getByText('Ajuste')).toBeInTheDocument();
    // La venta sale al stock; el ajuste lleva su signo manual.
    expect(screen.getByText('−2')).toBeInTheDocument();
    expect(screen.getByText('−3')).toBeInTheDocument();
    expect(screen.getByText('ana@verodata.com')).toBeInTheDocument();
    // Las ventas sin actor se atribuyen al sistema.
    expect(screen.getByText('Sistema')).toBeInTheDocument();
    expect(screen.getByText(/2 movimientos en el kardex/)).toBeInTheDocument();
  });

  it('muestra el estado vacío cuando no hay movimientos', async () => {
    fetchMock.mockResolvedValue(
      respuestaJson({ success: true, message: 'ok', data: { ...DATA, filas: [], total: 0 } })
    );
    render(<KardexTab />);

    expect(
      await screen.findByText('Aún no hay movimientos registrados')
    ).toBeInTheDocument();
  });

  it('muestra el motivo del operador cuando existe (HU023)', async () => {
    render(<KardexTab />);
    await screen.findAllByText('Zapatilla Court');
    expect(screen.getByText('Merma por rotura')).toBeInTheDocument();
  });

  it('muestra error con reintento cuando la API falla', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<KardexTab />);

    expect(
      await screen.findByText('No pudimos cargar el kardex', undefined, { timeout: 4000 })
    ).toBeInTheDocument();

    const antes = fetchMock.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(antes));
  });
});
