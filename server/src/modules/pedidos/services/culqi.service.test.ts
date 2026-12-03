import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  interpretarCargo,
  crearCargo,
  obtenerCargo,
  PasarelaRechazadaError,
  PasarelaNoConfiguradaError,
} from './culqi.service';

const CARGO_EXITOSO = {
  object: 'charge',
  id: 'chr_test_abc123',
  outcome: { type: 'venta_exitosa', user_message: 'Pago exitoso' },
};

const CARGO_RECHAZADO = {
  object: 'charge',
  id: 'chr_test_xyz',
  outcome: { type: 'venta_rechazada', user_message: 'Tarjeta rechazada por el banco emisor' },
};

describe('interpretarCargo (función pura, HU019)', () => {
  it('aprueba con outcome venta_exitosa y conserva el ID de transacción', () => {
    const resultado = interpretarCargo(CARGO_EXITOSO);
    expect(resultado.aprobado).toBe(true);
    expect(resultado.idTransaccion).toBe('chr_test_abc123');
  });

  it('rechaza cuando outcome no es venta_exitosa y expone el mensaje de la pasarela', () => {
    const resultado = interpretarCargo(CARGO_RECHAZADO);
    expect(resultado.aprobado).toBe(false);
    expect(resultado.mensaje).toBe('Tarjeta rechazada por el banco emisor');
  });

  it('rechaza payloads malformados sin romperse', () => {
    expect(interpretarCargo(null).aprobado).toBe(false);
    expect(interpretarCargo({}).aprobado).toBe(false);
    expect(interpretarCargo({ object: 'error' }).aprobado).toBe(false);
  });
});

describe('crearCargo (HU019 CA02: cobro con llave privada en el backend)', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('lanza PasarelaNoConfiguradaError sin CULQI_PRIVATE_KEY', async () => {
    vi.stubEnv('CULQI_PRIVATE_KEY', '');
    await expect(
      crearCargo({ token: 'tkn_test_1', montoSoles: 119.8, email: 'a@b.com', descripcion: 'x' })
    ).rejects.toThrow(PasarelaNoConfiguradaError);
  });

  it('aprueba el cargo y envía el monto en centavos con la llave privada', async () => {
    vi.stubEnv('CULQI_PRIVATE_KEY', 'sk_test_secreto');
    const fetchMock = vi.fn().mockResolvedValue({
      json: () => Promise.resolve(CARGO_EXITOSO),
    });
    vi.stubGlobal('fetch', fetchMock);

    const resultado = await crearCargo({
      token: 'tkn_test_1',
      montoSoles: 119.8,
      email: 'ana.garcia@email.com',
      descripcion: 'VeroData Retail Tarjeta',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.culqi.com/v2/charges',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer sk_test_secreto' }),
      })
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.amount).toBe(11980);
    expect(body.currency_code).toBe('PEN');
    expect(body.source_id).toBe('tkn_test_1');
    expect(resultado.aprobado).toBe(true);
  });

  it('lanza PasarelaRechazadaError cuando la pasarela rechaza', async () => {
    vi.stubEnv('CULQI_PRIVATE_KEY', 'sk_test_secreto');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: () => Promise.resolve(CARGO_RECHAZADO) }));

    await expect(
      crearCargo({ token: 'tkn_test_1', montoSoles: 119.8, email: 'a@b.com', descripcion: 'x' })
    ).rejects.toThrow(PasarelaRechazadaError);
  });
});

describe('obtenerCargo (HU019 CA05: verificación server-side del webhook)', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('lanza PasarelaNoConfiguradaError sin CULQI_PRIVATE_KEY', async () => {
    vi.stubEnv('CULQI_PRIVATE_KEY', '');
    await expect(obtenerCargo('chr_test_abc123')).rejects.toThrow(PasarelaNoConfiguradaError);
  });

  it('consulta el cargo por su ID con la llave privada y normaliza el detalle', async () => {
    vi.stubEnv('CULQI_PRIVATE_KEY', 'sk_test_secreto');
    const fetchMock = vi.fn().mockResolvedValue({
      json: () => Promise.resolve(CARGO_EXITOSO),
    });
    vi.stubGlobal('fetch', fetchMock);

    const detalle = await obtenerCargo('chr_test_abc123');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.culqi.com/v2/charges/chr_test_abc123',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer sk_test_secreto' }),
      })
    );
    expect(detalle).toEqual({
      id: 'chr_test_abc123',
      description: null,
      amount: null,
      currency_code: null,
    });
  });

  it('lanza PasarelaRechazadaError cuando la pasarela no devuelve un cargo', async () => {
    vi.stubEnv('CULQI_PRIVATE_KEY', 'sk_test_secreto');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: () => Promise.resolve({ object: 'error' }) }));

    await expect(obtenerCargo('chr_test_invalido')).rejects.toThrow(PasarelaRechazadaError);
  });
});
