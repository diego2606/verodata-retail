import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';

vi.mock('../services/carrito.service', () => ({
  carritoService: {
    obtener: vi.fn(),
    agregar: vi.fn(),
    actualizarCantidad: vi.fn(),
    eliminar: vi.fn(),
    fusionar: vi.fn(),
  },
}));

import { carritoController } from './carrito.controller';
import { carritoService } from '../services/carrito.service';
import {
  ProductoNoEncontradoError,
  StockInsuficienteError,
} from '../services/carrito.errors';

type Mock = ReturnType<typeof vi.fn>;

const svc = carritoService as unknown as Record<string, Mock>;

const USUARIO = '11111111-1111-1111-1111-111111111111';
const PRODUCTO = '22222222-2222-2222-2222-222222222222';
const OK = { success: true, message: 'ok', data: { items: [], total_items: 0, subtotal: 0 } };

function mockRes(): { res: Response; status: Mock; json: Mock } {
  const status = vi.fn();
  const json = vi.fn();
  const res = { status, json } as unknown as Response;
  status.mockReturnValue(res);
  json.mockReturnValue(res);
  return { res, status, json };
}

function mockReq(overrides: { params?: Record<string, string>; body?: unknown } = {}): Request {
  return {
    params: overrides.params ?? {},
    body: overrides.body ?? {},
    user: { id_usuario: USUARIO, email: 'cli@verodata.com', rol: 'CLIENTE' },
  } as unknown as Request;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  for (const fn of Object.values(svc)) fn.mockResolvedValue(OK);
});

describe('carritoController.obtener', () => {
  it('responde 200 con el carrito del usuario', async () => {
    const { res, status, json } = mockRes();
    await carritoController.obtener(mockReq(), res);
    expect(svc.obtener).toHaveBeenCalledWith(USUARIO);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(OK);
  });

  it('mapea ProductoNoEncontradoError a 404', async () => {
    const { res, status, json } = mockRes();
    svc.obtener.mockRejectedValue(new ProductoNoEncontradoError(PRODUCTO));
    await carritoController.obtener(mockReq(), res);
    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, error: expect.objectContaining({ code: 'PRODUCTO_NO_ENCONTRADO' }) })
    );
  });
});

describe('carritoController.agregar', () => {
  it('responde 200 con el carrito actualizado', async () => {
    const { res, status, json } = mockRes();
    await carritoController.agregar(mockReq({ body: { producto_id: PRODUCTO, cantidad: 2 } }), res);
    expect(svc.agregar).toHaveBeenCalledWith(USUARIO, { producto_id: PRODUCTO, cantidad: 2 });
    expect(status).toHaveBeenCalledWith(200);
  });

  it('rechaza cantidad 0 con 400 y VALIDATION_ERROR', async () => {
    const { res, status, json } = mockRes();
    await carritoController.agregar(mockReq({ body: { producto_id: PRODUCTO, cantidad: 0 } }), res);
    expect(svc.agregar).not.toHaveBeenCalled();
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.objectContaining({ code: 'VALIDATION_ERROR' }) })
    );
  });

  it('mapea StockInsuficienteError a 409 con el stock disponible', async () => {
    const { res, status, json } = mockRes();
    svc.agregar.mockRejectedValue(new StockInsuficienteError(3));
    await carritoController.agregar(mockReq({ body: { producto_id: PRODUCTO, cantidad: 9 } }), res);
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          code: 'STOCK_INSUFICIENTE',
          details: { stock_disponible: 3 },
        }),
      })
    );
  });
});

describe('carritoController.actualizarCantidad', () => {
  it('responde 200 con cantidad válida', async () => {
    const { res, status, json } = mockRes();
    await carritoController.actualizarCantidad(
      mockReq({ params: { productoId: PRODUCTO }, body: { cantidad: 3 } }),
      res
    );
    expect(svc.actualizarCantidad).toHaveBeenCalledWith(USUARIO, PRODUCTO, { cantidad: 3 });
    expect(status).toHaveBeenCalledWith(200);
  });

  it('rechaza un productoId no-UUID con 400', async () => {
    const { res, status, json } = mockRes();
    await carritoController.actualizarCantidad(
      mockReq({ params: { productoId: 'no-es-uuid' }, body: { cantidad: 3 } }),
      res
    );
    expect(status).toHaveBeenCalledWith(400);
  });

  it('mapea StockInsuficienteError a 409', async () => {
    const { res, status } = mockRes();
    svc.actualizarCantidad.mockRejectedValue(new StockInsuficienteError(1));
    await carritoController.actualizarCantidad(
      mockReq({ params: { productoId: PRODUCTO }, body: { cantidad: 5 } }),
      res
    );
    expect(status).toHaveBeenCalledWith(409);
  });
});

describe('carritoController.eliminar', () => {
  it('responde 200 y delega en el servicio', async () => {
    const { res, status, json } = mockRes();
    await carritoController.eliminar(mockReq({ params: { productoId: PRODUCTO } }), res);
    expect(svc.eliminar).toHaveBeenCalledWith(USUARIO, PRODUCTO);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(OK);
  });
});

describe('carritoController.fusionar (HU021)', () => {
  it('responde 200 con el carrito fusionado', async () => {
    const { res, status, json } = mockRes();
    const body = { items: [{ producto_id: PRODUCTO, cantidad: 2 }] };
    await carritoController.fusionar(mockReq({ body }), res);
    expect(svc.fusionar).toHaveBeenCalledWith(USUARIO, body);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(OK);
  });

  it('rechaza un payload inválido con 400', async () => {
    const { res, status } = mockRes();
    await carritoController.fusionar(mockReq({ body: { items: 'no-es-array' } }), res);
    expect(status).toHaveBeenCalledWith(400);
  });

  it('responde 500 ante un error no controlado', async () => {
    const { res, status, json } = mockRes();
    svc.fusionar.mockRejectedValue(new Error('caída de red'));
    await carritoController.fusionar(
      mockReq({ body: { items: [{ producto_id: PRODUCTO, cantidad: 1 }] } }),
      res
    );
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.objectContaining({ code: 'INTERNAL_ERROR' }) })
    );
  });
});
