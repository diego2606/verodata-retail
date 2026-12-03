/**
 * HU019 CA05 — Webhook de la pasarela como respaldo de confirmación.
 *
 * Culqi no firma sus eventos de webhook, por lo que el body NUNCA es la fuente
 * de verdad: se usa únicamente como puntero (`data.id`) y el cargo se
 * re-consulta en la API de Culqi con la llave privada (obtenerCargo).
 *
 * Caso de uso: la respuesta síncrona del cobro se perdió (timeout, crash del
 * servidor antes del COMMIT) y la orden quedó PENDIENTE aunque la pasarela sí
 * cobró. El evento del webhook permite reconciliar la orden a PAGADO de forma
 * idempotente.
 */

import type { PoolClient } from 'pg';
import pool from '../../../config/db';
import { culqiService, interpretarCargo } from './culqi.service';
import { pedidoRepository } from '../repositories/pedido.repository';
import { correoService } from './correo.service';
import type { WebhookPasarelaInput } from '../schemas/pedido.schemas';

export interface WebhookResultado {
  /** Siempre true: el webhook se reconoce y se responde 200. */
  recibido: boolean;
  /** true solo si la orden pasó a PAGADO en este evento. */
  procesado: boolean;
  /** Motivo legible de lo ocurrido (útil para auditoría y pruebas). */
  detalle: string;
}

/** Extrae el código de orden de la descripción del cargo (función pura). */
export function extraerCodigoPedido(descripcion: string | null): string | null {
  if (!descripcion) return null;
  const coincidencia = descripcion.match(/ORD-\d{4}-[A-Z0-9]{5}/);
  return coincidencia ? coincidencia[0] : null;
}

async function marcarPagadoPorWebhook(
  client: PoolClient,
  pedido: { id: string; codigo: string; email_comprador: string; usuario_id: string | null },
  idTransaccion: string
): Promise<void> {
  await pedidoRepository.marcarPagado(client, pedido.id, idTransaccion);
  // Traza de estados: la alta inicial y el pago por pasarela (sin actor humano),
  // el mismo patrón del flujo síncrono de pedidoService.crear.
  await pedidoRepository.registrarEstado(client, pedido.id, 'PENDIENTE', pedido.usuario_id, null);
  await pedidoRepository.registrarEstado(client, pedido.id, 'PAGADO', null, 'Confirmado por webhook de la pasarela');
  if (pedido.usuario_id) {
    await pedidoRepository.limpiarCarritoDeUsuario(client, pedido.usuario_id);
  }
}

export const webhookService = {
  /** Procesa un evento del webhook. Nunca lanza: todo evento se reconoce. */
  async procesar(evento: WebhookPasarelaInput): Promise<WebhookResultado> {
    const idCargo = evento.data.id;

    // 1. Verificación server-side: el body del webhook no es la fuente de verdad.
    let cargo;
    try {
      cargo = await culqiService.obtenerCargo(idCargo);
    } catch (error) {
      console.error('[WebhookPasarela] No se pudo verificar el cargo:', error);
      return { recibido: true, procesado: false, detalle: 'Cargo no verificable en la pasarela' };
    }

    const resultado = interpretarCargo(cargo);
    if (!resultado.aprobado) {
      return { recibido: true, procesado: false, detalle: 'El cargo no está aprobado en la pasarela' };
    }

    // 2. Conciliación: la descripción del cargo contiene el código de la orden.
    const codigo = extraerCodigoPedido(cargo.description);
    if (!codigo) {
      console.warn('[WebhookPasarela] Cargo sin código de orden en la descripción:', cargo.id);
      return { recibido: true, procesado: false, detalle: 'Cargo sin código de orden asociado' };
    }

    const pedido = await pedidoRepository.obtenerPorCodigo(codigo);
    if (!pedido) {
      console.warn('[WebhookPasarela] Cargo apunta a una orden inexistente:', codigo);
      return { recibido: true, procesado: false, detalle: 'Orden no encontrada' };
    }

    // 3. Idempotencia: si ya avanzó de PENDIENTE, se reconoce sin re-procesar.
    if (pedido.estado !== 'PENDIENTE') {
      return {
        recibido: true,
        procesado: false,
        detalle: `Orden ${pedido.codigo} ya está en estado ${pedido.estado}`,
      };
    }

    // 4. Guard de monto y moneda contra la orden real (protección antifraude).
    if (
      cargo.amount === null ||
      cargo.currency_code !== 'PEN' ||
      cargo.amount !== Math.round(pedido.total * 100)
    ) {
      console.warn(
        `[WebhookPasarela] Monto/moneda no coinciden para ${pedido.codigo}: cargo=${cargo.amount} ${cargo.currency_code} vs pedido=${pedido.total} PEN`
      );
      return { recibido: true, procesado: false, detalle: 'Monto o moneda del cargo no coinciden con la orden' };
    }

    // 5. Reconciliación en transacción ACID: PAGADO + traza + carrito limpio.
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await marcarPagadoPorWebhook(client, pedido, resultado.idTransaccion ?? cargo.id);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    // 6. Correo al cliente (no bloquea ni rompe el webhook: correoService ya
    //    captura sus propios errores).
    void correoService
      .notificarCambioEstado({ email: pedido.email_comprador, codigo: pedido.codigo, estado: 'PAGADO' })
      .catch((error: unknown) => console.error('[WebhookPasarela] correo falló:', error));

    return {
      recibido: true,
      procesado: true,
      detalle: `Orden ${pedido.codigo} confirmada como PAGADO por webhook`,
    };
  },
};
