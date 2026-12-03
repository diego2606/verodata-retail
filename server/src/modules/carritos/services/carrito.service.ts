import {
  AgregarItemInput,
  ActualizarItemInput,
  FusionarCarritoInput,
} from '../schemas/carrito.schemas';
import {
  CarritoItemFila,
  carritoRepository,
} from '../repositories/carrito.repository';
import { ApiSuccess } from '../../../shared/types/api.types';
import {
  ProductoNoEncontradoError,
  StockInsuficienteError,
} from './carrito.errors';

/** Contrato que consume el Storefront (espejo en client/src/types/carrito.types.ts). */
export interface CarritoItemDTO {
  producto_id: string;
  sku: string;
  nombre: string;
  modelo_nombre: string | null;
  atributos: Record<string, string>;
  imagen_url: string | null;
  precio_regular: number;
  precio_oferta: number | null;
  precio_unitario: number;
  cantidad: number;
  stock: number;
  /** HU020 CA02: alerta de stock cuando la cantidad consume casi toda la existencia. */
  stock_bajo: boolean;
  subtotal: number;
}

export interface CarritoDTO {
  items: CarritoItemDTO[];
  /** Suma de cantidades (badge del header y contador "N productos"). */
  total_items: number;
  subtotal: number;
}

/** Umbral de stock a partir del cual se avisa "Últimas N unidades". */
export const UMBRAL_STOCK_BAJO = 5;

function aItemDTO(fila: CarritoItemFila): CarritoItemDTO {
  return {
    producto_id: fila.producto_id,
    sku: fila.sku,
    nombre: fila.nombre,
    modelo_nombre: fila.modelo_nombre,
    atributos: fila.atributos ?? {},
    imagen_url: fila.imagen_url,
    precio_regular: fila.precio_regular,
    precio_oferta: fila.precio_oferta,
    precio_unitario: fila.precio_unitario,
    cantidad: fila.cantidad,
    stock: fila.stock,
    stock_bajo: fila.stock > 0 && fila.stock <= UMBRAL_STOCK_BAJO,
    // S6959 no aplica (dos operandos), pero la multiplicación queda explícita.
    subtotal: Number((fila.precio_unitario * fila.cantidad).toFixed(2)),
  };
}

/** Compone el DTO del carrito desde las filas del repositorio (función pura). */
export function aCarritoDTO(filas: CarritoItemFila[]): CarritoDTO {
  const items = filas.map(aItemDTO);
  // S6959: reduce() SIEMPRE con valor inicial (0), nunca sin él.
  const subtotal = items.reduce((suma, item) => suma + item.subtotal, 0);
  const totalItems = items.reduce((suma, item) => suma + item.cantidad, 0);
  return { items, total_items: totalItems, subtotal: Number(subtotal.toFixed(2)) };
}

/**
 * HU021: consolida los ítems del carrito anónimo sumando duplicados
 * (función pura). El tope de stock se aplica después en la consulta SQL.
 */
export function consolidarFusion(
  items: FusionarCarritoInput['items']
): Map<string, number> {
  // S6959: reduce con valor inicial — consolida duplicados del carrito anónimo.
  return items.reduce<Map<string, number>>((acumulados, item) => {
    const previa = acumulados.get(item.producto_id) ?? 0;
    acumulados.set(item.producto_id, previa + item.cantidad);
    return acumulados;
  }, new Map<string, number>());
}

async function carritoActual(usuarioId: string): Promise<ApiSuccess<CarritoDTO>> {
  const carritoId = await carritoRepository.obtenerOCrearId(usuarioId);
  const filas = await carritoRepository.listarItems(carritoId);
  return {
    success: true,
    message: 'Carrito consultado correctamente',
    data: aCarritoDTO(filas),
  };
}

async function validarProducto(
  productoId: string
): Promise<{ stock: number }> {
  const producto = await carritoRepository.validarProducto(productoId);
  if (!producto || !producto.activo) {
    throw new ProductoNoEncontradoError(productoId);
  }
  if (producto.stock <= 0) {
    throw new StockInsuficienteError(0);
  }
  return { stock: producto.stock };
}

export const carritoService = {
  /** GET /carrito — carrito vigente del usuario autenticado. */
  async obtener(usuarioId: string): Promise<ApiSuccess<CarritoDTO>> {
    return carritoActual(usuarioId);
  },

  /** POST /carrito/items — HU020 CA01/CA02: agrega sumando, con tope de stock. */
  async agregar(
    usuarioId: string,
    input: AgregarItemInput
  ): Promise<ApiSuccess<CarritoDTO>> {
    const { stock } = await validarProducto(input.producto_id);
    const carritoId = await carritoRepository.obtenerOCrearId(usuarioId);
    // LEAST en la consulta garantiza que la suma nunca supere el stock físico.
    await carritoRepository.upsertItem(carritoId, input.producto_id, input.cantidad, stock);
    return carritoActual(usuarioId);
  },

  /** PATCH /carrito/items/:productoId — HU020 CA02: rechaza cantidad > stock. */
  async actualizarCantidad(
    usuarioId: string,
    productoId: string,
    input: ActualizarItemInput
  ): Promise<ApiSuccess<CarritoDTO>> {
    const { stock } = await validarProducto(productoId);
    if (input.cantidad > stock) {
      throw new StockInsuficienteError(stock);
    }
    const carritoId = await carritoRepository.obtenerOCrearId(usuarioId);
    const actualizada = await carritoRepository.actualizarCantidad(
      carritoId,
      productoId,
      input.cantidad
    );
    if (actualizada === null) {
      throw new ProductoNoEncontradoError(productoId);
    }
    return carritoActual(usuarioId);
  },

  /** DELETE /carrito/items/:productoId — elimina y devuelve el carrito vigente. */
  async eliminar(
    usuarioId: string,
    productoId: string
  ): Promise<ApiSuccess<CarritoDTO>> {
    const carritoId = await carritoRepository.obtenerOCrearId(usuarioId);
    await carritoRepository.eliminarItem(carritoId, productoId);
    return carritoActual(usuarioId);
  },

  /**
   * POST /carrito/fusionar — HU021: fusión del carrito anónimo (localStorage)
   * con el carrito persistente de la cuenta. Los productos repetidos SUMAN
   * cantidades validando que la suma no exceda el stock físico (CA03).
   * Productos inexistentes o inactivos del carrito temporal se descartan.
   */
  async fusionar(
    usuarioId: string,
    input: FusionarCarritoInput
  ): Promise<ApiSuccess<CarritoDTO>> {
    const consolidados = consolidarFusion(input.items);

    const carritoId = await carritoRepository.obtenerOCrearId(usuarioId);

    for (const [productoId, cantidad] of consolidados) {
      const producto = await carritoRepository.validarProducto(productoId);
      if (!producto || !producto.activo || producto.stock <= 0) continue;
      // LEAST(existing + entrante, stock) implementa CA03 en una sola consulta.
      await carritoRepository.upsertItem(carritoId, productoId, cantidad, producto.stock);
    }

    const resultado = await carritoActual(usuarioId);
    return { ...resultado, message: 'Carritos fusionados correctamente' };
  },
};
