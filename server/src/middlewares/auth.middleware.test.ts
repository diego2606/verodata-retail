import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response, NextFunction } from 'express';

vi.mock('jsonwebtoken', () => ({
  default: { verify: vi.fn() },
}));

import jwt from 'jsonwebtoken';
import { authenticateOpcional } from './auth.middleware';

const verifyMock = vi.mocked(jwt.verify);

function mockReq(header?: string): Request {
  return { headers: header ? { authorization: header } : {} } as unknown as Request;
}

function mockRes(): { res: Response; status: Mock } {
  const status = vi.fn();
  return { res: { status } as unknown as Response, status };
}
type Mock = ReturnType<typeof vi.fn>;

const next = vi.fn() as unknown as NextFunction & Mock;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('authenticateOpcional (checkout dual, HU014)', () => {
  it('continúa como invitado sin cabecera Authorization', () => {
    authenticateOpcional(mockReq(), mockRes().res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('continúa como invitado con token inválido (no rechaza la orden)', () => {
    verifyMock.mockImplementation(() => {
      throw new Error('token expirado');
    });
    const req = mockReq('Bearer token-malo');
    authenticateOpcional(req, mockRes().res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toBeUndefined();
  });

  it('establece req.user con un token válido', () => {
    const payload = { id_usuario: 'u-1', email: 'a@b.com', rol: 'CLIENTE' };
    verifyMock.mockReturnValue(payload as never);
    const req = mockReq('Bearer token-bueno');
    authenticateOpcional(req, mockRes().res, next);
    expect(req.user).toEqual(payload);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
