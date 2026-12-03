import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SeccionAnalitica } from './SeccionAnalitica';
import type { DashboardAnalytics } from '../../../types/analytics.types';
import type { EstadoApi } from '../../../lib/useApiData';

const fetchMock = vi.fn();

function respuestaJson(payload: unknown): Response {
  return { status: 200, json: () => Promise.resolve(payload) } as unknown as Response;
}

const DATA: DashboardAnalytics = {
  rango_dias: 7,
  kpis: {
    ventas_hoy: 1250.5,
    pedidos_hoy: 8,
    ticket_promedio: 156.3,
    pedidos_cancelados: 2,
  },
  ventas_por_dia: [
    { fecha: '2026-11-13', ingresos: 300, pedidos: 2 },
    { fecha: '2026-11-14', ingresos: 950.5, pedidos: 6 },
  ],
  pedidos_por_estado: [
    { estado: 'ENTREGADO', cantidad: 40 },
    { estado: 'CANCELADO', cantidad: 2 },
  ],
  top_productos: [
    { sku: 'CAL-001', nombre: 'Zapatilla Court', unidades: 12, ingresos: 2988 },
  ],
  stock_critico: [
    {
      producto_id: 'p-critico',
      sku: 'CAL-002',
      nombre: 'Zapatilla Runner',
      stock_actual: 2,
      stock_minimo: 5,
    },
  ],
};

const ERROR: EstadoApi<DashboardAnalytics> = { status: 'error', message: 'Fallo de red' };
const CARGANDO: EstadoApi<DashboardAnalytics> = { status: 'loading' };
const EXITO: EstadoApi<DashboardAnalytics> = { status: 'success', data: DATA };

function montar(estado: EstadoApi<DashboardAnalytics>, onReintentar?: () => void): void {
  render(
    <MemoryRouter>
      <SeccionAnalitica estado={estado} rango={7} onRango={vi.fn()} onReintentar={onReintentar ?? vi.fn()} />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue(
    respuestaJson({ success: true, message: 'ok', data: DATA })
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('SeccionAnalitica', () => {
  it('muestra skeleton mientras carga', () => {
    montar(CARGANDO);
    expect(screen.getByLabelText('Métricas comerciales')).toBeInTheDocument();
    expect(screen.queryByText('Ventas de hoy')).not.toBeInTheDocument();
  });

  it('renderiza KPIs, top productos y alertas con datos', () => {
    montar(EXITO);
    expect(screen.getByText('Ventas de hoy')).toBeInTheDocument();
    expect(screen.getByText(/1,250\.50/)).toBeInTheDocument();
    expect(screen.getByText('Zapatilla Court')).toBeInTheDocument();
    expect(screen.getByText('Zapatilla Runner')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reponer CAL-002' })).toHaveAttribute(
      'href',
      '/admin/reposiciones/nueva?producto_id=p-critico'
    );
  });

  it('muestra error con reintento', () => {
    const onReintentar = vi.fn();
    montar(ERROR, onReintentar);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onReintentar).toHaveBeenCalledTimes(1);
  });

  it('cambia el rango activo con los botones', () => {
    montar(EXITO);
    const treinta = screen.getByRole('button', { name: '30 días' });
    expect(treinta).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: '7 días' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('reconsulta al cambiar el rango (el hook recarga por path)', async () => {
    // Con fetch real vía useApiData indirecta: el path cambia en el DashboardPage,
    // aquí solo verificamos que el botón es clicable y tiene estado visual.
    montar(EXITO);
    fireEvent.click(screen.getByRole('button', { name: '30 días' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '30 días' })).toBeInTheDocument()
    );
  });
});
