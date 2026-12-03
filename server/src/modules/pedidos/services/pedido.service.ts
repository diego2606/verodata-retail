import { randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import pool from '../../../config/db';
import { calcularEnvioPedido } from '../../../shared/constants/envio';
import type { ApiSuccess } from '../../../shared/types/api.types';
import { carritoRepository, type CarritoItemFila } from '../../carritos/repositories/carrito.repository';
import type { CrearPedidoInput } from '../schemas/pedido.schemas';
import {
  pedidoRepository,
  type ItemPedidoDB,
  type NuevoPedidoDB,
} from '../repositories/pedido.repository';
import { culqiService } from './culqi.service';
import {
  CarritoVacioError,
  ItemsRequeridosError,
  MotivoRequeridoError,
  PedidoNoEncontradoError,
  ProductoInvalidoError,
  StockInsuficienteError,
  TransicionInvalidaError,
} from './pedido.errors';
import {
  correoService,
} from './correo.service';

export interface PedidoConfirmado {
  pedido_id: string;
  codigo: string;
  estado: 'PAGADO';
  total: number;
  metodo_pago: 'TARJETA' | 'YAPE_PLIN';
}

/** Tarjeta de pedido del cliente (HU022). */
export interface PedidoResumenCliente {
  pedido_id: string;
  codigo: string;
  estado: string;
  metodo_pago: string;
  total: number;
  creado_en: string;
  items: Array<{ nombre: string; cantidad: number; precio_unitario: number }>;
}

/** Detalle completo (cliente autenticado dueño, o admin). */
export interface PedidoDetalleCliente {
  codigo: string;
  estado: string;
  metodo_pago: string;
  total: number;
  creado_en: string;
  comprador: {
    tipo_documento: string;
    numero_documento: string;
    nombres: string;
    apellidos: string;
  };
  direccion_envio: string;
  tipo_comprobante: string;
  items: Array<{ nombre: string; sku: string; precio_unitario: number; cantidad: number }>;
  timeline: Array<{ estado: string; creado_en: string; actor: string; motivo: string | null }>;
  referencia_pago: string | null;
}

/** Seguimiento público (invitados, HU022 CA01): sin datos sensibles completos. */
export interface SeguimientoDTO {
  codigo: string;
  estado: string;
  creado_en: string;
  total: number;
  metodo_pago: string;
  comprador_abreviado: string;
  distrito: string;
  items: Array<{ nombre: string; cantidad: number }>;
  timeline: Array<{ estado: string; creado_en: string; motivo: string | null }>;
}

/** Listado del backoffice con paginación. */
export interface PedidosAdminDTO {
  pagina: number;
  total_paginas: number;
  total: number;
  pedidos: Array<{
    pedido_id: string;
    codigo: string;
    estado: string;
    metodo_pago: string;
    total: number;
    creado_en: string;
    comprador: string;
    documento: string;
    email: string | null;
    referencia_pago: string | null;
  }>;
}

/** HU018 CA01: código público único ORD-2026-XXXXX con node:crypto (S2245). */
export function generarCodigoOrden(): string {
  const anio = new Date().getFullYear();
  const sufijo = randomBytes(5).toString('hex').slice(0, 5).toUpperCase();
  return `ORD-${anio}-${sufijo}`;
}

/** HU018 CA02: compone el texto congelado de `direccion_envio`. */
export function componerDireccionEnvio(direccion: CrearPedidoInput['direccion']): string {
  const partes = [direccion.direccion_linea];
  if (direccion.referencia) partes.push(`ref. ${direccion.referencia}`);
  partes.push(direccion.distrito, direccion.provincia, direccion.departamento);
  return partes.join(', ');
}

interface ItemCalculado extends ItemPedidoDB {
  precioUnitario: number;
}

function aItemPedido(fila: {
  producto_id: string;
  nombre: string;
  sku: string;
  precio_unitario: number;
  cantidad: number;
}): ItemCalculado {
  return {
    productoId: fila.producto_id,
    nombreHistorico: fila.nombre,
    skuHistorico: fila.sku,
    precioUnitarioHistorico: fila.precio_unitario,
    precioUnitario: fila.precio_unitario,
    cantidad: fila.cantidad,
  };
}

/** HU018 CA03: los precios se congelan en el segundo exacto de la compra. */
export function calcularMonto(items: Array<{ precioUnitario: number; cantidad: number }>): {
  subtotal: number;
  envio: number;
  total: number;
} {
  // S6959: reduce con valor inicial explícito.
  const subtotal = items.reduce((suma, item) => suma + item.precioUnitario * item.cantidad, 0);
  const subtotalRedondeado = Number(subtotal.toFixed(2));
  const envio = calcularEnvioPedido(subtotalRedondeado);
  return {
    subtotal: subtotalRedondeado,
    envio,
    total: Number((subtotalRedondeado + envio).toFixed(2)),
  };
}

/** Valida los ítems del carrito anónimo contra precios y stock vigentes. */
async function resolverItemsInvitado(
  items: CrearPedidoInput['items']
): Promise<ItemCalculado[]> {
  if (!items || items.length === 0) throw new ItemsRequeridosError();

  const ids = items.map((item) => item.producto_id);
  // S6959: reduce con valor inicial — consolida duplicados del localStorage.
  const cantidades = items.reduce<Map<string, number>>((acumulados, item) => {
    acumulados.set(item.producto_id, (acumulados.get(item.producto_id) ?? 0) + item.cantidad);
    return acumulados;
  }, new Map<string, number>());

  const disponibles = await pedidoRepository.obtenerPreciosStock(ids);
  const porId = new Map(disponibles.map((fila) => [fila.producto_id, fila]));

  const resueltos: ItemCalculado[] = [];
  for (const [productoId, cantidad] of cantidades) {
    const fila = porId.get(productoId);
    if (!fila) throw new ProductoInvalidoError(productoId);
    if (cantidad > fila.stock) {
      throw new StockInsuficienteError(productoId, fila.stock);
    }
    resueltos.push(aItemPedido({ ...fila, cantidad }));
  }
  return resueltos;
}

function aNuevoPedidoDB(
  input: CrearPedidoInput,
  usuarioId: string | null,
  total: number,
  codigo: string
): NuevoPedidoDB {
  return {
    usuarioId,
    esInvitado: usuarioId === null,
    tipoDocumentoComprador: input.tipo_documento,
    numeroDocumentoComprador: input.numero_documento,
    nombresComprador: input.nombres,
    apellidosComprador: input.apellidos,
    emailComprador: input.email,
    telefonoComprador: input.telefono,
    direccionEnvio: componerDireccionEnvio(input.direccion),
    tipoComprobante: input.tipo_comprobante,
    rucFactura: input.tipo_comprobante === 'FACTURA' ? (input.ruc_factura ?? null) : null,
    razonSocialFactura: input.tipo_comprobante === 'FACTURA' ? (input.razon_social_factura ?? null) : null,
    total,
    metodoPago: input.metodo_pago,
    codigo,
  };
}

async function itemsDelCarritoServidor(usuarioId: string): Promise<ItemCalculado[]> {
  const carritoId = await carritoRepository.obtenerOCrearId(usuarioId);
  const filas: CarritoItemFila[] = await carritoRepository.listarItems(carritoId);
  if (filas.length === 0) throw new CarritoVacioError();
  return filas.map((fila) =>
    aItemPedido({
      producto_id: fila.producto_id,
      nombre: fila.nombre,
      sku: fila.sku,
      precio_unitario: fila.precio_unitario,
      cantidad: fila.cantidad,
    })
  );
}

export const pedidoService = {
  /**
   * HU018/HU019: transacción ACID única que (1) inserta el pedido con snapshot,
   * (2) congela los ítems con precio histórico, (3) deduce stock atómicamente,
   * (4) cobra con la pasarela y, si aprueba, marca PAGADO y limpia el carrito.
   * Si la pasarela rechaza o el stock falla: ROLLBACK completo, sin pedido.
   */
  async crear(usuarioId: string | null, input: CrearPedidoInput): Promise<PedidoConfirmado> {
    const items =
      usuarioId !== null
        ? await itemsDelCarritoServidor(usuarioId)
        : await resolverItemsInvitado(input.items);

    const { subtotal, envio, total } = calcularMonto(items);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const carritoId = usuarioId !== null ? await carritoRepository.obtenerOCrearId(usuarioId) : null;
      let pedidoId = '';
      let codigo = generarCodigoOrden();
      // Colisión improbable del código aleatorio: reintenta con uno nuevo.
      for (let intento = 0; intento < 3; intento++) {
        try {
          pedidoId = await pedidoRepository.insertarPedido(
            client,
            aNuevoPedidoDB(input, usuarioId, total, codigo)
          );
          break;
        } catch (error) {
          const pgCode = (error as { code?: string }).code;
          if (pgCode === '23505' && intento < 2) {
            codigo = generarCodigoOrden(); // unique_violation: nuevo código y reintento
            continue;
          }
          throw error;
        }
      }

      for (const item of items) {
        await pedidoRepository.insertarItemPedido(client, pedidoId, item);
        const stockResultante = await pedidoRepository.deducirStock(
          client,
          item.productoId,
          item.cantidad
        );
        if (stockResultante === null) {
          throw new StockInsuficienteError(item.productoId, 0);
        }
        // HU023 CA03: la venta queda en el kardex con referencia al pedido.
        await pedidoRepository.registrarSalidaVenta(
          client,
          item.productoId,
          item.cantidad,
          stockResultante,
          pedidoId
        );
      }

      // El cobro ocurre dentro de la transacción: si la pasarela rechaza, todo
      // (pedido + deducción de stock) se revierte y no queda orden colgada.
      // HU019 CA05: el código de la orden viaja en la descripción del cargo —
      // es la llave que usa el webhook para conciliar el pago con el pedido.
      const cargo = await culqiService.crearCargo({
        token: input.token_pago,
        montoSoles: total,
        email: input.email,
        descripcion: `VeroData Retail ${codigo} · ${input.metodo_pago === 'TARJETA' ? 'Tarjeta' : 'Yape'} · ${items.length} productos`,
      });

      await pedidoRepository.marcarPagado(client, pedidoId, cargo.idTransaccion ?? '');
      // HU022: traza inicial de estados (alta + pago por pasarela, sin actor humano).
      await pedidoRepository.registrarEstado(client, pedidoId, 'PENDIENTE', usuarioId, null);
      await pedidoRepository.registrarEstado(client, pedidoId, 'PAGADO', null, null);

      if (carritoId) await pedidoRepository.limpiarCarrito(client, carritoId);

      await client.query('COMMIT');

      return {
        pedido_id: pedidoId,
        codigo,
        estado: 'PAGADO',
        total,
        metodo_pago: input.metodo_pago,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  /* ─── HU022: trazabilidad y consulta (módulo pedidoConsultaService) ─────── */
};

/** Cadena fija de estados (decisión de negocio 2). */
const SIGUIENTES: Record<string, string[]> = {
  PENDIENTE: ['PAGADO', 'CANCELADO'],
  PAGADO: ['EN_CAMINO', 'CANCELADO'],
  EN_CAMINO: ['ENTREGADO'],
  ENTREGADO: [],
  CANCELADO: [],
};

/** Arma la timeline desde el historial (HU022: quién y cuándo). */
async function timelineDe(
  pedidoId: string
): Promise<Array<{ estado: string; creado_en: string; actor: string; motivo: string | null }>> {
  const filas = await pedidoRepository.listarEstados(pedidoId);
  return filas.map((fila) => ({
    estado: fila.estado,
    creado_en: fila.creado_en.toISOString(),
    actor: fila.usuario_email ?? 'Sistema / pasarela',
    motivo: fila.motivo,
  }));
}

/** Extrae el distrito del texto congelado de direccion_envio. */
export function extraerDistrito(direccionEnvio: string): string {
  const partes = direccionEnvio.split(', ');
  return partes.length >= 3 ? partes[partes.length - 3] : direccionEnvio;
}

export const pedidoConsultaService = {
  /** Pedidos del cliente autenticado (tarjetas de "Mis pedidos"). */
  async misPedidos(usuarioId: string): Promise<ApiSuccess<PedidoResumenCliente[]>> {
    const filas = await pedidoRepository.listarPorUsuario(usuarioId, 50);
    const pedidos: PedidoResumenCliente[] = [];
    for (const fila of filas) {
      const items = await pedidoRepository.listarItemsDePedido(fila.id);
      pedidos.push({
        pedido_id: fila.id,
        codigo: fila.codigo,
        estado: fila.estado,
        metodo_pago: fila.metodo_pago,
        total: fila.total,
        creado_en: fila.creado_en.toISOString(),
        items: items.map((item) => ({
          nombre: item.nombre,
          cantidad: item.cantidad,
          precio_unitario: item.precio_unitario,
        })),
      });
    }
    return { success: true, message: 'Pedidos consultados', data: pedidos };
  },

  /** Detalle del pedido para el cliente dueño (valida propiedad). */
  async detalleDeCliente(
    usuarioId: string,
    pedidoId: string
  ): Promise<ApiSuccess<PedidoDetalleCliente>> {
    const filas = await pedidoRepository.listarPorUsuario(usuarioId, 50);
    const propio = filas.find((fila) => fila.id === pedidoId);
    if (!propio) throw new PedidoNoEncontradoError();

    const detalle = await pedidoRepository.obtenerPorId(pedidoId);
    if (!detalle) throw new PedidoNoEncontradoError();
    const items = await pedidoRepository.listarItemsDePedido(pedidoId);

    return {
      success: true,
      message: 'Pedido consultado',
      data: {
        codigo: detalle.codigo,
        estado: detalle.estado,
        metodo_pago: detalle.metodo_pago,
        total: detalle.total,
        creado_en: detalle.creado_en.toISOString(),
        comprador: {
          tipo_documento: detalle.tipo_documento_comprador,
          numero_documento: detalle.numero_documento_comprador,
          nombres: detalle.nombres_comprador,
          apellidos: detalle.apellidos_comprador,
        },
        direccion_envio: detalle.direccion_envio,
        tipo_comprobante: detalle.tipo_comprobante,
        items: items.map((item) => ({
          nombre: item.nombre,
          sku: item.sku,
          precio_unitario: item.precio_unitario,
          cantidad: item.cantidad,
        })),
        timeline: await timelineDe(pedidoId),
        referencia_pago: detalle.referencia_pago,
      },
    };
  },

  /** HU022 CA01: seguimiento público de invitados por código + correo. */
  async seguimiento(codigo: string, email: string): Promise<ApiSuccess<SeguimientoDTO>> {
    const fila = await pedidoRepository.obtenerPorCodigoYEmail(codigo, email);
    if (!fila) throw new PedidoNoEncontradoError();
    const items = await pedidoRepository.listarItemsDePedido(fila.id);

    const nombres = fila.nombres_comprador.split(' ')[0] ?? '';
    const apellidos = (fila.nombres_comprador.split(' ').slice(1).join(' ') || '').trim();

    return {
      success: true,
      message: 'Pedido encontrado',
      data: {
        codigo: fila.codigo,
        estado: fila.estado,
        creado_en: fila.creado_en.toISOString(),
        total: fila.total,
        metodo_pago: fila.metodo_pago,
        comprador_abreviado: `${nombres} ${apellidos.charAt(0)}.`.trim(),
        distrito: extraerDistrito(fila.direccion_envio),
        items: items.map((item) => ({ nombre: item.nombre, cantidad: item.cantidad })),
        timeline: (await timelineDe(fila.id)).map((t) => ({
          estado: t.estado,
          creado_en: t.creado_en,
          motivo: t.motivo,
        })),
      },
    };
  },

  /** Listado filtrado del backoffice (ADMIN / SUPER_ADMIN). */
  async listarAdmin(filtros: {
    busqueda: string;
    estado: string;
    metodo: string;
    pagina: number;
    limite: number;
  }): Promise<ApiSuccess<PedidosAdminDTO>> {
    const { filas, total } = await pedidoRepository.listarAdmin(filtros);
    return {
      success: true,
      message: 'Pedidos consultados',
      data: {
        pagina: filtros.pagina,
        total_paginas: Math.max(1, Math.ceil(total / filtros.limite)),
        total,
        pedidos: filas.map((fila) => ({
          pedido_id: fila.id,
          codigo: fila.codigo,
          estado: fila.estado,
          metodo_pago: fila.metodo_pago,
          total: fila.total,
          creado_en: fila.creado_en.toISOString(),
          comprador: `${fila.nombres_comprador} ${fila.apellidos_comprador}`.trim(),
          documento: fila.numero_documento_comprador,
          email: fila.email_comprador,
          referencia_pago: fila.referencia_pago,
        })),
      },
    };
  },

  /** Detalle completo para el drawer del backoffice. */
  async detalleAdmin(pedidoId: string): Promise<ApiSuccess<PedidoDetalleCliente>> {
    const detalle = await pedidoRepository.obtenerPorId(pedidoId);
    if (!detalle) throw new PedidoNoEncontradoError();
    const items = await pedidoRepository.listarItemsDePedido(pedidoId);

    return {
      success: true,
      message: 'Pedido consultado',
      data: {
        codigo: detalle.codigo,
        estado: detalle.estado,
        metodo_pago: detalle.metodo_pago,
        total: detalle.total,
        creado_en: detalle.creado_en.toISOString(),
        comprador: {
          tipo_documento: detalle.tipo_documento_comprador,
          numero_documento: detalle.numero_documento_comprador,
          nombres: detalle.nombres_comprador,
          apellidos: detalle.apellidos_comprador,
        },
        direccion_envio: detalle.direccion_envio,
        tipo_comprobante: detalle.tipo_comprobante,
        items: items.map((item) => ({
          nombre: item.nombre,
          sku: item.sku,
          precio_unitario: item.precio_unitario,
          cantidad: item.cantidad,
        })),
        timeline: await timelineDe(pedidoId),
        referencia_pago: detalle.referencia_pago,
      },
    };
  },

  /**
   * HU022 CA02/CA03: transición de estado en cadena fija + CANCELADO con
   * motivo obligatorio. Registra la traza con el admin autor y notifica.
   */
  async cambiarEstado(
    actorUsuarioId: string,
    pedidoId: string,
    nuevoEstado: string,
    motivo: string | null
  ): Promise<ApiSuccess<{ codigo: string; estado: string }>> {
    const detalle = await pedidoRepository.obtenerPorId(pedidoId);
    if (!detalle) throw new PedidoNoEncontradoError();

    const permitidos = SIGUIENTES[detalle.estado] ?? [];
    if (!permitidos.includes(nuevoEstado)) {
      throw new TransicionInvalidaError(detalle.estado, nuevoEstado);
    }
    if (nuevoEstado === 'CANCELADO' && (!motivo || motivo.trim().length < 10)) {
      throw new MotivoRequeridoError();
    }

    // HU022 CA03: la cancelación restituye el stock y registra el kardex en una
    // única transacción (el servicio ya validó motivo y transición; el repositorio
    // re-valida bajo FOR UPDATE para descartar carreras entre dos cancelaciones).
    if (nuevoEstado === 'CANCELADO') {
      const resultado = await pedidoRepository.cancelarYRestituir(
        pedidoId,
        actorUsuarioId,
        motivo!.trim()
      );
      if (!resultado) {
        throw new TransicionInvalidaError(detalle.estado, nuevoEstado);
      }

      // Decisión de negocio 5: correo al cliente por cada cambio de estado.
      if (detalle.email_comprador) {
        await correoService.notificarCambioEstado({
          email: detalle.email_comprador,
          codigo: detalle.codigo,
          estado: 'CANCELADO',
        });
      }

      return {
        success: true,
        message: `Pedido cancelado y stock restituido (${resultado.unidades_restituidas} unidad(es) de vuelta al inventario)`,
        data: { codigo: resultado.codigo, estado: 'CANCELADO' },
      };
    }

    await pedidoRepository.actualizarEstado(pedidoId, nuevoEstado);
    await pedidoRepository.registrarEstadoFuera(
      pedidoId,
      nuevoEstado,
      actorUsuarioId,
      nuevoEstado === 'CANCELADO' ? motivo?.trim() ?? null : null
    );

    // Decisión de negocio 5: correo al cliente por cada cambio de estado.
    if (detalle.email_comprador) {
      await correoService.notificarCambioEstado({
        email: detalle.email_comprador,
        codigo: detalle.codigo,
        estado: nuevoEstado,
      });
    }

    return {
      success: true,
      message: `Pedido actualizado a ${nuevoEstado}`,
      data: { codigo: detalle.codigo, estado: nuevoEstado },
    };
  },
};
