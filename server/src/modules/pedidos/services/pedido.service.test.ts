import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  pedidoService,
  generarCodigoOrden,
  componerDireccionEnvio,
  calcularMonto,
} from './pedido.service';
import { carritoRepository } from '../../carritos/repositories/carrito.repository';
import { pedidoRepository } from '../repositories/pedido.repository';
import { culqiService } from './culqi.service';
import { correoService } from './correo.service';
import { pedidoConsultaService } from './pedido.service';
import {
  CarritoVacioError,
  MotivoRequeridoError,
  PedidoNoEncontradoError,
  StockInsuficienteError,
  TransicionInvalidaError,
  ProductoInvalidoError,
} from './pedido.errors';
import { PasarelaRechazadaError } from './culqi.service';
import type { Mock } from 'vitest';

vi.mock('../../carritos/repositories/carrito.repository', () => ({
  carritoRepository: {
    obtenerOCrearId: vi.fn(),
    listarItems: vi.fn(),
  },
}));

vi.mock('../repositories/pedido.repository', () => ({
  pedidoRepository: {
    insertarPedido: vi.fn(),
    insertarItemPedido: vi.fn(),
    deducirStock: vi.fn(),
    registrarSalidaVenta: vi.fn(),
    marcarPagado: vi.fn(),
    limpiarCarrito: vi.fn(),
    obtenerPreciosStock: vi.fn(),
    registrarEstado: vi.fn(),
    registrarEstadoFuera: vi.fn(),
    actualizarEstado: vi.fn(),
    cancelarYRestituir: vi.fn(),
    listarEstados: vi.fn(),
    listarItemsDePedido: vi.fn(),
    listarPorUsuario: vi.fn(),
    obtenerPorCodigoYEmail: vi.fn(),
    listarAdmin: vi.fn(),
    obtenerPorId: vi.fn(),
  },
}));

vi.mock('./culqi.service', () => ({
  culqiService: { crearCargo: vi.fn() },
  PasarelaRechazadaError: class PasarelaRechazadaError extends Error {},
}));

vi.mock('./correo.service', () => ({
  correoService: { notificarCambioEstado: vi.fn() },
}));

vi.mock('../../../config/db', () => ({
  default: {
    connect: vi.fn(),
  },
}));

import pool from '../../../config/db';

const carritoMock = carritoRepository as unknown as Record<string, Mock>;
const repoMock = pedidoRepository as unknown as Record<string, Mock>;
const culqiMock = culqiService as unknown as Record<string, Mock>;

const USUARIO = '11111111-1111-1111-1111-111111111111';
const PRODUCTO = '22222222-2222-2222-2222-222222222222';

const clientMock = {
  query: vi.fn(),
  release: vi.fn(),
};

const INPUT_BASE = {
  tipo_documento: 'DNI' as const,
  numero_documento: '12345678',
  nombres: 'Ana',
  apellidos: 'García Quispe',
  email: 'ana.garcia@email.com',
  telefono: '987654321',
  direccion: {
    departamento: 'Lima',
    provincia: 'Lima',
    distrito: 'Miraflores',
    direccion_linea: 'Av. José Larco 123, dep. 402',
  },
  tipo_comprobante: 'BOLETA' as const,
  metodo_pago: 'TARJETA' as const,
  token_pago: 'tkn_test_12345678',
};

const ITEM = {
  producto_id: PRODUCTO,
  nombre: 'Polo Everyday · Hombre',
  sku: 'POLO-001',
  precio_unitario: 59.9,
  cantidad: 2,
};

beforeEach(() => {
  vi.clearAllMocks();
  (pool.connect as unknown as Mock).mockResolvedValue(clientMock);
  clientMock.query.mockResolvedValue({ rows: [], rowCount: 1 });
  carritoMock.obtenerOCrearId.mockResolvedValue('carrito-1');
  carritoMock.listarItems.mockResolvedValue([
    {
      producto_id: PRODUCTO,
      sku: 'POLO-001',
      nombre: 'Polo Everyday · Hombre',
      modelo: null,
      atributos: {},
      imagen_url: null,
      precio_regular: 99.9,
      precio_oferta: 59.9,
      precio_unitario: 59.9,
      cantidad: 2,
      stock: 10,
    },
  ]);
  repoMock.insertarPedido.mockResolvedValue('pedido-1');
  repoMock.deducirStock.mockResolvedValue(8);
  repoMock.obtenerPreciosStock.mockResolvedValue([
    {
      producto_id: PRODUCTO,
      nombre: 'Polo Everyday · Hombre',
      sku: 'POLO-001',
      precio_regular: 99.9,
      precio_oferta: 59.9,
      precio_unitario: 59.9,
      stock: 10,
    },
  ]);
  culqiMock.crearCargo.mockResolvedValue({ aprobado: true, idTransaccion: 'chr_test_1', mensaje: 'Pago aprobado' });
});

describe('generarCodigoOrden (HU018 CA01)', () => {
  it('genera el formato ORD-2026-XXXXX con node:crypto (no Math.random)', () => {
    const codigo = generarCodigoOrden();
    expect(codigo).toMatch(/^ORD-\d{4}-[0-9A-F]{5}$/);
    expect(generarCodigoOrden()).not.toBe(codigo);
  });
});

describe('componerDireccionEnvio (HU018 CA02: snapshot de envío)', () => {
  it('compone línea + referencia + distrito + provincia + departamento', () => {
    expect(
      componerDireccionEnvio({
        departamento: 'Lima',
        provincia: 'Lima',
        distrito: 'Miraflores',
        direccion_linea: 'Av. José Larco 123, dep. 402',
        referencia: 'Frente al parque',
      })
    ).toBe('Av. José Larco 123, dep. 402, ref. Frente al parque, Miraflores, Lima, Lima');
  });
});

describe('calcularMonto (HU020 CA03 + snapshot HU018)', () => {
  it('suma subtotal y aplica GRATIS sobre S/ 99', () => {
    expect(calcularMonto([{ precioUnitario: 59.9, cantidad: 2 }])).toEqual({
      subtotal: 119.8,
      envio: 0,
      total: 119.8,
    });
  });

  it('aplica envío plano debajo del umbral', () => {
    expect(calcularMonto([{ precioUnitario: 49.9, cantidad: 1 }])).toEqual({
      subtotal: 49.9,
      envio: 9.9,
      total: 59.8,
    });
  });

  it('aplica envío GRATIS sobre S/ 99', () => {
    expect(calcularMonto([{ precioUnitario: 149.9, cantidad: 1 }])).toEqual({
      subtotal: 149.9,
      envio: 0,
      total: 149.9,
    });
  });
});

describe('pedidoConsultaService (HU022)', () => {
  const PEDIDO_ID = '55555555-5555-5555-5555-555555555555';
  const CORREO_MOCK = correoService as unknown as Record<string, Mock>;

  const FILA = {
    id: PEDIDO_ID,
    codigo: 'ORD-2026-A98CE',
    estado: 'PAGADO',
    metodo_pago: 'TARJETA',
    total: 360,
    creado_en: new Date('2026-11-19T00:00:00Z'),
    actualizado_en: new Date('2026-11-19T00:00:00Z'),
  };

  const ITEM = { nombre: 'CARTERA', sku: 'CAR-AZU', precio_unitario: 180, cantidad: 2 };
  const ESTADO_FILA = { estado: 'PAGADO', usuario_email: null, motivo: null, creado_en: new Date() };

  beforeEach(() => {
    repoMock.listarPorUsuario.mockResolvedValue([FILA]);
    repoMock.listarItemsDePedido.mockResolvedValue([ITEM]);
    repoMock.listarEstados.mockResolvedValue([ESTADO_FILA]);
    repoMock.obtenerPorId.mockResolvedValue({
      ...FILA,
      tipo_documento_comprador: 'DNI',
      numero_documento_comprador: '87654321',
      nombres_comprador: 'Prueba',
      apellidos_comprador: 'E2E',
      email_comprador: 'zap.prueba@verodata.dev',
      direccion_envio: 'Av. Larco 123, Miraflores, Lima, Lima',
      tipo_comprobante: 'BOLETA',
      ruc_factura: null,
      razon_social_factura: null,
      referencia_pago: 'chr_test_1',
    });
    CORREO_MOCK.notificarCambioEstado.mockResolvedValue(undefined);
  });

  it('misPedidos arma las tarjetas con sus ítems', async () => {
    const result = await pedidoConsultaService.misPedidos(USUARIO);
    expect(result.data[0].codigo).toBe('ORD-2026-A98CE');
    expect(result.data[0].items[0]).toEqual({ nombre: 'CARTERA', cantidad: 2, precio_unitario: 180 });
  });

  it('seguimiento encuentra por código + correo y abrevia al comprador', async () => {
    repoMock.obtenerPorCodigoYEmail.mockResolvedValue({
      ...FILA,
      direccion_envio: 'Av. Larco 123, Miraflores, Lima, Lima',
      nombres_comprador: 'Prueba E2E',
    });
    const result = await pedidoConsultaService.seguimiento('ord-2026-a98ce', 'ZAP@verodata.dev');
    expect(result.data.codigo).toBe('ORD-2026-A98CE');
    expect(result.data.distrito).toBe('Miraflores');
    expect(result.data.comprador_abreviado).toBe('Prueba E.');
    expect(result.data.timeline[0].estado).toBe('PAGADO');
  });

  it('seguimiento falla si el correo no coincide con el código', async () => {
    repoMock.obtenerPorCodigoYEmail.mockResolvedValue(null);
    await expect(
      pedidoConsultaService.seguimiento('ORD-2026-A98CE', 'otro@correo.com')
    ).rejects.toThrow(PedidoNoEncontradoError);
  });

  it('cambiarEstado permite la transición válida, audita y notifica', async () => {
    const result = await pedidoConsultaService.cambiarEstado('admin-1', PEDIDO_ID, 'EN_CAMINO', null);
    expect(repoMock.actualizarEstado).toHaveBeenCalledWith(PEDIDO_ID, 'EN_CAMINO');
    expect(repoMock.registrarEstadoFuera).toHaveBeenCalledWith(PEDIDO_ID, 'EN_CAMINO', 'admin-1', null);
    expect(CORREO_MOCK.notificarCambioEstado).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'zap.prueba@verodata.dev', estado: 'EN_CAMINO' })
    );
    expect(result.data.estado).toBe('EN_CAMINO');
  });

  it('cambiarEstado rechaza saltos fuera de la cadena (PENDIENTE → ENTREGADO)', async () => {
    repoMock.obtenerPorId.mockResolvedValue({ ...FILA, estado: 'PENDIENTE', email_comprador: 'a@b.com' });
    await expect(
      pedidoConsultaService.cambiarEstado('admin-1', PEDIDO_ID, 'ENTREGADO', null)
    ).rejects.toThrow(TransicionInvalidaError);
    expect(repoMock.actualizarEstado).not.toHaveBeenCalled();
  });

  it('cambiarEstado exige motivo de 10+ caracteres para cancelar', async () => {
    await expect(
      pedidoConsultaService.cambiarEstado('admin-1', PEDIDO_ID, 'CANCELADO', 'corto')
    ).rejects.toThrow(MotivoRequeridoError);
  });

  it('cambiarEstado a CANCELADO restituye el stock en una transacción (HU022 CA03)', async () => {
    repoMock.obtenerPorId.mockResolvedValue({ ...FILA, estado: 'PAGADO', email_comprador: 'a@b.com' });
    repoMock.cancelarYRestituir.mockResolvedValue({
      codigo: 'ORD-2026-ZZ01A',
      lineas_restituidas: 2,
      unidades_restituidas: 5,
    });

    const result = await pedidoConsultaService.cambiarEstado(
      'admin-1',
      PEDIDO_ID,
      'CANCELADO',
      'El cliente desistió de la compra'
    );

    expect(repoMock.cancelarYRestituir).toHaveBeenCalledWith(
      PEDIDO_ID,
      'admin-1',
      'El cliente desistió de la compra'
    );
    expect(repoMock.actualizarEstado).not.toHaveBeenCalled();
    expect(CORREO_MOCK.notificarCambioEstado).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'a@b.com', estado: 'CANCELADO' })
    );
    expect(result.message).toContain('stock restituido');
    expect(result.message).toContain('5 unidad(es)');
    expect(result.data.estado).toBe('CANCELADO');
  });

  it('cambiarEstado a CANCELADO falla si el repositorio detecta carrera (ya no es cancelable)', async () => {
    repoMock.obtenerPorId.mockResolvedValue({ ...FILA, estado: 'PAGADO', email_comprador: 'a@b.com' });
    repoMock.cancelarYRestituir.mockResolvedValue(null);
    await expect(
      pedidoConsultaService.cambiarEstado('admin-1', PEDIDO_ID, 'CANCELADO', 'motivo suficientemente largo')
    ).rejects.toThrow(TransicionInvalidaError);
    expect(CORREO_MOCK.notificarCambioEstado).not.toHaveBeenCalled();
  });

  it('cambiarEstado falla si el pedido no existe', async () => {
    repoMock.obtenerPorId.mockResolvedValue(null);
    await expect(
      pedidoConsultaService.cambiarEstado('admin-1', PEDIDO_ID, 'PAGADO', null)
    ).rejects.toThrow(PedidoNoEncontradoError);
  });
});

describe('pedidoService.crear — cliente registrado', () => {
  it('crea el pedido con snapshot, deduce stock, cobra y marca PAGADO', async () => {
    const resultado = await pedidoService.crear(USUARIO, INPUT_BASE);

    // Snapshot del comprador congelado en el INSERT (HU018 CA02)
    const datosInsert = repoMock.insertarPedido.mock.calls[0][1];
    expect(datosInsert.tipoDocumentoComprador).toBe('DNI');
    expect(datosInsert.direccionEnvio).toContain('Miraflores');
    expect(datosInsert.total).toBe(119.8);
    expect(datosInsert.metodoPago).toBe('TARJETA');

    // Ítem con precio histórico congelado (HU018 CA03)
    const itemInsert = repoMock.insertarItemPedido.mock.calls[0][2];
    expect(itemInsert.precioUnitarioHistorico).toBe(59.9);
    expect(itemInsert.nombreHistorico).toBe('Polo Everyday · Hombre');

    // Deducción atómica + cobro
    expect(repoMock.deducirStock).toHaveBeenCalledWith(clientMock, PRODUCTO, 2);
    // HU023 CA03: la venta deja su movimiento de kardex con referencia al pedido.
    expect(repoMock.registrarSalidaVenta).toHaveBeenCalledWith(
      clientMock,
      PRODUCTO,
      2,
      8,
      expect.any(String)
    );
    expect(culqiMock.crearCargo).toHaveBeenCalledWith(
      expect.objectContaining({ montoSoles: 119.8, token: 'tkn_test_12345678' })
    );
    expect(repoMock.marcarPagado).toHaveBeenCalledWith(clientMock, 'pedido-1', 'chr_test_1');

    // Carrito limpiado tras el COMMIT
    expect(repoMock.limpiarCarrito).toHaveBeenCalledWith(clientMock, 'carrito-1');
    expect(clientMock.query).toHaveBeenCalledWith('COMMIT');
    expect(resultado.estado).toBe('PAGADO');
    expect(resultado.codigo).toMatch(/^ORD-\d{4}-[0-9A-F]{5}$/);
  });

  it('lanza CarritoVacioError si el carrito del servidor está vacío', async () => {
    carritoMock.listarItems.mockResolvedValue([]);
    await expect(pedidoService.crear(USUARIO, INPUT_BASE)).rejects.toThrow(CarritoVacioError);
    expect(culqiMock.crearCargo).not.toHaveBeenCalled();
  });

  it('ROLLBACK total si el stock es insuficiente en la deducción', async () => {
    repoMock.deducirStock.mockResolvedValue(null);
    await expect(pedidoService.crear(USUARIO, INPUT_BASE)).rejects.toThrow(StockInsuficienteError);
    expect(clientMock.query).toHaveBeenCalledWith('ROLLBACK');
    expect(repoMock.marcarPagado).not.toHaveBeenCalled();
  });

  it('ROLLBACK y PAYMENT_DECLINED si la pasarela rechaza el cobro', async () => {
    culqiMock.crearCargo.mockRejectedValue(new PasarelaRechazadaError('Tarjeta rechazada'));
    await expect(pedidoService.crear(USUARIO, INPUT_BASE)).rejects.toThrow(PasarelaRechazadaError);
    expect(clientMock.query).toHaveBeenCalledWith('ROLLBACK');
    expect(repoMock.marcarPagado).not.toHaveBeenCalled();
    expect(repoMock.limpiarCarrito).not.toHaveBeenCalled();
  });
});

describe('pedidoService.crear — checkout invitado (HU014 CA03: id_usuario NULL)', () => {
  const INPUT_INVITADO = { ...INPUT_BASE, items: [{ producto_id: PRODUCTO, cantidad: 1 }] };

  it('inserta es_invitado=TRUE sin usuario_id y no toca carritos del servidor', async () => {
    const resultado = await pedidoService.crear(null, INPUT_INVITADO);

    const datosInsert = repoMock.insertarPedido.mock.calls[0][1];
    expect(datosInsert.usuarioId).toBeNull();
    expect(datosInsert.esInvitado).toBe(true);
    expect(repoMock.limpiarCarrito).not.toHaveBeenCalled();
    expect(resultado.estado).toBe('PAGADO');
  });

  it('rechaza si un ítem del carrito anónimo ya no está disponible', async () => {
    repoMock.obtenerPreciosStock.mockResolvedValue([]);
    await expect(pedidoService.crear(null, INPUT_INVITADO)).rejects.toThrow(ProductoInvalidoError);
  });

  it('rechaza si la cantidad excede el stock vigente (CA02)', async () => {
    repoMock.obtenerPreciosStock.mockResolvedValue([
      {
        producto_id: PRODUCTO,
        nombre: 'Polo Everyday · Hombre',
        sku: 'POLO-001',
        precio_regular: 99.9,
        precio_oferta: 59.9,
        precio_unitario: 59.9,
        stock: 0,
      },
    ]);
    await expect(pedidoService.crear(null, INPUT_INVITADO)).rejects.toThrow(StockInsuficienteError);
  });
});
