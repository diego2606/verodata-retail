/**
 * Errores de dominio de la recepción de una orden (HU036).
 * El repositorio los lanza dentro de la transacción y el servicio los mapea a la API;
 * así el `ROLLBACK` ocurre antes de que el error salga de la capa de datos.
 */

/** La orden solicitada no existe. */
export class OrdenNoEncontradaError extends Error {
  constructor(readonly ordenId: string) {
    super('La orden de reposición no existe');
    this.name = 'OrdenNoEncontradaError';
  }
}

/** La orden ya fue recibida o cancelada: no admite una nueva recepción. */
export class OrdenNoPendienteError extends Error {
  constructor(readonly estado: string) {
    super(`La orden está en estado ${estado} y no puede recibirse`);
    this.name = 'OrdenNoPendienteError';
  }
}

/** Un SKU de la orden no tiene fila en `inventario` (no se puede sumar stock). */
export class ProductoSinInventarioError extends Error {
  constructor(readonly productoId: string) {
    super('Uno de los productos de la orden no tiene registro de inventario');
    this.name = 'ProductoSinInventarioError';
  }
}

/** Deuda 2: la línea a recibir no pertenece a la orden o excede el faltante. */
export class CantidadRecibidaInvalidaError extends Error {
  constructor(readonly productoId: string, readonly faltante: number) {
    super('La cantidad a recibir excede el faltante de la línea');
    this.name = 'CantidadRecibidaInvalidaError';
  }
}

/** Deuda 3: la línea a devolver no pertenece a la orden o excede lo recibido. */
export class CantidadDevueltaInvalidaError extends Error {
  constructor(readonly productoId: string, readonly disponible: number) {
    super('La cantidad a devolver excede lo recibido y pendiente de devolución');
    this.name = 'CantidadDevueltaInvalidaError';
  }
}

/** Deuda 3: el stock del SKU no alcanza para restar la devolución. */
export class StockInsuficienteDevolucionError extends Error {
  constructor(readonly productoId: string, readonly stock: number) {
    super('El stock del SKU no alcanza para registrar la devolución');
    this.name = 'StockInsuficienteDevolucionError';
  }
}
