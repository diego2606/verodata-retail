/** Errores de dominio del pedido (HU018/HU019). El controller los mapea a HTTP. */

export class CarritoVacioError extends Error {
  constructor() {
    super('Tu bolsa está vacía: agrega productos antes de pagar.');
    this.name = 'CarritoVacioError';
  }
}

export class StockInsuficienteError extends Error {
  constructor(readonly productoId: string, readonly stockDisponible: number) {
    super('No hay stock suficiente para completar el pedido.');
    this.name = 'StockInsuficienteError';
  }
}

export class ProductoInvalidoError extends Error {
  constructor(readonly productoId: string) {
    super('Un producto de tu bolsa ya no está disponible.');
    this.name = 'ProductoInvalidoError';
  }
}

export class ItemsRequeridosError extends Error {
  constructor() {
    super('El checkout de invitado requiere los ítems del carrito.');
    this.name = 'ItemsRequeridosError';
  }
}

export class PedidoNoEncontradoError extends Error {
  constructor() {
    super('Pedido no encontrado.');
    this.name = 'PedidoNoEncontradoError';
  }
}

export class TransicionInvalidaError extends Error {
  constructor(readonly desde: string, readonly hacia: string) {
    super(`No se puede pasar de ${desde} a ${hacia}: los estados avanzan en orden.`);
    this.name = 'TransicionInvalidaError';
  }
}

export class MotivoRequeridoError extends Error {
  constructor() {
    super('La cancelación requiere un motivo de al menos 10 caracteres.');
    this.name = 'MotivoRequeridoError';
  }
}
