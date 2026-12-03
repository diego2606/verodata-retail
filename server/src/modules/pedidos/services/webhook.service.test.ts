import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { webhookService, extraerCodigoPedido } from './webhook.service';
import { culqiService } from './culqi.service';
import { pedidoRepository } from '../repositories/pedido.repository';
import { correoService } from './correo.service';

vi.mock('../repositories/pedido.repository', () => ({
  pedidoRepository: {
    marcarPagado: vi.fn(),
    registrarEstado: vi.fn(),
    limpiarCarritoDeUsuario: vi.fn(),
    obtenerPorCodigo: vi.fn(),
  },
}));

vi.mock('./correo.service', () => ({
  correoService: { notificarCambioEstado: vi.fn().mockResolvedValue(undefined) },
}));

vi.mock('../../../config/db', () => ({
  default: {
    connect: vi.fn().mockResolvedValue({
      query: vi.fn(),
      release: vi.fn(),
    }),
  },
}));

const culqiMock = culqiService as unknown as Record<string, Mock>;
const repoMock = pedidoRepository as unknown as Record<string, Mock>;
const correoMock = correoService as unknown as Record<string, Mock>;

const CODIGO = 'ORD-2026-AB12C';

const PEDIDO_PENDIENTE = {
  id: '11111111-1111-1111-1111-111111111111',
  codigo: CODIGO,
  estado: 'PENDIENTE',
  total: 119.9,
  email_comprador: 'cliente@email.com',
  usuario_id: '22222222-2222-2222-2222-222222222222',
};

function cargoAprobado(sobre: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    object: 'charge',
    id: 'chr_test_abc123',
    description: `VeroData Retail ${CODIGO} · Tarjeta · 2 productos`,
    amount: 11990,
    currency_code: 'PEN',
    outcome: { type: 'venta_exitosa', user_message: 'Pago exitoso' },
    ...sobre,
  };
}

const EVENTO = { data: { id: 'chr_test_abc123' } };

beforeEach(() => {
  vi.clearAllMocks();
  culqiMock.obtenerCargo = vi.spyOn(culqiService, 'obtenerCargo');
});

describe('extraerCodigoPedido (función pura, HU019 CA05)', () => {
  it('extrae el código de la descripción del cargo', () => {
    expect(extraerCodigoPedido(`VeroData Retail ${CODIGO} · Tarjeta · 3 productos`)).toBe(CODIGO);
  });

  it('devuelve null si la descripción no contiene código o es vacía', () => {
    expect(extraerCodigoPedido('VeroData Retail sin código')).toBeNull();
    expect(extraerCodigoPedido(null)).toBeNull();
  });
});

describe('webhookService.procesar (HU019 CA05)', () => {
  it('concilia la orden a PAGADO con traza de estados, carrito limpio y correo', async () => {
    culqiMock.obtenerCargo.mockResolvedValue(cargoAprobado());
    repoMock.obtenerPorCodigo.mockResolvedValue(PEDIDO_PENDIENTE);

    const resultado = await webhookService.procesar(EVENTO);

    expect(resultado).toEqual({
      recibido: true,
      procesado: true,
      detalle: `Orden ${CODIGO} confirmada como PAGADO por webhook`,
    });
    expect(repoMock.marcarPagado).toHaveBeenCalledWith(
      expect.anything(),
      PEDIDO_PENDIENTE.id,
      'chr_test_abc123'
    );
    expect(repoMock.registrarEstado).toHaveBeenCalledTimes(2);
    expect(repoMock.limpiarCarritoDeUsuario).toHaveBeenCalledWith(expect.anything(), PEDIDO_PENDIENTE.usuario_id);
    expect(correoMock.notificarCambioEstado).toHaveBeenCalledWith({
      email: PEDIDO_PENDIENTE.email_comprador,
      codigo: CODIGO,
      estado: 'PAGADO',
    });
  });

  it('no procesa cuando el cargo no está aprobado en la pasarela', async () => {
    culqiMock.obtenerCargo.mockResolvedValue(
      cargoAprobado({ outcome: { type: 'venta_rechazada', user_message: 'Tarjeta rechazada' } })
    );

    const resultado = await webhookService.procesar(EVENTO);

    expect(resultado.procesado).toBe(false);
    expect(repoMock.marcarPagado).not.toHaveBeenCalled();
  });

  it('no procesa si la verificación server-side del cargo falla (body no es fuente de verdad)', async () => {
    culqiMock.obtenerCargo.mockRejectedValue(new Error('pasarela caída'));

    const resultado = await webhookService.procesar(EVENTO);

    expect(resultado).toEqual({
      recibido: true,
      procesado: false,
      detalle: 'Cargo no verificable en la pasarela',
    });
    expect(repoMock.obtenerPorCodigo).not.toHaveBeenCalled();
  });

  it('no procesa cargos sin código de orden en la descripción', async () => {
    culqiMock.obtenerCargo.mockResolvedValue(cargoAprobado({ description: 'VeroData Retail sin código' }));

    const resultado = await webhookService.procesar(EVENTO);

    expect(resultado.procesado).toBe(false);
    expect(repoMock.obtenerPorCodigo).not.toHaveBeenCalled();
  });

  it('no procesa si la orden del webhook no existe', async () => {
    culqiMock.obtenerCargo.mockResolvedValue(cargoAprobado());
    repoMock.obtenerPorCodigo.mockResolvedValue(null);

    const resultado = await webhookService.procesar(EVENTO);

    expect(resultado.procesado).toBe(false);
    expect(repoMock.marcarPagado).not.toHaveBeenCalled();
  });

  it('es idempotente: reconoce el evento sin re-procesar una orden ya pagada', async () => {
    culqiMock.obtenerCargo.mockResolvedValue(cargoAprobado());
    repoMock.obtenerPorCodigo.mockResolvedValue({ ...PEDIDO_PENDIENTE, estado: 'PAGADO' });

    const resultado = await webhookService.procesar(EVENTO);

    expect(resultado.procesado).toBe(false);
    expect(resultado.detalle).toContain('ya está en estado PAGADO');
    expect(repoMock.marcarPagado).not.toHaveBeenCalled();
    expect(correoMock.notificarCambioEstado).not.toHaveBeenCalled();
  });

  it('rechaza el cargo cuando el monto no coincide con el total de la orden', async () => {
    culqiMock.obtenerCargo.mockResolvedValue(cargoAprobado({ amount: 100 }));
    repoMock.obtenerPorCodigo.mockResolvedValue(PEDIDO_PENDIENTE);

    const resultado = await webhookService.procesar(EVENTO);

    expect(resultado.procesado).toBe(false);
    expect(resultado.detalle).toContain('no coinciden');
    expect(repoMock.marcarPagado).not.toHaveBeenCalled();
  });

  it('rechaza el cargo en una moneda distinta a PEN', async () => {
    culqiMock.obtenerCargo.mockResolvedValue(cargoAprobado({ currency_code: 'USD' }));
    repoMock.obtenerPorCodigo.mockResolvedValue(PEDIDO_PENDIENTE);

    const resultado = await webhookService.procesar(EVENTO);

    expect(resultado.procesado).toBe(false);
    expect(repoMock.marcarPagado).not.toHaveBeenCalled();
  });
});
