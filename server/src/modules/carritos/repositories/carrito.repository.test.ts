import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../config/db', () => ({
  default: { query: vi.fn(), connect: vi.fn() },
}));

import pool from '../../../config/db';
import { carritoRepository } from './carrito.repository';

type Mock = ReturnType<typeof vi.fn>;

const poolMock = pool as unknown as { query: Mock };

const USUARIO = '11111111-1111-1111-1111-111111111111';
const CARRITO = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const PRODUCTO = '22222222-2222-2222-2222-222222222222';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('carritoRepository.obtenerOCrearId (race-safe)', () => {
  it('crea el carrito con ON CONFLICT y devuelve su id', async () => {
    poolMock.query
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [{ id: CARRITO }] });

    const id = await carritoRepository.obtenerOCrearId(USUARIO);

    expect(poolMock.query).toHaveBeenNthCalledWith(
      1,
      'INSERT INTO carritos (usuario_id) VALUES ($1) ON CONFLICT (usuario_id) DO NOTHING',
      [USUARIO]
    );
    expect(id).toBe(CARRITO);
  });

  it('lanza si la segunda consulta no devuelve filas', async () => {
    poolMock.query
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [] });
    await expect(carritoRepository.obtenerOCrearId(USUARIO)).rejects.toThrow();
  });
});

describe('carritoRepository.listarItems', () => {
  it('devuelve las filas del carrito con stock vigente', async () => {
    const fila = { producto_id: PRODUCTO, cantidad: 2, stock: 10 };
    poolMock.query.mockResolvedValueOnce({ rows: [fila] });

    const items = await carritoRepository.listarItems(CARRITO);

    expect(items).toEqual([fila]);
    expect(poolMock.query).toHaveBeenCalledWith(expect.stringContaining('WHERE ci.carrito_id = $1'), [CARRITO]);
  });
});

describe('carritoRepository.validarProducto', () => {
  it('devuelve el producto con su stock', async () => {
    poolMock.query.mockResolvedValueOnce({ rows: [{ id: PRODUCTO, activo: true, stock: 7 }] });
    const producto = await carritoRepository.validarProducto(PRODUCTO);
    expect(producto?.stock).toBe(7);
  });

  it('devuelve null si el producto no existe', async () => {
    poolMock.query.mockResolvedValueOnce({ rows: [] });
    expect(await carritoRepository.validarProducto(PRODUCTO)).toBeNull();
  });
});

describe('carritoRepository.upsertItem (HU021 CA03: tope de stock en la consulta)', () => {
  it('suma con LEAST y devuelve la cantidad final', async () => {
    poolMock.query.mockResolvedValueOnce({ rows: [{ cantidad: 4 }] });

    const cantidad = await carritoRepository.upsertItem(CARRITO, PRODUCTO, 3, 4);

    expect(poolMock.query).toHaveBeenCalledWith(
      expect.stringContaining('LEAST(carrito_items.cantidad + EXCLUDED.cantidad, $4::int)'),
      [CARRITO, PRODUCTO, 3, 4]
    );
    expect(cantidad).toBe(4);
  });
});

describe('carritoRepository.actualizarCantidad', () => {
  it('devuelve la cantidad actualizada', async () => {
    poolMock.query.mockResolvedValueOnce({ rows: [{ cantidad: 3 }] });
    expect(await carritoRepository.actualizarCantidad(CARRITO, PRODUCTO, 3)).toBe(3);
  });

  it('devuelve null si el ítem no existe en el carrito', async () => {
    poolMock.query.mockResolvedValueOnce({ rows: [] });
    expect(await carritoRepository.actualizarCantidad(CARRITO, PRODUCTO, 3)).toBeNull();
  });
});

describe('carritoRepository.eliminarItem', () => {
  it('devuelve true cuando borró una fila', async () => {
    poolMock.query.mockResolvedValueOnce({ rowCount: 1 });
    expect(await carritoRepository.eliminarItem(CARRITO, PRODUCTO)).toBe(true);
  });

  it('devuelve false cuando no había nada que borrar', async () => {
    poolMock.query.mockResolvedValueOnce({ rowCount: 0 });
    expect(await carritoRepository.eliminarItem(CARRITO, PRODUCTO)).toBe(false);
  });
});
