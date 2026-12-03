import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';

vi.mock('../services/pedido.service', () => ({
  pedidoService: { crear: vi.fn() },
}));

import { pedidoController } from './pedido.controller';
import { pedidoService } from '../services/pedido.service';
import {
  CarritoVacioError,
  StockInsuficienteError,
  ProductoInvalidoError,
} from '../services/pedido.errors';
import { PasarelaRechazadaError } from '../services/culqi.service';

type Mock = ReturnType<typeof vi.fn>;

const svc = pedidoService as unknown as Record<string, Mock>;

const OK = {
  success: true,
  message: 'Pedido confirmado',
  data: { pedido_id: 'p-1', codigo: 'ORD-2026-ABC12', estado: 'PAGADO', total: 119.8 },
};

function mockRes(): { res: Response; status: Mock; json: Mock } {
  const status = vi.fn();
  const json = vi.fn();
  const res = { status, json } as unknown as Response;
  status.mockReturnValue(res);
  json.mockReturnValue(res);
  return { res, status, json };
}

const BODY_VALIDO = {
  tipo_documento: 'DNI',
  numero_documento: '12345678',
  nombres: 'Ana',
  apellidos: 'García Quispe',
  email: 'ana.garcia@email.com',
  telefono: '987654321',
  direccion: {
    departamento: 'Lima',
    provincia: 'Lima',
    distrito: 'Miraflores',
    direccion_linea: 'Av. José Larco 123, dep. 402',
  },
  tipo_comprobante: 'BOLETA',
  metodo_pago: 'TARJETA',
  token_pago: 'tkn_test_12345678',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  svc.crear.mockResolvedValue(OK.data);
});

describe('pedidoController.crear (HU014/HU018/HU019)', () => {
  it('responde 201 con el pedido confirmado (usuario autenticado)', async () => {
    const { res, status, json } = mockRes();
    const req = {
      body: BODY_VALIDO,
      user: { id_usuario: 'u-1', email: 'a@b.com', rol: 'CLIENTE' },
    } as unknown as Request;
    await pedidoController.crear(req, res);
    expect(svc.crear).toHaveBeenCalledWith('u-1', BODY_VALIDO);
    expect(status).toHaveBeenCalledWith(201);
    expect(json).toHaveBeenCalledWith(OK);
  });

  it('continúa como invitado (usuarioId null) si no hay sesión', async () => {
    const { res, status } = mockRes();
    const req = { body: BODY_VALIDO } as Request;
    await pedidoController.crear(req, res);
    expect(svc.crear).toHaveBeenCalledWith(null, BODY_VALIDO);
    expect(status).toHaveBeenCalledWith(201);
  });

  it('rechaza el payload inválido con 400 VALIDATION_ERROR', async () => {
    const { res, status, json } = mockRes();
    const req = {
      body: { ...BODY_VALIDO, telefono: '123' },
      user: { id_usuario: 'u-1', email: 'a@b.com', rol: 'CLIENTE' },
    } as unknown as Request;
    await pedidoController.crear(req, res);
    expect(svc.crear).not.toHaveBeenCalled();
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.objectContaining({ code: 'VALIDATION_ERROR' }) })
    );
  });

  it('exige RUC y razón social para FACTURA (400)', async () => {
    const { res, status } = mockRes();
    const req = {
      body: { ...BODY_VALIDO, tipo_comprobante: 'FACTURA' },
    } as unknown as Request;
    await pedidoController.crear(req, res);
    expect(status).toHaveBeenCalledWith(400);
  });

  it('mapea CarritoVacioError a 409 CARRITO_VACIO', async () => {
    const { res, status, json } = mockRes();
    svc.crear.mockRejectedValue(new CarritoVacioError());
    await pedidoController.crear({ body: BODY_VALIDO } as Request, res);
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.objectContaining({ code: 'CARRITO_VACIO' }) })
    );
  });

  it('mapea StockInsuficienteError a 409 con el producto afectado', async () => {
    const { res, status, json } = mockRes();
    svc.crear.mockRejectedValue(new StockInsuficienteError('p-1', 2));
    await pedidoController.crear({ body: BODY_VALIDO } as Request, res);
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          code: 'STOCK_INSUFICIENTE',
          details: { producto_id: 'p-1', stock_disponible: 2 },
        }),
      })
    );
  });

  it('mapea ProductoInvalidoError a 409 PRODUCTO_NO_DISPONIBLE', async () => {
    const { res, status } = mockRes();
    svc.crear.mockRejectedValue(new ProductoInvalidoError('p-9'));
    await pedidoController.crear({ body: BODY_VALIDO } as Request, res);
    expect(status).toHaveBeenCalledWith(409);
  });

  it('mapea PasarelaRechazadaError a 402 PAYMENT_DECLINED con el mensaje de la pasarela', async () => {
    const { res, status, json } = mockRes();
    svc.crear.mockRejectedValue(new PasarelaRechazadaError('Tarjeta rechazada por el banco emisor'));
    await pedidoController.crear({ body: BODY_VALIDO } as Request, res);
    expect(status).toHaveBeenCalledWith(402);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ code: 'PAYMENT_DECLINED', message: 'Tarjeta rechazada por el banco emisor' }),
      })
    );
  });

  it('responde 500 ante un error no controlado', async () => {
    const { res, status } = mockRes();
    svc.crear.mockRejectedValue(new Error('caída de red'));
    await pedidoController.crear({ body: BODY_VALIDO } as Request, res);
    expect(status).toHaveBeenCalledWith(500);
  });
});
