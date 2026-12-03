import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { PoolClient } from 'pg';

vi.mock('../../../config/db', () => ({
  default: { query: vi.fn(), connect: vi.fn() },
}));

import pool from '../../../config/db';
import { pedidoRepository } from './pedido.repository';

type Mock = ReturnType<typeof vi.fn>;

const poolMock = pool as unknown as { query: Mock };
const client = { query: vi.fn() } as unknown as PoolClient & { query: Mock };

const PEDIDO_ID = '11111111-1111-1111-1111-111111111111';
const PRODUCTO = '22222222-2222-2222-2222-222222222222';

const DATOS_PEDIDO = {
  usuarioId: null,
  esInvitado: true,
  tipoDocumentoComprador: 'DNI' as const,
  numeroDocumentoComprador: '12345678',
  nombresComprador: 'Ana',
  apellidosComprador: 'García',
  emailComprador: 'ana.garcia@email.com',
  telefonoComprador: '987654321',
  direccionEnvio: 'Av. Larco 123, Miraflores, Lima, Lima',
  tipoComprobante: 'BOLETA' as const,
  rucFactura: null,
  razonSocialFactura: null,
  total: 119.8,
  metodoPago: 'TARJETA' as const,
  codigo: 'ORD-2026-ABC12',
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('pedidoRepository.insertarPedido (HU018: snapshot congelado)', () => {
  it('inserta PENDIENTE con metodo_pago y codigo, devuelve el id', async () => {
    client.query.mockResolvedValueOnce({ rows: [{ id: PEDIDO_ID }] });

    const id = await pedidoRepository.insertarPedido(client, DATOS_PEDIDO);

    expect(id).toBe(PEDIDO_ID);
    const [sql, valores] = client.query.mock.calls[0];
    expect(sql).toContain("'PENDIENTE'");
    expect(valores[6]).toBe('ana.garcia@email.com'); // email_comprador (migración 026)
    expect(valores[12]).toBe('TARJETA');
    expect(valores[13]).toBe('ORD-2026-ABC12');
    expect(valores[0]).toBeNull(); // invitado
    expect(valores[1]).toBe(true);
  });
});

describe('pedidoRepository.insertarItemPedido (HU018 CA03: precio histórico)', () => {
  it('congela nombre, sku y precio_unitario_historico', async () => {
    client.query.mockResolvedValueOnce({ rows: [] });

    await pedidoRepository.insertarItemPedido(client, PEDIDO_ID, {
      productoId: PRODUCTO,
      nombreHistorico: 'Polo Everyday · Hombre',
      skuHistorico: 'POLO-001',
      precioUnitarioHistorico: 59.9,
      cantidad: 2,
    });

    const [sql, valores] = client.query.mock.calls[0];
    expect(sql).toContain('precio_unitario_historico');
    expect(valores).toEqual([PEDIDO_ID, PRODUCTO, 'Polo Everyday · Hombre', 'POLO-001', 59.9, 2]);
  });
});

describe('pedidoRepository.deducirStock (atómica, §4 de guidelines)', () => {
  it('devuelve el stock resultante cuando hay existencias', async () => {
    client.query.mockResolvedValueOnce({ rows: [{ stock_actual: 8 }] });

    const stock = await pedidoRepository.deducirStock(client, PRODUCTO, 2);

    const [sql, valores] = client.query.mock.calls[0];
    expect(sql).toContain('stock_actual >= $2');
    expect(valores).toEqual([PRODUCTO, 2]);
    expect(stock).toBe(8);
  });

  it('devuelve null si el UPDATE condicional no afecta filas (sin stock)', async () => {
    client.query.mockResolvedValueOnce({ rows: [] });
    expect(await pedidoRepository.deducirStock(client, PRODUCTO, 5)).toBeNull();
  });
});

describe('pedidoRepository.marcarPagado (HU019 CA02)', () => {
  it('actualiza estado PAGADO con la referencia de la pasarela', async () => {
    client.query.mockResolvedValueOnce({ rows: [] });

    await pedidoRepository.marcarPagado(client, PEDIDO_ID, 'chr_test_1');

    const [sql, valores] = client.query.mock.calls[0];
    expect(sql).toContain("'PAGADO'");
    expect(sql).toContain('referencia_pago');
    expect(valores).toEqual([PEDIDO_ID, 'chr_test_1']);
  });
});

describe('pedidoRepository.limpiarCarrito / obtenerPreciosStock', () => {
  it('limpia los items del carrito del cliente registrado', async () => {
    client.query.mockResolvedValueOnce({ rows: [] });
    await pedidoRepository.limpiarCarrito(client, 'carrito-1');
    expect(client.query).toHaveBeenCalledWith('DELETE FROM carrito_items WHERE carrito_id = $1', ['carrito-1']);
  });

  it('consulta precios y stock de los SKUs activos (validación de invitado)', async () => {
    const fila = { producto_id: PRODUCTO, precio_unitario: 59.9, stock: 10 };
    poolMock.query.mockResolvedValueOnce({ rows: [fila] });

    const filas = await pedidoRepository.obtenerPreciosStock([PRODUCTO]);

    const [sql, valores] = poolMock.query.mock.calls[0];
    expect(sql).toContain('p.activo = TRUE');
    expect(valores[0]).toEqual([PRODUCTO]);
    expect(filas).toEqual([fila]);
  });
});
