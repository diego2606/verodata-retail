import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../config/db', () => ({
  default: { query: vi.fn(), connect: vi.fn() },
}));

import pool from '../../../config/db';
import {
  reposicionRepository,
  type ReposicionRow,
} from './reposicion.repository';
import {
  OrdenNoEncontradaError,
  OrdenNoPendienteError,
  ProductoSinInventarioError,
  CantidadRecibidaInvalidaError,
  CantidadDevueltaInvalidaError,
  StockInsuficienteDevolucionError,
} from '../services/reposicion.errors';
import type { ListarReposicionesQuery } from '../schemas/reposicion.schemas';

type Mock = ReturnType<typeof vi.fn>;
const poolMock = pool as unknown as { query: Mock; connect: Mock };

const ORDEN_ID = '33333333-3333-3333-3333-333333333333';
const SKU_A = '11111111-1111-1111-1111-111111111111';
const SKU_B = '22222222-2222-2222-2222-222222222222';

const clientQuery = vi.fn();
const clientRelease = vi.fn();
const client = { query: clientQuery, release: clientRelease };

const ordenRow: ReposicionRow = {
  id: ORDEN_ID,
  proveedor_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  proveedor_nombre: 'Distribuidora Andina',
  estado: 'PENDIENTE',
  fecha_emision: new Date('2026-10-01T10:00:00Z'),
  fecha_estimada_arribo: '2026-10-15',
  notas: null,
  igv_incluido: true,
  factura_numero: null,
  factura_url: null,
  costo_total: 125.5,
  unidades_totales: 10,
  usuario_id: null,
  motivo_cancelacion: null,
  recibido_en: null,
  creado_en: new Date('2026-10-01T10:00:00Z'),
  actualizado_en: new Date('2026-10-01T10:00:00Z'),
};

function filtros(overrides: Partial<ListarReposicionesQuery> = {}): ListarReposicionesQuery {
  return { page: 1, limit: 20, ...overrides } as ListarReposicionesQuery;
}

/**
 * Cliente transaccional configurable para recibir/devolver.
 * `faltantePorProducto` define cuántas unidades quedan por recibir de cada SKU.
 */
function simularCliente(
  opciones: {
    estado?: string | null;
    stockRowCount?: number;
    stockInsuficiente?: boolean;
    faltanteRestante?: string;
    detalle?: Array<{ producto_id: string; cantidad_pedida?: number; cantidad_recibida?: number; cantidad_devuelta?: number }>;
  } = {}
): void {
  const {
    estado = 'PENDIENTE',
    stockRowCount = 1,
    stockInsuficiente = false,
    faltanteRestante = '0',
    detalle = [
      { producto_id: SKU_A, cantidad_pedida: 3, cantidad_recibida: 0, cantidad_devuelta: 0 },
      { producto_id: SKU_B, cantidad_pedida: 2, cantidad_recibida: 0, cantidad_devuelta: 0 },
    ],
  } = opciones;
  clientQuery.mockImplementation(async (sql: string) => {
    if (sql.includes('FOR UPDATE')) {
      return estado === null ? { rows: [], rowCount: 0 } : { rows: [{ estado }], rowCount: 1 };
    }
    if (sql.includes('FROM detalle_reposicion') && sql.includes('ORDER BY producto_id')) {
      return { rows: detalle, rowCount: detalle.length };
    }
    if (sql.includes('FROM detalle_reposicion') && sql.includes('SUM(cantidad_pedida - cantidad_recibida)')) {
      return { rows: [{ faltante: faltanteRestante }], rowCount: 1 };
    }
    if (sql.includes('FROM detalle_reposicion')) {
      // SELECT de devolución (sin ORDER BY): recibida/devuelta por línea.
      return { rows: detalle, rowCount: detalle.length };
    }
    if (sql.includes('UPDATE inventario')) {
      if (stockRowCount === 0) return { rows: [], rowCount: 0 };
      if (stockInsuficiente) return { rows: [], rowCount: 0 };
      return { rows: [{ stock_actual: 42 }], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  poolMock.connect.mockResolvedValue(client);
  poolMock.query.mockResolvedValue({ rows: [], rowCount: 0 });
  simularCliente();
});

describe('reposicionRepository.listar (HU036 CA07)', () => {
  it('pagina y devuelve el total del conteo', async () => {
    poolMock.query
      .mockResolvedValueOnce({ rows: [ordenRow], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ total: '7' }], rowCount: 1 });

    const result = await reposicionRepository.listar(filtros({ page: 2, limit: 5 }));

    expect(result.total).toBe(7);
    expect(result.items).toEqual([ordenRow]);
    const [sql, valores] = poolMock.query.mock.calls[0];
    expect(sql).toContain('INNER JOIN proveedores');
    expect(sql).toContain('LIMIT $1 OFFSET $2');
    expect(valores).toEqual([5, 5]); // limit=5, offset=(2-1)*5
  });

  it('aplica los filtros de estado y proveedor al WHERE y al conteo', async () => {
    poolMock.query
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [{ total: '0' }], rowCount: 1 });

    await reposicionRepository.listar(filtros({ estado: 'PARCIAL', proveedor_id: SKU_A }));

    const [sqlPagina, valoresPagina] = poolMock.query.mock.calls[0];
    const [sqlConteo, valoresConteo] = poolMock.query.mock.calls[1];
    expect(sqlPagina).toContain('o.estado = $1::estado_reposicion_enum');
    expect(sqlPagina).toContain('o.proveedor_id = $2');
    expect(valoresPagina).toEqual(['PARCIAL', SKU_A, 20, 0]);
    expect(sqlConteo).toContain('COUNT(*)');
    expect(valoresConteo).toEqual(['PARCIAL', SKU_A]);
  });
});

describe('reposicionRepository — lecturas', () => {
  it('obtiene la orden por id y devuelve null si no existe', async () => {
    poolMock.query.mockResolvedValueOnce({ rows: [ordenRow], rowCount: 1 });
    expect(await reposicionRepository.obtenerPorId(ORDEN_ID)).toEqual(ordenRow);

    poolMock.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    expect(await reposicionRepository.obtenerPorId(ORDEN_ID)).toBeNull();
  });

  it('lista el detalle con el SKU, el nombre del producto y el desglose de IGV', async () => {
    poolMock.query.mockResolvedValue({ rows: [{ id: 'd1', sku: 'ZAP-NEG-42' }], rowCount: 1 });
    const lineas = await reposicionRepository.listarDetalle(ORDEN_ID);
    expect(lineas).toHaveLength(1);
    const sql = poolMock.query.mock.calls[0][0] as string;
    expect(sql).toContain('costo_base');
    expect(sql).toContain('cantidad_recibida');
    expect(sql).toContain('cantidad_devuelta');
    expect(poolMock.query.mock.calls[0][1]).toEqual([ORDEN_ID]);
  });

  it('detecta los productos inexistentes', async () => {
    poolMock.query.mockResolvedValue({ rows: [{ id: SKU_A }], rowCount: 1 });
    const faltantes = await reposicionRepository.listarProductosFaltantes([SKU_A, SKU_B]);
    expect(faltantes).toEqual([SKU_B]);
  });
});

describe('reposicionRepository.crear (HU036 CA02 + deuda 1: IGV)', () => {
  it('inserta cabecera (con igv_incluido) y detalle (con desglose) en la transacción', async () => {
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('INSERT INTO ordenes_reposicion')) {
        return { rows: [{ id: ORDEN_ID }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    });

    const id = await reposicionRepository.crear({
      proveedor_id: ordenRow.proveedor_id,
      fecha_estimada_arribo: '2026-10-15',
      notas: 'reponer',
      igv_incluido: true,
      costo_total: 125.5,
      unidades_totales: 10,
      usuario_id: null,
      detalles: [
        { producto_id: SKU_A, costo_unitario: 10, costo_base: 8.47, igv: 1.53, cantidad_pedida: 3 },
        { producto_id: SKU_B, costo_unitario: 47.75, costo_base: 40.47, igv: 7.28, cantidad_pedida: 2 },
      ],
    });

    expect(id).toBe(ORDEN_ID);
    expect(clientQuery.mock.calls[0][0]).toBe('BEGIN');
    const insertCabecera = clientQuery.mock.calls.find(([sql]) => sql.includes('INSERT INTO ordenes_reposicion'));
    expect(insertCabecera?.[1]).toEqual([ordenRow.proveedor_id, '2026-10-15', 'reponer', true, 125.5, 10, null]);
    const insertsDetalle = clientQuery.mock.calls.filter(([sql]) => sql.includes('INSERT INTO detalle_reposicion'));
    expect(insertsDetalle).toHaveLength(2);
    expect(insertsDetalle[0][1]).toEqual([ORDEN_ID, SKU_A, 10, 8.47, 1.53, 3]);
    expect(clientQuery).toHaveBeenCalledWith('COMMIT');
    expect(clientRelease).toHaveBeenCalledTimes(1);
  });

  it('revierte y propaga el error si falla una inserción', async () => {
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('INSERT INTO detalle_reposicion')) throw new Error('fallo detalle');
      return { rows: [{ id: ORDEN_ID }], rowCount: 1 };
    });

    await expect(
      reposicionRepository.crear({
        proveedor_id: ordenRow.proveedor_id,
        fecha_estimada_arribo: null,
        notas: null,
        igv_incluido: false,
        costo_total: 0,
        unidades_totales: 1,
        usuario_id: null,
        detalles: [{ producto_id: SKU_A, costo_unitario: 1, costo_base: 1, igv: null, cantidad_pedida: 1 }],
      })
    ).rejects.toThrow('fallo detalle');

    expect(clientQuery).toHaveBeenCalledWith('ROLLBACK');
    expect(clientQuery).not.toHaveBeenCalledWith('COMMIT');
  });
});

describe('reposicionRepository.recibir (HU036 CA05/CA06 + deuda 2)', () => {
  const usuario = '44444444-4444-4444-4444-444444444444';

  it('recepción completa: suma el stock, registra kardex y pasa a RECIBIDO', async () => {
    const resumen = await reposicionRepository.recibir(ORDEN_ID, usuario);

    expect(resumen).toEqual({ lineas_actualizadas: 2, unidades_ingresadas: 5, estado: 'RECIBIDO' });
    expect(clientQuery.mock.calls[0][0]).toBe('BEGIN');
    expect(clientQuery.mock.calls[1][0]).toContain('FOR UPDATE');
    expect(clientQuery.mock.calls[1][1]).toEqual([ORDEN_ID]);

    const updatesStock = clientQuery.mock.calls.filter(([sql]) => sql.includes('UPDATE inventario'));
    expect(updatesStock).toHaveLength(2);
    expect(updatesStock[0][1]).toEqual([SKU_A, 3]);

    const movimientos = clientQuery.mock.calls.filter(([sql]) => sql.includes('INSERT INTO movimientos_inventario'));
    expect(movimientos).toHaveLength(2);
    expect(movimientos[0][1]).toEqual([SKU_A, 3, 42, ORDEN_ID, usuario]);

    const updatesLinea = clientQuery.mock.calls.filter(([sql]) => sql.includes('SET cantidad_recibida'));
    expect(updatesLinea).toHaveLength(2);

    const cambioEstado = clientQuery.mock.calls.find(([sql]) => sql.includes('SET estado = $2::estado_reposicion_enum'));
    expect(cambioEstado?.[1]).toEqual([ORDEN_ID, 'RECIBIDO']);

    expect(clientQuery).toHaveBeenCalledWith('COMMIT');
    expect(clientRelease).toHaveBeenCalledTimes(1);
  });

  it('recepción parcial: recibe solo las líneas pedidas y queda PARCIAL', async () => {
    simularCliente({ faltanteRestante: '2' });

    const resumen = await reposicionRepository.recibir(ORDEN_ID, usuario, [
      { producto_id: SKU_A, cantidad: 2 },
    ]);

    expect(resumen).toEqual({ lineas_actualizadas: 1, unidades_ingresadas: 2, estado: 'PARCIAL' });
    const updatesStock = clientQuery.mock.calls.filter(([sql]) => sql.includes('UPDATE inventario'));
    expect(updatesStock).toHaveLength(1);
    expect(updatesStock[0][1]).toEqual([SKU_A, 2]);
    const cambioEstado = clientQuery.mock.calls.find(([sql]) => sql.includes('SET estado = $2::estado_reposicion_enum'));
    expect(cambioEstado?.[1]).toEqual([ORDEN_ID, 'PARCIAL']);
  });

  it('continúa una orden PARCIAL hasta completarla', async () => {
    simularCliente({
      estado: 'PARCIAL',
      detalle: [
        { producto_id: SKU_A, cantidad_pedida: 3, cantidad_recibida: 2, cantidad_devuelta: 0 },
        { producto_id: SKU_B, cantidad_pedida: 2, cantidad_recibida: 2, cantidad_devuelta: 0 },
      ],
    });

    const resumen = await reposicionRepository.recibir(ORDEN_ID, usuario);

    expect(resumen).toEqual({ lineas_actualizadas: 1, unidades_ingresadas: 1, estado: 'RECIBIDO' });
    expect(clientQuery.mock.calls.filter(([sql]) => sql.includes('UPDATE inventario'))[0][1]).toEqual([SKU_A, 1]);
  });

  it('rechaza una cantidad mayor al faltante', async () => {
    simularCliente({
      detalle: [{ producto_id: SKU_A, cantidad_pedida: 3, cantidad_recibida: 2, cantidad_devuelta: 0 }],
    });
    await expect(
      reposicionRepository.recibir(ORDEN_ID, usuario, [{ producto_id: SKU_A, cantidad: 5 }])
    ).rejects.toBeInstanceOf(CantidadRecibidaInvalidaError);
    expect(clientQuery).toHaveBeenCalledWith('ROLLBACK');
  });

  it('rechaza una línea que no pertenece a la orden', async () => {
    await expect(
      reposicionRepository.recibir(ORDEN_ID, usuario, [{ producto_id: '99999999-9999-9999-9999-999999999999', cantidad: 1 }])
    ).rejects.toBeInstanceOf(CantidadRecibidaInvalidaError);
  });

  it('lanza OrdenNoEncontradaError y revierte si la orden no existe', async () => {
    simularCliente({ estado: null });
    await expect(reposicionRepository.recibir(ORDEN_ID, null)).rejects.toBeInstanceOf(OrdenNoEncontradaError);
    expect(clientQuery).toHaveBeenCalledWith('ROLLBACK');
    expect(clientQuery).not.toHaveBeenCalledWith('COMMIT');
  });

  it('lanza OrdenNoPendienteError si ya está RECIBIDO o CANCELADO', async () => {
    simularCliente({ estado: 'RECIBIDO' });
    await expect(reposicionRepository.recibir(ORDEN_ID, null)).rejects.toBeInstanceOf(OrdenNoPendienteError);
    expect(clientQuery).not.toHaveBeenCalledWith('COMMIT');
  });

  it('lanza ProductoSinInventarioError si el SKU no tiene fila de inventario', async () => {
    simularCliente({ stockRowCount: 0 });
    await expect(reposicionRepository.recibir(ORDEN_ID, null)).rejects.toBeInstanceOf(ProductoSinInventarioError);
    expect(clientQuery).toHaveBeenCalledWith('ROLLBACK');
  });
});

describe('reposicionRepository.devolver (deuda 3)', () => {
  const usuario = '44444444-4444-4444-4444-444444444444';

  it('resta stock, registra SALIDA_DEVOLUCION con motivo e incrementa cantidad_devuelta', async () => {
    simularCliente({
      estado: 'RECIBIDO',
      detalle: [{ producto_id: SKU_A, cantidad_pedida: 3, cantidad_recibida: 3, cantidad_devuelta: 0 }],
    });

    const resumen = await reposicionRepository.devolver(
      ORDEN_ID,
      usuario,
      [{ producto_id: SKU_A, cantidad: 2 }],
      'Unidades dañadas en tránsito'
    );

    expect(resumen).toEqual({ lineas_actualizadas: 1, unidades_ingresadas: 2, estado: 'RECIBIDO' });
    const deduction = clientQuery.mock.calls.filter(([sql]) => sql.includes('stock_actual - $2'))[0];
    expect(deduction?.[1]).toEqual([SKU_A, 2]);
    const movimiento = clientQuery.mock.calls.find(([sql]) => sql.includes("'SALIDA_DEVOLUCION'"));
    expect(movimiento?.[1]).toEqual([SKU_A, 2, 42, ORDEN_ID, 'Unidades dañadas en tránsito', usuario]);
    const updateLinea = clientQuery.mock.calls.find(([sql]) => sql.includes('SET cantidad_devuelta'));
    expect(updateLinea?.[1]).toEqual([ORDEN_ID, 2, SKU_A]);
    expect(clientQuery).toHaveBeenCalledWith('COMMIT');
  });

  it('rechaza devolver más de lo recibido y pendiente de devolución', async () => {
    simularCliente({
      estado: 'RECIBIDO',
      detalle: [{ producto_id: SKU_A, cantidad_pedida: 3, cantidad_recibida: 3, cantidad_devuelta: 2 }],
    });
    await expect(
      reposicionRepository.devolver(ORDEN_ID, usuario, [{ producto_id: SKU_A, cantidad: 2 }], 'motivo de prueba largo')
    ).rejects.toBeInstanceOf(CantidadDevueltaInvalidaError);
    expect(clientQuery).toHaveBeenCalledWith('ROLLBACK');
  });

  it('rechaza la devolución si el stock del SKU no alcanza', async () => {
    simularCliente({
      estado: 'RECIBIDO',
      detalle: [{ producto_id: SKU_A, cantidad_pedida: 3, cantidad_recibida: 3, cantidad_devuelta: 0 }],
      stockInsuficiente: true,
    });
    await expect(
      reposicionRepository.devolver(ORDEN_ID, usuario, [{ producto_id: SKU_A, cantidad: 1 }], 'motivo de prueba largo')
    ).rejects.toBeInstanceOf(StockInsuficienteDevolucionError);
    expect(clientQuery).toHaveBeenCalledWith('ROLLBACK');
  });

  it('no admite devoluciones en órdenes PENDIENTE o CANCELADO', async () => {
    simularCliente({ estado: 'PENDIENTE' });
    await expect(
      reposicionRepository.devolver(ORDEN_ID, usuario, [{ producto_id: SKU_A, cantidad: 1 }], 'motivo de prueba largo')
    ).rejects.toBeInstanceOf(OrdenNoPendienteError);
  });
});

describe('reposicionRepository.actualizarFactura (deuda 4)', () => {
  it('actualiza número y URL y devuelve la orden actualizada', async () => {
    poolMock.query
      .mockResolvedValueOnce({ rows: [{ id: ORDEN_ID }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ ...ordenRow, factura_numero: 'F001-123' }], rowCount: 1 });

    const orden = await reposicionRepository.actualizarFactura(ORDEN_ID, 'F001-123', 'https://storage/f001-123.pdf');

    expect(orden?.factura_numero).toBe('F001-123');
    expect(poolMock.query.mock.calls[0][1]).toEqual([ORDEN_ID, 'F001-123', 'https://storage/f001-123.pdf']);
  });

  it('devuelve null si la orden no existe', async () => {
    poolMock.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    expect(await reposicionRepository.actualizarFactura(ORDEN_ID, null, null)).toBeNull();
  });
});

describe('reposicionRepository.cancelar (HU036 CA09)', () => {
  it('devuelve true si la orden estaba PENDIENTE', async () => {
    poolMock.query.mockResolvedValue({ rows: [], rowCount: 1 });
    expect(await reposicionRepository.cancelar(ORDEN_ID, 'sin stock')).toBe(true);
    expect(poolMock.query.mock.calls[0][1]).toEqual([ORDEN_ID, 'sin stock']);
  });

  it('devuelve false si no había fila que actualizar', async () => {
    poolMock.query.mockResolvedValue({ rows: [], rowCount: 0 });
    expect(await reposicionRepository.cancelar(ORDEN_ID, null)).toBe(false);
  });
});
