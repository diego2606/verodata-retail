/** Errores de dominio del carrito (HU020/HU021). El controller los mapea a HTTP. */

export class ProductoNoEncontradoError extends Error {
  constructor(readonly productoId: string) {
    super('El producto no existe o ya no está disponible.');
    this.name = 'ProductoNoEncontradoError';
  }
}

export class StockInsuficienteError extends Error {
  constructor(readonly stockDisponible: number) {
    super('No hay suficiente stock disponible para la cantidad solicitada.');
    this.name = 'StockInsuficienteError';
  }
}
