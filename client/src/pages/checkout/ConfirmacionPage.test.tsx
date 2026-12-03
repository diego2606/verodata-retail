import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, beforeEach } from 'vitest';
import { ConfirmacionPage } from './ConfirmacionPage';
import { LLAVE_PEDIDO } from '../../lib/pedidos';

const PEDIDO = {
  pedido_id: 'p-1',
  codigo: 'ORD-2026-AB12C',
  estado: 'PAGADO' as const,
  total: 119.8,
  metodo_pago: 'TARJETA' as const,
};

beforeEach(() => {
  sessionStorage.clear();
});

describe('ConfirmacionPage (paso 4 — HU022 CA01)', () => {
  it('muestra el código de orden, el total y la timeline con Pagado activo', () => {
    sessionStorage.setItem(LLAVE_PEDIDO, JSON.stringify(PEDIDO));
    render(
      <MemoryRouter>
        <ConfirmacionPage />
      </MemoryRouter>
    );

    expect(screen.getByText('¡Pedido confirmado!')).toBeInTheDocument();
    expect(screen.getByText('ORD-2026-AB12C')).toBeInTheDocument();
    expect(screen.getByText(/Tarjeta · S\/ 119.80/)).toBeInTheDocument();
    expect(screen.getByText('Pago aprobado por la pasarela')).toBeInTheDocument();

    // Timeline: Pagado activo; Preparado/En camino/Entregado pendientes
    expect(screen.getByText('Pagado')).toBeInTheDocument();
    expect(screen.getByText('Preparado')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Seguir comprando' })).toBeInTheDocument();
  });

  it('sin pedido confirmado muestra el estado de no encontrado', () => {
    render(
      <MemoryRouter>
        <ConfirmacionPage />
      </MemoryRouter>
    );
    expect(screen.getByText('No encontramos tu pedido')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ir al inicio' })).toBeInTheDocument();
  });
});
