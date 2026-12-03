import { z } from 'zod';

/** Body de PATCH /api/v1/inventory/:productoId (HU010). */
export const ajustarInventarioSchema = z.object({
  // Entero con signo: positivo = ingreso (compra a proveedor), negativo = merma/ajuste.
  ajuste: z
    .number()
    .int({ message: 'El ajuste debe ser un número entero' })
    .refine((value) => value !== 0, { message: 'El ajuste no puede ser 0' }),
  stock_minimo: z
    .number()
    .int()
    .min(0, { message: 'El stock mínimo no puede ser negativo' })
    .optional(),
  // HU023 CA02: motivo del ajuste, queda en el kardex (auditoría).
  motivo: z.string().trim().max(500, { message: 'El motivo no puede exceder 500 caracteres' }).optional(),
});

/** Query de GET /api/v1/inventory/movements (HU023 CA04). */
export const movimientosQuerySchema = z.object({
  producto_id: z.string().uuid({ message: 'Identificador de producto inválido' }).optional(),
  tipo: z.enum(['ENTRADA_REPOSICION', 'SALIDA_VENTA', 'AJUSTE']).optional(),
  desde: z.string().date('La fecha inicial debe tener formato YYYY-MM-DD').optional(),
  hasta: z.string().date('La fecha final debe tener formato YYYY-MM-DD').optional(),
  pagina: z.coerce.number().int().positive().default(1),
  limite: z.coerce.number().int().positive().max(100).default(25),
});

export type MovimientosQuery = z.infer<typeof movimientosQuerySchema>;

export const inventarioProductoParamSchema = z.object({
  productoId: z.string().uuid({ message: 'Identificador de producto inválido' }),
});

export type AjustarInventarioInput = z.infer<typeof ajustarInventarioSchema>;
