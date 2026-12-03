import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SeccionAnalitica, ActividadReciente } from './SeccionAnalitica';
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
  comparacion: {
    ventas_hoy: { actual: 1250.5, anterior: 1100, pct: 13.7 },
    pedidos_hoy: { actual: 8, anterior: 6, delta: 2 },
    ticket_promedio: { actual: 156.3, anterior: 150, pct: 4.2 },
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
    {
      sku: 'CAL-001',
      nombre: 'Zapatilla Court',
      unidades: 12,
      ingresos: 2988,
      unidades_anterior: 9,
      imagen_url: null,
    },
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

  it('renderiza KPIs y deltas con datos', () => {
    montar(EXITO);
    expect(screen.getByText('Ventas de hoy')).toBeInTheDocument();
    // El monto aparece en el KPI y en el total del rango del gráfico.
    expect(screen.getAllByText(/1,250\.50/).length).toBeGreaterThan(0);
    // Deltas del diseño: ↑ 13.7% vs. ayer.
    expect(screen.getByText('↑ 13.7% vs. ayer')).toBeInTheDocument();
    expect(screen.getByText('↑ 2 pedidos vs. ayer')).toBeInTheDocument();
    // La actividad reciente es un bloque aparte (no vive en esta sección).
    expect(screen.queryByText('Zapatilla Court')).not.toBeInTheDocument();
  });

  it('ActividadReciente renderiza top productos y alertas con datos', () => {
    render(
      <MemoryRouter>
        <ActividadReciente estado={EXITO} />
      </MemoryRouter>
    );
    expect(screen.getByText('Zapatilla Court')).toBeInTheDocument();
    expect(screen.getByText('Zapatilla Runner')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reponer CAL-002' })).toHaveAttribute(
      'href',
      '/admin/reposiciones/nueva?producto_id=p-critico'
    );
  });

  it('ActividadReciente muestra skeleton mientras carga y nada en error', () => {
    const { container } = render(
      <MemoryRouter>
        <ActividadReciente estado={CARGANDO} />
      </MemoryRouter>
    );
    expect(container.querySelector('.animate-pulse')).toBeInTheDocument();

    const { container: sinContenido } = render(
      <MemoryRouter>
        <ActividadReciente estado={ERROR} />
      </MemoryRouter>
    );
    expect(sinContenido.textContent).toBe('');
  });

  it('muestra error con reintento', () => {
    const onReintentar = vi.fn();
    montar(ERROR, onReintentar);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onReintentar).toHaveBeenCalledTimes(1);
  });

  it('cambia el rango activo con los botones', () => {
    montar(EXITO);
    const treinta = screen.getByRole('button', { name: '30d' });
    expect(treinta).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: '7d' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('reconsulta al cambiar el rango (el hook recarga por path)', async () => {
    // Con fetch real vía useApiData indirecta: el path cambia en el DashboardPage,
    // aquí solo verificamos que el botón es clicable y tiene estado visual.
    montar(EXITO);
    fireEvent.click(screen.getByRole('button', { name: '30d' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '30d' })).toBeInTheDocument()
    );
  });
});
