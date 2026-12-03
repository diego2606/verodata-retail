import { z } from 'zod';

/** Métodos con pasarela en esta ola (HU019 ajustada): TARJETA y YAPE_PLIN. */
export const METODOS_PASARELA = ['TARJETA', 'YAPE_PLIN'] as const;
export type MetodoPasarela = (typeof METODOS_PASARELA)[number];

const tipoDocumentoSchema = z.enum(['DNI', 'PASAPORTE', 'CARNET_EXTRANJERIA']);

/** Snapshot del comprador que se congela en `pedidos` (HU018 CA02). */
const compradorSnapshotSchema = z.object({
  tipo_documento: tipoDocumentoSchema,
  numero_documento: z.string().trim().min(6).max(20),
  nombres: z.string().trim().min(2).max(100),
  apellidos: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  telefono: z.string().trim().regex(/^9\d{8}$/),
});

/** Dirección estructurada; el service compone el texto de `direccion_envio`. */
export const direccionEnvioSchema = z.object({
  departamento: z.string().trim().min(1).max(100),
  provincia: z.string().trim().min(1).max(100),
  distrito: z.string().trim().min(1).max(100),
  direccion_linea: z.string().trim().min(5).max(200),
  referencia: z.string().trim().max(200).optional(),
});

/** Ítem del carrito anónimo (solo requerido para el checkout de invitado). */
export const itemInvitadoSchema = z.object({
  producto_id: z.string().uuid(),
  cantidad: z.coerce.number().int().min(1).max(99),
});

/** Body de POST /api/v1/pedidos (HU014 + HU018 + HU019). */
export const crearPedidoSchema = compradorSnapshotSchema
  .extend({
    direccion: direccionEnvioSchema,
    tipo_comprobante: z.enum(['BOLETA', 'FACTURA']),
    ruc_factura: z.string().trim().regex(/^\d{11}$/).optional(),
    razon_social_factura: z.string().trim().min(3).max(150).optional(),
    metodo_pago: z.enum(METODOS_PASARELA),
    /** Token generado por el SDK de la pasarela en el frontend (llave pública). */
    token_pago: z.string().trim().min(8, { message: 'Token de pago inválido' }),
    /** Solo para invitados: el carrito vive en localStorage del navegador. */
    items: z.array(itemInvitadoSchema).max(50).optional(),
  })
  .superRefine((datos, ctx) => {
    if (datos.tipo_comprobante !== 'FACTURA') return;
    if (!datos.ruc_factura) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ruc_factura'], message: 'La factura requiere el RUC' });
    }
    if (!datos.razon_social_factura) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['razon_social_factura'],
        message: 'La factura requiere la razón social',
      });
    }
  });

/**
 * Body de POST /pedidos/webhook (HU019 CA05). Culqi no firma sus eventos, así
 * que el esquema es deliberadamente laxo: solo exigimos el puntero `data.id`
 * del cargo; la verificación real se hace re-consultando la API server-side.
 */
export const webhookPasarelaSchema = z
  .object({
    data: z
      .object({
        id: z.string().trim().min(3).max(80),
      })
      .passthrough(),
  })
  .passthrough();

/** Body de POST /pedidos/seguimiento (HU022 CA01). */
export const seguimientoSchema = z.object({
  codigo: z
    .string()
    .trim()
    .min(10, { message: 'Ingresa el código de tu orden' })
    .max(20),
  email: z.string().trim().email({ message: 'Ingresa un correo válido' }).max(150),
});

/** Query de GET /pedidos (backoffice). */
export const listarPedidosQuerySchema = z.object({
  busqueda: z.string().trim().max(60).optional().default(''),
  estado: z
    .enum(['', 'PENDIENTE', 'PAGADO', 'EN_CAMINO', 'ENTREGADO', 'CANCELADO'])
    .optional()
    .default(''),
  metodo: z.enum(['', 'TARJETA', 'YAPE_PLIN']).optional().default(''),
  pagina: z.coerce.number().int().positive().default(1),
  limite: z.coerce.number().int().positive().max(50).default(10),
});

/** Body de PATCH /pedidos/:id/estado (HU022 CA02/CA03). */
export const cambiarEstadoSchema = z.object({
  estado: z.enum(['PAGADO', 'EN_CAMINO', 'ENTREGADO', 'CANCELADO']),
  motivo: z.string().trim().min(10, { message: 'El motivo debe tener al menos 10 caracteres' }).max(500).optional(),
});

export type CrearPedidoInput = z.infer<typeof crearPedidoSchema>;
export type DireccionEnvioInput = z.infer<typeof direccionEnvioSchema>;
export type WebhookPasarelaInput = z.infer<typeof webhookPasarelaSchema>;
