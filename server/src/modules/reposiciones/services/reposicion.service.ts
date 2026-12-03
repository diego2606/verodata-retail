import { ApiFailure, ApiResponse } from '../../../shared/types/api.types';
import {
  DetallePreparado,
  DetalleReposicionRow,
  LineaRecibida,
  ReposicionRow,
  ResumenRecepcion,
  reposicionRepository,
} from '../repositories/reposicion.repository';
import { proveedorRepository } from '../../proveedores/repositories/proveedor.repository';
import {
  CancelarReposicionInput,
  CrearReposicionInput,
  DevolverReposicionInput,
  FacturaReposicionInput,
  ListarReposicionesQuery,
  RecibirReposicionInput,
} from '../schemas/reposicion.schemas';
import {
  CantidadDevueltaInvalidaError,
  CantidadRecibidaInvalidaError,
  OrdenNoEncontradaError,
  OrdenNoPendienteError,
  ProductoSinInventarioError,
  StockInsuficienteDevolucionError,
} from './reposicion.errors';

/** Tasa de IGV peruana (deuda 1): constante de negocio, no configurable. */
const TASA_IGV = 1.18;

function fallo(code: string, message: string, details: unknown = null): ApiFailure {
  return { success: false, error: { code, message, details } };
}

/** Redondeo a 2 decimales (el dinero nunca se acumula en float sin normalizar). */
function redondear(valor: number): number {
  return Math.round(valor * 100) / 100;
}

function limpiarTexto(valor: string | null | undefined): string | null {
  const t = valor?.trim();
  return t ? t : null;
}

/**
 * Deuda 1: desglose de IGV del costo cotizado por línea.
 * `igv_incluido = TRUE`  → costo_base = costo_unitario / 1.18; igv = resto.
 * `igv_incluido = FALSE` → el precio no lleva IGV desglosable (base = precio).
 */
function desglosarIgv(
  costoUnitario: number,
  igvIncluido: boolean
): { costo_base: number | null; igv: number | null } {
  if (!igvIncluido) return { costo_base: redondear(costoUnitario), igv: null };
  const base = redondear(costoUnitario / TASA_IGV);
  return { costo_base: base, igv: redondear(costoUnitario - base) };
}

export interface OrdenConDetalle extends ReposicionRow {
  detalles: DetalleReposicionRow[];
}

export interface RecepcionResultado extends ResumenRecepcion {
  id: string;
  estado: 'PARCIAL' | 'RECIBIDO';
}

export interface PaginaReposiciones {
  items: ReposicionRow[];
  total: number;
  page: number;
  limit: number;
}

export const reposicionService = {
  /** Historial paginado con el nombre del proveedor (HU036 CA07). */
  async listar(filtros: ListarReposicionesQuery): Promise<ApiResponse<PaginaReposiciones>> {
    const { items, total } = await reposicionRepository.listar(filtros);
    return {
      success: true,
      message: 'Órdenes de reposición obtenidas correctamente',
      data: { items, total, page: filtros.page, limit: filtros.limit },
    };
  },

  /** Detalle completo de una orden (HU036 CA08). */
  async obtener(id: string): Promise<ApiResponse<OrdenConDetalle>> {
    const orden = await reposicionRepository.obtenerPorId(id);
    if (!orden) return fallo('ORDEN_NOT_FOUND', 'La orden de reposición no existe');
    const detalles = await reposicionRepository.listarDetalle(id);
    return { success: true, message: 'Orden obtenida correctamente', data: { ...orden, detalles } };
  },

  /**
   * Crea la orden en estado PENDIENTE calculando los acumulados (HU036 CA02/CA03).
   * El stock NO se altera aquí: eso ocurre solo al confirmar la recepción.
   */
  async crear(
    input: CrearReposicionInput,
    usuarioId: string | null
  ): Promise<ApiResponse<OrdenConDetalle>> {
    const proveedor = await proveedorRepository.obtenerPorId(input.proveedor_id);
    if (!proveedor) {
      return fallo('PROVEEDOR_NOT_FOUND', 'El proveedor seleccionado no existe');
    }

    const faltantes = await reposicionRepository.listarProductosFaltantes(
      input.detalles.map((linea) => linea.producto_id)
    );
    if (faltantes.length > 0) {
      return fallo('PRODUCTO_NOT_FOUND', 'Uno o más productos no existen', { productos: faltantes });
    }

    const detalles: DetallePreparado[] = input.detalles.map((linea) => ({
      producto_id: linea.producto_id,
      costo_unitario: linea.costo_unitario,
      ...desglosarIgv(linea.costo_unitario, input.igv_incluido),
      cantidad_pedida: linea.cantidad_pedida,
    }));
    const costoTotal = redondear(
      detalles.reduce((acc, linea) => acc + linea.costo_unitario * linea.cantidad_pedida, 0)
    );
    const unidadesTotales = detalles.reduce((acc, linea) => acc + linea.cantidad_pedida, 0);

    const id = await reposicionRepository.crear({
      proveedor_id: input.proveedor_id,
      fecha_estimada_arribo: input.fecha_estimada_arribo ?? null,
      notas: limpiarTexto(input.notas),
      igv_incluido: input.igv_incluido,
      costo_total: costoTotal,
      unidades_totales: unidadesTotales,
      usuario_id: usuarioId,
      detalles,
    });

    const creada = await reposicionRepository.obtenerPorId(id);
    if (!creada) return fallo('INTERNAL_ERROR', 'No se pudo recuperar la orden creada');

    return {
      success: true,
      message: `Orden de reposición creada con ${unidadesTotales} unidad(es)`,
      data: { ...creada, detalles: await reposicionRepository.listarDetalle(id) },
    };
  },

  /** Recepción atómica, total o parcial: suma stock y registra kardex (HU036 + deuda 2). */
  async recibir(
    id: string,
    usuarioId: string | null,
    input: RecibirReposicionInput = { lineas: undefined }
  ): Promise<ApiResponse<RecepcionResultado>> {
    try {
      const resumen = await reposicionRepository.recibir(
        id,
        usuarioId,
        input.lineas === undefined ? undefined : input.lineas
      );
      return {
        success: true,
        message:
          resumen.estado === 'RECIBIDO'
            ? `Recepción confirmada: ${resumen.unidades_ingresadas} unidad(es) sumadas al stock de la tienda`
            : `Recepción parcial: ${resumen.unidades_ingresadas} unidad(es); la orden queda PARCIAL`,
        data: { id, ...resumen },
      };
    } catch (error) {
      const mapeado = mapearErrorRecepcion(error);
      if (mapeado) return mapeado;
      throw error;
    }
  },

  /** Deuda 3: devolución de mercadería al proveedor (resta stock + kardex). */
  async devolver(
    id: string,
    usuarioId: string | null,
    input: DevolverReposicionInput
  ): Promise<ApiResponse<RecepcionResultado>> {
    try {
      const lineas: LineaRecibida[] = input.lineas.map((l) => ({
        producto_id: l.producto_id,
        cantidad: l.cantidad,
      }));
      const resumen = await reposicionRepository.devolver(
        id,
        usuarioId,
        lineas,
        input.motivo.trim()
      );
      return {
        success: true,
        message: `Devolución registrada: ${resumen.unidades_ingresadas} unidad(es) restadas del stock`,
        data: { id, ...resumen },
      };
    } catch (error) {
      const mapeado = mapearErrorRecepcion(error);
      if (mapeado) return mapeado;
      if (error instanceof CantidadDevueltaInvalidaError) {
        return fallo(
          'CANTIDAD_DEVUELTA_INVALIDA',
          error.message,
          { producto_id: error.productoId, cantidad_disponible: error.disponible }
        );
      }
      if (error instanceof StockInsuficienteDevolucionError) {
        return fallo(
          'STOCK_INSUFICIENTE_DEVOLUCION',
          error.message,
          { producto_id: error.productoId }
        );
      }
      throw error;
    }
  },

  /** Deuda 4: adjunta o corrige la factura del proveedor. */
  async actualizarFactura(
    id: string,
    input: FacturaReposicionInput
  ): Promise<ApiResponse<ReposicionRow>> {
    const orden = await reposicionRepository.obtenerPorId(id);
    if (!orden) return fallo('ORDEN_NOT_FOUND', 'La orden de reposición no existe');

    const numero = input.factura_numero !== undefined ? limpiarTexto(input.factura_numero) : orden.factura_numero;
    const url = input.factura_url !== undefined ? limpiarTexto(input.factura_url) : orden.factura_url;

    const actualizada = await reposicionRepository.actualizarFactura(id, numero, url);
    if (!actualizada) return fallo('ORDEN_NOT_FOUND', 'La orden de reposición no existe');

    return { success: true, message: 'Factura actualizada correctamente', data: actualizada };
  },

  /** Cancela una orden PENDIENTE sin tocar el stock (HU036 CA09). */
  async cancelar(
    id: string,
    input: CancelarReposicionInput
  ): Promise<ApiResponse<ReposicionRow>> {
    const orden = await reposicionRepository.obtenerPorId(id);
    if (!orden) return fallo('ORDEN_NOT_FOUND', 'La orden de reposición no existe');
    if (orden.estado !== 'PENDIENTE') {
      return fallo(
        'ORDEN_NO_PENDIENTE',
        `La orden está en estado ${orden.estado} y no puede cancelarse`,
        { estado: orden.estado }
      );
    }

    const ok = await reposicionRepository.cancelar(id, limpiarTexto(input.motivo));
    if (!ok) {
      return fallo('ORDEN_NO_PENDIENTE', 'La orden cambió de estado; recarga e inténtalo de nuevo');
    }

    const actualizada = await reposicionRepository.obtenerPorId(id);
    if (!actualizada) return fallo('INTERNAL_ERROR', 'No se pudo recuperar la orden cancelada');
    return { success: true, message: 'Orden cancelada correctamente', data: actualizada };
  },
};

/** Mapea los errores de dominio compartidos entre recibir y devolver. */
function mapearErrorRecepcion(error: unknown): ApiResponse<RecepcionResultado> | null {
  if (error instanceof OrdenNoEncontradaError) {
    return fallo('ORDEN_NOT_FOUND', 'La orden de reposición no existe');
  }
  if (error instanceof OrdenNoPendienteError) {
    return fallo(
      'ORDEN_NO_PENDIENTE',
      `La orden está en estado ${error.estado} y no admite esta operación`,
      { estado: error.estado }
    );
  }
  if (error instanceof ProductoSinInventarioError) {
    return fallo(
      'PRODUCTO_SIN_INVENTARIO',
      'Uno de los productos de la orden no tiene registro de inventario',
      { producto_id: error.productoId }
    );
  }
  if (error instanceof CantidadRecibidaInvalidaError) {
    return fallo(
      'CANTIDAD_RECIBIDA_INVALIDA',
      error.message,
      { producto_id: error.productoId, faltante: error.faltante }
    );
  }
  return null;
}
