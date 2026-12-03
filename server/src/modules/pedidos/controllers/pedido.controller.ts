import { Request, Response } from 'express';
import { crearPedidoSchema, seguimientoSchema, cambiarEstadoSchema, listarPedidosQuerySchema, webhookPasarelaSchema } from '../schemas/pedido.schemas';
import { pedidoService, pedidoConsultaService } from '../services/pedido.service';
import { webhookService } from '../services/webhook.service';
import {
  CarritoVacioError,
  ItemsRequeridosError,
  MotivoRequeridoError,
  PedidoNoEncontradoError,
  ProductoInvalidoError,
  StockInsuficienteError,
  TransicionInvalidaError,
} from '../services/pedido.errors';
import { PasarelaRechazadaError } from '../services/culqi.service';
import { ApiFailure } from '../../../shared/types/api.types';

function validationError(details: unknown): ApiFailure {
  return {
    success: false,
    error: { code: 'VALIDATION_ERROR', message: 'Datos de entrada inválidos', details },
  };
}

function internalError(): ApiFailure {
  return {
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor', details: null },
  };
}

/** Mapea los errores de dominio del pedido a la respuesta HTTP estándar. */
function errorDeDominio(error: unknown): { status: number; body: ApiFailure } | null {
  if (error instanceof CarritoVacioError) {
    return {
      status: 409,
      body: { success: false, error: { code: 'CARRITO_VACIO', message: error.message, details: null } },
    };
  }
  if (error instanceof StockInsuficienteError) {
    return {
      status: 409,
      body: {
        success: false,
        error: {
          code: 'STOCK_INSUFICIENTE',
          message: error.message,
          details: { producto_id: error.productoId, stock_disponible: error.stockDisponible },
        },
      },
    };
  }
  if (error instanceof ProductoInvalidoError) {
    return {
      status: 409,
      body: {
        success: false,
        error: {
          code: 'PRODUCTO_NO_DISPONIBLE',
          message: error.message,
          details: { producto_id: error.productoId },
        },
      },
    };
  }
  if (error instanceof ItemsRequeridosError) {
    return {
      status: 400,
      body: { success: false, error: { code: 'VALIDATION_ERROR', message: error.message, details: null } },
    };
  }
  if (error instanceof PasarelaRechazadaError) {
    return {
      status: 402,
      body: {
        success: false,
        error: { code: 'PAYMENT_DECLINED', message: error.mensajePasarela, details: null },
      },
    };
  }
  if (error instanceof PedidoNoEncontradoError) {
    return {
      status: 404,
      body: { success: false, error: { code: 'PEDIDO_NO_ENCONTRADO', message: error.message, details: null } },
    };
  }
  if (error instanceof TransicionInvalidaError) {
    return {
      status: 409,
      body: {
        success: false,
        error: {
          code: 'TRANSICION_INVALIDA',
          message: error.message,
          details: { desde: error.desde, hacia: error.hacia },
        },
      },
    };
  }
  if (error instanceof MotivoRequeridoError) {
    return {
      status: 400,
      body: { success: false, error: { code: 'MOTIVO_REQUERIDO', message: error.message, details: null } },
    };
  }
  return null;
}

export const pedidoController = {
  /** POST /api/v1/pedidos — checkout dual: funciona con o sin sesión (HU014). */
  async crear(req: Request, res: Response): Promise<void> {
    try {
      const parsed = crearPedidoSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(validationError(parsed.error.flatten().fieldErrors));
        return;
      }
      // Checkout dual: con sesión usa el carrito del servidor; sin sesión es invitado.
      const usuarioId = req.user?.id_usuario ?? null;
      const resultado = await pedidoService.crear(usuarioId, parsed.data);
      res.status(201).json({
        success: true,
        message: 'Pedido confirmado',
        data: resultado,
      });
    } catch (error) {
      const mapped = errorDeDominio(error);
      if (mapped) {
        res.status(mapped.status).json(mapped.body);
        return;
      }
      console.error('[PedidoController] crear error:', error);
      res.status(500).json(internalError());
    }
  },

  /** POST /pedidos/seguimiento — público: código + correo (HU022 CA01). */
  async seguimiento(req: Request, res: Response): Promise<void> {
    try {
      const parsed = seguimientoSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(validationError(parsed.error.flatten().fieldErrors));
        return;
      }
      const result = await pedidoConsultaService.seguimiento(
        parsed.data.codigo,
        parsed.data.email
      );
      res.status(200).json(result);
    } catch (error) {
      const mapped = errorDeDominio(error);
      if (mapped) {
        res.status(mapped.status).json(mapped.body);
        return;
      }
      console.error('[PedidoController] seguimiento error:', error);
      res.status(500).json(internalError());
    }
  },

  /** POST /pedidos/webhook — público: respaldo de confirmación de la pasarela (HU019 CA05). */
  async webhookPasarela(req: Request, res: Response): Promise<void> {
    try {
      const parsed = webhookPasarelaSchema.safeParse(req.body);
      if (!parsed.success) {
        // Culqi reintenta ante 4xx: un 400 pide reenvío del evento malformado.
        res.status(400).json(validationError(parsed.error.flatten().fieldErrors));
        return;
      }
      const resultado = await webhookService.procesar(parsed.data);
      res.status(200).json({
        success: true,
        message: 'Evento de la pasarela procesado',
        data: resultado,
      });
    } catch (error) {
      console.error('[PedidoController] webhookPasarela error:', error);
      // 500 hace que la pasarela reintente: la conciliación es idempotente.
      res.status(500).json(internalError());
    }
  },

  /** GET /pedidos/mios — pedidos del cliente autenticado. */
  async misPedidos(req: Request, res: Response): Promise<void> {
    try {
      const result = await pedidoConsultaService.misPedidos(req.user!.id_usuario);
      res.status(200).json(result);
    } catch (error) {
      const mapped = errorDeDominio(error);
      if (mapped) {
        res.status(mapped.status).json(mapped.body);
        return;
      }
      console.error('[PedidoController] misPedidos error:', error);
      res.status(500).json(internalError());
    }
  },

  /** GET /pedidos/mios/:pedidoId — detalle del pedido propio. */
  async detalleCliente(req: Request, res: Response): Promise<void> {
    try {
      const pedidoId = (req.params as { pedidoId?: string }).pedidoId ?? '';
      if (!/^[0-9a-f-]{36}$/i.test(pedidoId)) {
        res.status(400).json(validationError({ pedidoId: ['Identificador inválido'] }));
        return;
      }
      const result = await pedidoConsultaService.detalleDeCliente(
        req.user!.id_usuario,
        pedidoId
      );
      res.status(200).json(result);
    } catch (error) {
      const mapped = errorDeDominio(error);
      if (mapped) {
        res.status(mapped.status).json(mapped.body);
        return;
      }
      console.error('[PedidoController] detalleCliente error:', error);
      res.status(500).json(internalError());
    }
  },

  /** GET /pedidos — listado filtrado del backoffice (ADMIN / SUPER_ADMIN). */
  async listarAdmin(req: Request, res: Response): Promise<void> {
    try {
      const parsed = listarPedidosQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json(validationError(parsed.error.flatten().fieldErrors));
        return;
      }
      const result = await pedidoConsultaService.listarAdmin(parsed.data);
      res.status(200).json(result);
    } catch (error) {
      console.error('[PedidoController] listarAdmin error:', error);
      res.status(500).json(internalError());
    }
  },

  /** GET /pedidos/:id — detalle completo para el drawer del backoffice. */
  async detalleAdmin(req: Request, res: Response): Promise<void> {
    try {
      const pedidoId = (req.params as { id?: string }).id ?? '';
      if (!/^[0-9a-f-]{36}$/i.test(pedidoId)) {
        res.status(400).json(validationError({ id: ['Identificador inválido'] }));
        return;
      }
      const result = await pedidoConsultaService.detalleAdmin(pedidoId);
      res.status(200).json(result);
    } catch (error) {
      const mapped = errorDeDominio(error);
      if (mapped) {
        res.status(mapped.status).json(mapped.body);
        return;
      }
      console.error('[PedidoController] detalleAdmin error:', error);
      res.status(500).json(internalError());
    }
  },

  /** PATCH /pedidos/:id/estado — transición en cadena fija (HU022 CA02). */
  async cambiarEstado(req: Request, res: Response): Promise<void> {
    try {
      const pedidoId = (req.params as { id?: string }).id ?? '';
      if (!/^[0-9a-f-]{36}$/i.test(pedidoId)) {
        res.status(400).json(validationError({ id: ['Identificador inválido'] }));
        return;
      }
      const parsed = cambiarEstadoSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(validationError(parsed.error.flatten().fieldErrors));
        return;
      }
      const result = await pedidoConsultaService.cambiarEstado(
        req.user!.id_usuario,
        pedidoId,
        parsed.data.estado,
        parsed.data.motivo ?? null
      );
      res.status(200).json(result);
    } catch (error) {
      const mapped = errorDeDominio(error);
      if (mapped) {
        res.status(mapped.status).json(mapped.body);
        return;
      }
      console.error('[PedidoController] cambiarEstado error:', error);
      res.status(500).json(internalError());
    }
  },
};
