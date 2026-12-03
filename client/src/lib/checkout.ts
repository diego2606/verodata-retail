import { z } from 'zod';

/**
 * Esquemas y reglas del Checkout paso 2 — Entrega (HU014/HU015/HU017).
 * Funciones puras para probar sin render. El formulario usa
 * react-hook-form + zodResolver con `mode: 'onChange'` (validación en vivo).
 */

export const TIPOS_DOCUMENTO = ['DNI', 'PASAPORTE', 'CARNET_EXTRANJERIA'] as const;
export type TipoDocumentoCheckout = (typeof TIPOS_DOCUMENTO)[number];

export const TIPO_COMPROBANTE = ['BOLETA', 'FACTURA'] as const;
export type TipoComprobante = (typeof TIPO_COMPROBANTE)[number];

/** DNI: exactamente 8 dígitos numéricos. */
export const REGEX_DNI = /^\d{8}$/;
/** Pasaporte y Carné de Extranjería: alfanumérico 9–12 (cuantificadores simples). */
export const REGEX_DOCUMENTO_EXTRANJERO = /^[A-Z0-9]{9,12}$/;
/** Celular peruano: 9 dígitos que inicia en 9. */
export const REGEX_CELULAR = /^9\d{8}$/;
/** RUC: 11 dígitos numéricos. */
export const REGEX_RUC = /^\d{11}$/;

/** Valida el número de documento según el tipo elegido (validación en vivo). */
export function errorDocumento(tipo: TipoDocumentoCheckout, valor: string): string | null {
  const limpio = valor.trim().toUpperCase();
  if (tipo === 'DNI') {
    return REGEX_DNI.test(limpio) ? null : 'El DNI debe tener 8 dígitos numéricos';
  }
  return REGEX_DOCUMENTO_EXTRANJERO.test(limpio)
    ? null
    : 'Debe tener entre 9 y 12 caracteres alfanuméricos';
}

const compradorBase = z.object({
  nombres: z.string().trim().min(2, { message: 'Ingresa tus nombres' }).max(100),
  apellidos: z.string().trim().min(2, { message: 'Ingresa tus apellidos' }).max(100),
  tipo_documento: z.enum(TIPOS_DOCUMENTO),
  numero_documento: z.string().trim().min(1, { message: 'Ingresa tu número de documento' }),
  email: z.string().trim().min(1, { message: 'Ingresa tu correo' }).email({ message: 'Ingresa un correo válido' }).max(150),
  telefono: z.string().trim().regex(REGEX_CELULAR, { message: 'Celular de 9 dígitos que inicie en 9' }),
});

/** Regla compartida: el documento debe cumplir el formato de su tipo. */
function validarDocumentoSegunTipo(
  datos: { tipo_documento: TipoDocumentoCheckout; numero_documento: string },
  ctx: z.RefinementCtx
): void {
  const error = errorDocumento(datos.tipo_documento, datos.numero_documento);
  if (error) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['numero_documento'], message: error });
  }
}

export const compradorSchema = compradorBase.superRefine(validarDocumentoSegunTipo);

export type CompradorFormValues = z.infer<typeof compradorSchema>;

export const direccionSchema = z.object({
  departamento: z.string().trim().min(1, { message: 'Selecciona el departamento' }),
  provincia: z.string().trim().min(1, { message: 'Selecciona la provincia' }),
  distrito: z.string().trim().min(1, { message: 'Selecciona el distrito' }),
  direccion_linea: z.string().trim().min(5, { message: 'Ingresa tu dirección completa' }).max(200),
  referencia: z.string().trim().max(200).optional(),
  latitud: z.number().optional(),
  longitud: z.number().optional(),
});

const comprobanteBase = z.object({
  tipo_comprobante: z.enum(TIPO_COMPROBANTE),
  ruc_factura: z.string().trim().optional(),
  razon_social_factura: z.string().trim().optional(),
});

/** Regla compartida: Factura exige RUC (11 dígitos) y razón social. */
function validarFactura(
  datos: { tipo_comprobante: TipoComprobante; ruc_factura?: string; razon_social_factura?: string },
  ctx: z.RefinementCtx
): void {
  if (datos.tipo_comprobante !== 'FACTURA') return;
  const ruc = datos.ruc_factura ?? '';
  if (!REGEX_RUC.test(ruc)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['ruc_factura'],
      message: 'El RUC debe tener 11 dígitos numéricos',
    });
  }
  if ((datos.razon_social_factura ?? '').trim().length < 3) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['razon_social_factura'],
      message: 'Ingresa la razón social',
    });
  }
}

export const comprobanteSchema = comprobanteBase.superRefine(validarFactura);

/** Contrato que llegará al backend en la ola 3 (snapshot HU018). */
export const checkoutEntregaSchema = compradorBase
  .extend(comprobanteBase.shape)
  .extend(direccionSchema.shape)
  .superRefine(validarDocumentoSegunTipo)
  .superRefine(validarFactura);
export type DireccionFormValues = z.infer<typeof direccionSchema>;
export type ComprobanteFormValues = z.infer<typeof comprobanteSchema>;
export type CheckoutEntregaValues = z.infer<typeof checkoutEntregaSchema>;

/** CTAs canónicos del paso 2 (regla anti-bug de etiquetas del brief). */
export const CTA_CHECKOUT = {
  MAPA: 'Seleccionar ubicación en el mapa',
  GUARDAR_DIRECCION: 'Guardar dirección',
  CONTINUAR: 'Continuar con el pago',
  INICIAR_SESION: 'Iniciar sesión',
} as const;
