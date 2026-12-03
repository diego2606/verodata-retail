import { z } from 'zod';

export const ESTADOS_REPOSICION = ['PENDIENTE', 'PARCIAL', 'RECIBIDO', 'CANCELADO'] as const;
export type EstadoReposicion = (typeof ESTADOS_REPOSICION)[number];

/** Máximo de líneas por orden (protege el sistema). */
export const MAX_DETALLES_REPOSICION = 200;

const fechaIsoSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Fecha inválida (formato YYYY-MM-DD)' })
  .nullable()
  .optional();

const detalleSchema = z.object({
  producto_id: z.string().uuid({ message: 'Producto inválido' }),
  costo_unitario: z
    .number()
    .nonnegative({ message: 'El costo no puede ser negativo' })
    .max(1_000_000),
  cantidad_pedida: z
    .number()
    .int()
    .positive({ message: 'La cantidad debe ser mayor a 0' })
    .max(100_000),
});

/**
 * Body de POST /api/v1/reposiciones (HU036 CA02 + deuda IGV).
 * No se envía el estado: la orden nace siempre `PENDIENTE`.
 * `igv_incluido` (deuda 1): TRUE = el proveedor cotizó precios con IGV (18%)
 * incluido y se desglosa costo_base/igv; FALSE = el precio no lleva IGV.
 */
export const crearReposicionSchema = z
  .object({
    proveedor_id: z.string().uuid({ message: 'Selecciona un proveedor' }),
    fecha_estimada_arribo: fechaIsoSchema,
    notas: z.string().trim().max(2000).nullable().optional(),
    igv_incluido: z.boolean().optional().default(true),
    detalles: z
      .array(detalleSchema)
      .min(1, { message: 'Agrega al menos un producto' })
      .max(MAX_DETALLES_REPOSICION),
  })
  .refine(
    (d) => new Set(d.detalles.map((item) => item.producto_id)).size === d.detalles.length,
    { message: 'No repitas el mismo producto en la orden', path: ['detalles'] }
  );

/** Query de GET /api/v1/reposiciones (historial paginado). */
export const listarReposicionesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  estado: z.enum(ESTADOS_REPOSICION).optional(),
  proveedor_id: z.string().uuid({ message: 'Proveedor inválido' }).optional(),
});

/** Body de PATCH /api/v1/reposiciones/:id/cancelar. */
export const cancelarReposicionSchema = z.object({
  motivo: z.string().trim().max(500).nullable().optional(),
});

/**
 * Body de PATCH /api/v1/reposiciones/:id/recibir (deuda 2: recepción parcial).
 * `lineas` opcional: sin él se recibe TODO el faltante (recepción completa).
 * Con él, cada línea recibe hasta `cantidad` unidades del faltante.
 */
export const recibirReposicionSchema = z
  .object({
    lineas: z
      .array(
        z.object({
          producto_id: z.string().uuid({ message: 'Producto inválido' }),
          cantidad: z
            .number()
            .int()
            .positive({ message: 'La cantidad debe ser mayor a 0' })
            .max(100_000),
        })
      )
      .max(MAX_DETALLES_REPOSICION)
      .optional(),
  })
  .refine(
    (d) => new Set(d.lineas?.map((l) => l.producto_id) ?? []).size === (d.lineas?.length ?? 0),
    { message: 'No repitas el mismo producto', path: ['lineas'] }
  );

/** Body de PATCH /api/v1/reposiciones/:id/devolver (deuda 3). */
export const devolverReposicionSchema = z
  .object({
    lineas: z
      .array(
        z.object({
          producto_id: z.string().uuid({ message: 'Producto inválido' }),
          cantidad: z
            .number()
            .int()
            .positive({ message: 'La cantidad debe ser mayor a 0' })
            .max(100_000),
        })
      )
      .min(1, { message: 'Indica al menos una línea a devolver' })
      .max(MAX_DETALLES_REPOSICION),
    motivo: z
      .string()
      .trim()
      .min(10, { message: 'El motivo debe tener al menos 10 caracteres' })
      .max(500),
  })
  .refine(
    (d) => new Set(d.lineas.map((l) => l.producto_id)).size === d.lineas.length,
    { message: 'No repitas el mismo producto', path: ['lineas'] }
  );

/** Body de PATCH /api/v1/reposiciones/:id/factura (deuda 4). */
export const facturaReposicionSchema = z
  .object({
    factura_numero: z.string().trim().max(50).nullable().optional(),
    factura_url: z.string().trim().url({ message: 'URL del documento inválida' }).max(500).nullable().optional(),
  })
  .refine(
    (d) => d.factura_numero !== undefined || d.factura_url !== undefined,
    { message: 'Envía al menos el número o la URL de la factura' }
  );

export const reposicionIdParamSchema = z.object({
  id: z.string().uuid({ message: 'Identificador de orden inválido' }),
});

export type CrearReposicionInput = z.infer<typeof crearReposicionSchema>;
export type ListarReposicionesQuery = z.infer<typeof listarReposicionesQuerySchema>;
export type CancelarReposicionInput = z.infer<typeof cancelarReposicionSchema>;
export type RecibirReposicionInput = z.infer<typeof recibirReposicionSchema>;
export type DevolverReposicionInput = z.infer<typeof devolverReposicionSchema>;
export type FacturaReposicionInput = z.infer<typeof facturaReposicionSchema>;
