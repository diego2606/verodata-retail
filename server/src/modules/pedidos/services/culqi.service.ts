/**
 * Integración con Culqi (pasarela, HU019 ajustada). La llave PRIVADA vive solo
 * en el backend (CULQI_PRIVATE_KEY); el frontend tokeniza con la llave pública
 * y nos envía únicamente el token efímero. NUNCA se almacenan datos de tarjeta.
 */

const CULQI_API_URL = 'https://api.culqi.com/v2';

export interface ResultadoCargo {
  aprobado: boolean;
  /** ID del cargo en la pasarela (se guarda en pedidos.referencia_pago). */
  idTransaccion: string | null;
  mensaje: string;
}

interface CargoResponse {
  object?: string;
  id?: string;
  outcome?: { type?: string; user_message?: string; merchant_message?: string };
}

/**
 * Interpreta la respuesta del endpoint /v2/charges (función pura).
 * Culqi marca la venta aprobada con outcome.type === 'venta_exitosa'.
 */
export function interpretarCargo(payload: unknown): ResultadoCargo {
  const cargo = payload as CargoResponse;
  const tipo = cargo?.outcome?.type ?? '';
  const mensaje = cargo?.outcome?.user_message ?? cargo?.outcome?.merchant_message ?? 'Pago rechazado por la pasarela';

  if (cargo?.object === 'charge' && tipo === 'venta_exitosa' && cargo.id) {
    return { aprobado: true, idTransaccion: cargo.id, mensaje: 'Pago aprobado' };
  }
  return { aprobado: false, idTransaccion: null, mensaje };
}

export class PasarelaRechazadaError extends Error {
  constructor(readonly mensajePasarela: string) {
    super('El pago fue rechazado por la pasarela.');
    this.name = 'PasarelaRechazadaError';
  }
}

export class PasarelaNoConfiguradaError extends Error {
  constructor() {
    super('La pasarela de pagos no está configurada (falta CULQI_PRIVATE_KEY).');
    this.name = 'PasarelaNoConfiguradaError';
  }
}

interface CrearCargoInput {
  token: string;
  montoSoles: number;
  email: string;
  descripcion: string;
}

/** Detalle mínimo del cargo que usa el webhook para verificar y conciliar. */
export interface CargoDetalle {
  id: string;
  /** Descripción enviada al crear el cargo; contiene el código de la orden. */
  description: string | null;
  /** Monto en centavos (entero), como lo devuelve la API. */
  amount: number | null;
  currency_code: string | null;
}

/**
 * HU019 CA05: re-consulta el cargo con la llave PRIVADA. El webhook de la
 * pasarela no firma sus eventos, así que el body se usa solo como puntero:
 * la fuente de verdad es esta consulta server-side.
 */
export async function obtenerCargo(cargoId: string): Promise<CargoDetalle> {
  const llavePrivada = process.env.CULQI_PRIVATE_KEY;
  if (!llavePrivada) throw new PasarelaNoConfiguradaError();

  const response = await fetch(`${CULQI_API_URL}/charges/${encodeURIComponent(cargoId)}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${llavePrivada}` },
  });

  const payload = (await response.json()) as CargoDetalle & { object?: string };
  if (payload?.object !== 'charge' || !payload.id) {
    throw new PasarelaRechazadaError('La pasarela no reporta un cargo válido');
  }
  return {
    id: payload.id,
    description: payload.description ?? null,
    amount: typeof payload.amount === 'number' ? payload.amount : null,
    currency_code: payload.currency_code ?? null,
  };
}

/** Crea el cargo en Culqi. El monto viaja en centavos (entero), como exige la API. */
export async function crearCargo(input: CrearCargoInput): Promise<ResultadoCargo> {
  const llavePrivada = process.env.CULQI_PRIVATE_KEY;
  if (!llavePrivada) throw new PasarelaNoConfiguradaError();

  const response = await fetch(`${CULQI_API_URL}/charges`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${llavePrivada}`,
    },
    body: JSON.stringify({
      amount: Math.round(input.montoSoles * 100),
      currency_code: 'PEN',
      email: input.email,
      source_id: input.token,
      description: input.descripcion,
    }),
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    throw new PasarelaRechazadaError('La pasarela no respondió correctamente');
  }

  const resultado = interpretarCargo(payload);
  if (!resultado.aprobado) throw new PasarelaRechazadaError(resultado.mensaje);
  return resultado;
}

export const culqiService = { crearCargo, interpretarCargo, obtenerCargo };
