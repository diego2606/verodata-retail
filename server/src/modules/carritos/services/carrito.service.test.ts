import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  aCarritoDTO,
  carritoService,
  consolidarFusion,
  UMBRAL_STOCK_BAJO,
} from './carrito.service';
import { CarritoItemFila, carritoRepository } from '../repositories/carrito.repository';
import { agregarItemSchema, fusionarCarritoSchema } from '../schemas/carrito.schemas';
import { ProductoNoEncontradoError, StockInsuficienteError } from './carrito.errors';
import type { Mock } from 'vitest';

vi.mock('../repositories/carrito.repository', () => ({
  carritoRepository: {
    obtenerOCrearId: vi.fn(),
    listarItems: vi.fn(),
    validarProducto: vi.fn(),
    upsertItem: vi.fn(),
    actualizarCantidad: vi.fn(),
    eliminarItem: vi.fn(),
    limpiar: vi.fn(),
  },
}));

const repo = carritoRepository as unknown as Record<string, Mock>;

const USUARIO = '11111111-1111-1111-1111-111111111111';
const PRODUCTO = '22222222-2222-2222-2222-222222222222';

function fila(parcial: Partial<CarritoItemFila>): CarritoItemFila {
  return {
    producto_id: PRODUCTO,
    sku: 'ZAP-001',
    nombre: 'Zapatilla Urbana',
    modelo_nombre: null,
    atributos: { COLOR: 'Blanco', SIZE: '40' },
    imagen_url: null,
    precio_regular: 249.9,
    precio_oferta: 149.9,
    precio_unitario: 149.9,
    cantidad: 2,
    stock: 10,
    ...parcial,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  repo.obtenerOCrearId.mockResolvedValue('carrito-1');
  repo.listarItems.mockResolvedValue([]);
  repo.validarProducto.mockResolvedValue({ id: PRODUCTO, activo: true, stock: 10 });
  repo.upsertItem.mockResolvedValue(2);
  repo.actualizarCantidad.mockResolvedValue(2);
  repo.eliminarItem.mockResolvedValue(true);
});

describe('aCarritoDTO (HU020 CA03: cálculo transaccional)', () => {
  it('calcula subtotal por ítem con el precio de oferta vigente', () => {
    const carrito = aCarritoDTO([fila({})]);
    expect(carrito.items[0].precio_unitario).toBe(149.9);
    expect(carrito.items[0].subtotal).toBe(299.8);
    expect(carrito.subtotal).toBe(299.8);
    expect(carrito.total_items).toBe(2);
  });

  it('usa el precio regular cuando no hay oferta y avisa stock bajo', () => {
    const carrito = aCarritoDTO([
      fila({ precio_oferta: null, precio_unitario: 249.9, stock: UMBRAL_STOCK_BAJO, cantidad: 1 }),
    ]);
    expect(carrito.items[0].precio_unitario).toBe(249.9);
    expect(carrito.items[0].stock_bajo).toBe(true);
  });

  it('no avisa stock bajo con stock agotado ni holgado', () => {
    const agotado = aCarritoDTO([fila({ stock: 0 })]).items[0];
    const holgado = aCarritoDTO([fila({ stock: 50 })]).items[0];
    expect(agotado.stock_bajo).toBe(false);
    expect(holgado.stock_bajo).toBe(false);
  });

  it('suma el total de items y el subtotal de varios ítems', () => {
    const carrito = aCarritoDTO([fila({}), fila({ cantidad: 3 })]);
    expect(carrito.total_items).toBe(5);
    expect(carrito.subtotal).toBe(Number((299.8 + 149.9 * 3).toFixed(2)));
  });
});

describe('consolidarFusion (HU021 CA02/CA03: sumar duplicados)', () => {
  it('suma cantidades del mismo producto', () => {
    const mapa = consolidarFusion([
      { producto_id: PRODUCTO, cantidad: 2 },
      { producto_id: PRODUCTO, cantidad: 1 },
    ]);
    expect(mapa.get(PRODUCTO)).toBe(3);
  });

  it('reduce con valor inicial (carrito vacío no revienta)', () => {
    expect(consolidarFusion([]).size).toBe(0);
  });

  it('valida el payload de fusión con Zod', () => {
    const ok = fusionarCarritoSchema.safeParse({
      items: [{ producto_id: PRODUCTO, cantidad: 1 }],
    });
    const rechazo = fusionarCarritoSchema.safeParse({
      items: [{ producto_id: PRODUCTO, cantidad: 0 }],
    });
    expect(ok.success).toBe(true);
    expect(rechazo.success).toBe(false);
  });
});

describe('carritoService.agregar (HU020 CA01/CA02)', () => {
  it('rechaza cantidad 0 antes de tocar la base de datos', () => {
    const parsed = agregarItemSchema.safeParse({ producto_id: PRODUCTO, cantidad: 0 });
    expect(parsed.success).toBe(false);
  });

  it('agrega con tope de stock (LEAST en el upsert)', async () => {
    repo.validarProducto.mockResolvedValue({ id: PRODUCTO, activo: true, stock: 5 });
    repo.upsertItem.mockResolvedValue(5);
    repo.listarItems.mockResolvedValue([fila({ cantidad: 5, stock: 5 })]);

    const result = await carritoService.agregar(USUARIO, { producto_id: PRODUCTO, cantidad: 8 });

    expect(repo.upsertItem).toHaveBeenCalledWith('carrito-1', PRODUCTO, 8, 5);
    expect(result.data.items[0].cantidad).toBe(5);
    expect(result.data.items[0].stock_bajo).toBe(true);
  });

  it('lanza StockInsuficienteError con stock 0', async () => {
    repo.validarProducto.mockResolvedValue({ id: PRODUCTO, activo: true, stock: 0 });
    await expect(
      carritoService.agregar(USUARIO, { producto_id: PRODUCTO, cantidad: 1 })
    ).rejects.toThrow(StockInsuficienteError);
    expect(repo.upsertItem).not.toHaveBeenCalled();
  });

  it('lanza ProductoNoEncontradoError si el producto no existe o está inactivo', async () => {
    repo.validarProducto.mockResolvedValue(null);
    await expect(
      carritoService.agregar(USUARIO, { producto_id: PRODUCTO, cantidad: 1 })
    ).rejects.toThrow(ProductoNoEncontradoError);
  });
});

describe('carritoService.actualizarCantidad (HU020 CA02)', () => {
  it('rechaza cantidad mayor al stock disponible', async () => {
    repo.validarProducto.mockResolvedValue({ id: PRODUCTO, activo: true, stock: 3 });
    await expect(
      carritoService.actualizarCantidad(USUARIO, PRODUCTO, { cantidad: 4 })
    ).rejects.toThrow(StockInsuficienteError);
  });

  it('actualiza y devuelve el carrito vigente', async () => {
    repo.listarItems.mockResolvedValue([fila({ cantidad: 3 })]);
    const result = await carritoService.actualizarCantidad(USUARIO, PRODUCTO, { cantidad: 3 });
    expect(repo.actualizarCantidad).toHaveBeenCalledWith('carrito-1', PRODUCTO, 3);
    expect(result.data.items[0].cantidad).toBe(3);
  });

  it('lanza ProductoNoEncontradoError si el ítem no está en el carrito', async () => {
    repo.actualizarCantidad.mockResolvedValue(null);
    await expect(
      carritoService.actualizarCantidad(USUARIO, PRODUCTO, { cantidad: 1 })
    ).rejects.toThrow(ProductoNoEncontradoError);
  });
});

describe('carritoService.fusionar (HU021)', () => {
  it('descarta productos inexistentes/inactivos y fusiona el resto', async () => {
    const otro = '33333333-3333-3333-3333-333333333333';
    repo.validarProducto.mockImplementation(async (id: string) => {
      if (id === otro) return { id: otro, activo: true, stock: 4 };
      return null;
    });
    repo.listarItems.mockResolvedValue([
      fila({ producto_id: otro, cantidad: 4, stock: 4, stock_bajo: true }),
    ]);

    const result = await carritoService.fusionar(USUARIO, {
      items: [
        { producto_id: PRODUCTO, cantidad: 1 },
        { producto_id: otro, cantidad: 3 },
      ],
    });

    expect(repo.upsertItem).toHaveBeenCalledTimes(1);
    expect(repo.upsertItem).toHaveBeenCalledWith('carrito-1', otro, 3, 4);
    expect(result.message).toBe('Carritos fusionados correctamente');
  });
});

describe('carritoService.eliminar', () => {
  it('elimina el ítem y devuelve el carrito actualizado', async () => {
    repo.listarItems.mockResolvedValue([]);
    const result = await carritoService.eliminar(USUARIO, PRODUCTO);
    expect(repo.eliminarItem).toHaveBeenCalledWith('carrito-1', PRODUCTO);
    expect(result.data.items).toHaveLength(0);
  });
});
