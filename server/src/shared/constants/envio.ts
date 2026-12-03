/** Constantes de envío compartidas con el Storefront (decisiones 2026-11). */

/** Tarifa plana de envío en soles. */
export const COSTO_ENVIO = 9.9;

/** Subtotal a partir del cual el envío es GRATIS. */
export const UMBRAL_ENVIO_GRATIS = 99;

/** Calcula el costo de envío del pedido a partir del subtotal (2 decimales). */
export function calcularEnvioPedido(subtotal: number): number {
  return subtotal > 0 && subtotal <= UMBRAL_ENVIO_GRATIS ? COSTO_ENVIO : 0;
}
