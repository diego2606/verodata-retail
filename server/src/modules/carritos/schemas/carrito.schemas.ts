import { z } from 'zod';

/** Cantidad máxima por ítem del carrito (constante de negocio). */
export const CANTIDAD_MAXIMA_ITEM = 99;

/** Body de POST /api/v1/carrito/items (HU020 CA01: cantidad > 0). */
export const agregarItemSchema = z.object({
  producto_id: z.string().uuid({ message: 'Identificador de producto inválido' }),
  cantidad: z.coerce
    .number()
    .int({ message: 'La cantidad debe ser un entero' })
    .min(1, { message: 'La cantidad debe ser mayor a 0' })
    .max(CANTIDAD_MAXIMA_ITEM, { message: `La cantidad no puede exceder ${CANTIDAD_MAXIMA_ITEM}` }),
});

/** Body de PATCH /api/v1/carrito/items/:productoId (0 o negativo se rechaza). */
export const actualizarItemSchema = z.object({
  cantidad: z.coerce
    .number()
    .int({ message: 'La cantidad debe ser un entero' })
    .min(1, { message: 'La cantidad debe ser mayor a 0' })
    .max(CANTIDAD_MAXIMA_ITEM, { message: `La cantidad no puede exceder ${CANTIDAD_MAXIMA_ITEM}` }),
});

/** Params de rutas con :productoId. */
export const productoIdParamSchema = z.object({
  productoId: z.string().uuid({ message: 'Identificador de producto inválido' }),
});

/** Body de POST /api/v1/carrito/fusionar (HU021: fusión del carrito anónimo). */
export const fusionarCarritoSchema = z.object({
  items: z
    .array(
      z.object({
        producto_id: z.string().uuid({ message: 'Identificador de producto inválido' }),
        cantidad: z.coerce
          .number()
          .int({ message: 'La cantidad debe ser un entero' })
          .min(1, { message: 'La cantidad debe ser mayor a 0' })
          .max(CANTIDAD_MAXIMA_ITEM, {
            message: `La cantidad no puede exceder ${CANTIDAD_MAXIMA_ITEM}`,
          }),
      })
    )
    .max(50, { message: 'El carrito temporal supera el máximo de ítems' }),
});

export type AgregarItemInput = z.infer<typeof agregarItemSchema>;
export type ActualizarItemInput = z.infer<typeof actualizarItemSchema>;
export type FusionarCarritoInput = z.infer<typeof fusionarCarritoSchema>;
