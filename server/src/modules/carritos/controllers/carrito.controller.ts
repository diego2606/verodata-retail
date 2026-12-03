import { Request, Response } from 'express';
import {
  agregarItemSchema,
  actualizarItemSchema,
  productoIdParamSchema,
  fusionarCarritoSchema,
} from '../schemas/carrito.schemas';
import { carritoService } from '../services/carrito.service';
import {
  ProductoNoEncontradoError,
  StockInsuficienteError,
} from '../services/carrito.errors';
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

/** Mapea los errores de dominio a la respuesta HTTP estándar (03-guidelines §3). */
function errorDeDominio(error: unknown): { status: number; body: ApiFailure } | null {
  if (error instanceof ProductoNoEncontradoError) {
    return {
      status: 404,
      body: {
        success: false,
        error: {
          code: 'PRODUCTO_NO_ENCONTRADO',
          message: error.message,
          details: { producto_id: error.productoId },
        },
      },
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
          details: { stock_disponible: error.stockDisponible },
        },
      },
    };
  }
  return null;
}

export const carritoController = {
  async obtener(req: Request, res: Response): Promise<void> {
    try {
      const result = await carritoService.obtener(req.user!.id_usuario);
      res.status(200).json(result);
    } catch (error) {
      const mapped = errorDeDominio(error);
      if (mapped) {
        res.status(mapped.status).json(mapped.body);
        return;
      }
      console.error('[CarritoController] obtener error:', error);
      res.status(500).json(internalError());
    }
  },

  async agregar(req: Request, res: Response): Promise<void> {
    try {
      const parsed = agregarItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(validationError(parsed.error.flatten().fieldErrors));
        return;
      }
      const result = await carritoService.agregar(req.user!.id_usuario, parsed.data);
      res.status(200).json(result);
    } catch (error) {
      const mapped = errorDeDominio(error);
      if (mapped) {
        res.status(mapped.status).json(mapped.body);
        return;
      }
      console.error('[CarritoController] agregar error:', error);
      res.status(500).json(internalError());
    }
  },

  async actualizarCantidad(req: Request, res: Response): Promise<void> {
    try {
      const params = productoIdParamSchema.safeParse(req.params);
      if (!params.success) {
        res.status(400).json(validationError(params.error.flatten().fieldErrors));
        return;
      }
      const parsed = actualizarItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(validationError(parsed.error.flatten().fieldErrors));
        return;
      }
      const result = await carritoService.actualizarCantidad(
        req.user!.id_usuario,
        params.data.productoId,
        parsed.data
      );
      res.status(200).json(result);
    } catch (error) {
      const mapped = errorDeDominio(error);
      if (mapped) {
        res.status(mapped.status).json(mapped.body);
        return;
      }
      console.error('[CarritoController] actualizarCantidad error:', error);
      res.status(500).json(internalError());
    }
  },

  async eliminar(req: Request, res: Response): Promise<void> {
    try {
      const params = productoIdParamSchema.safeParse(req.params);
      if (!params.success) {
        res.status(400).json(validationError(params.error.flatten().fieldErrors));
        return;
      }
      const result = await carritoService.eliminar(req.user!.id_usuario, params.data.productoId);
      res.status(200).json(result);
    } catch (error) {
      const mapped = errorDeDominio(error);
      if (mapped) {
        res.status(mapped.status).json(mapped.body);
        return;
      }
      console.error('[CarritoController] eliminar error:', error);
      res.status(500).json(internalError());
    }
  },

  async fusionar(req: Request, res: Response): Promise<void> {
    try {
      const parsed = fusionarCarritoSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(validationError(parsed.error.flatten().fieldErrors));
        return;
      }
      const result = await carritoService.fusionar(req.user!.id_usuario, parsed.data);
      res.status(200).json(result);
    } catch (error) {
      const mapped = errorDeDominio(error);
      if (mapped) {
        res.status(mapped.status).json(mapped.body);
        return;
      }
      console.error('[CarritoController] fusionar error:', error);
      res.status(500).json(internalError());
    }
  },
};
