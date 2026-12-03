export type EstadoReposicion = 'PENDIENTE' | 'PARCIAL' | 'RECIBIDO' | 'CANCELADO';

export interface ProveedorItem {
  id: string;
  nombre_empresa: string;
  contacto_nombre: string | null;
  telefono: string | null;
  email: string | null;
  categoria_productos: string | null;
  activo: boolean;
  creado_en: string;
  actualizado_en: string;
}

export interface CrearProveedorPayload {
  nombre_empresa: string;
  contacto_nombre?: string | null;
  telefono?: string | null;
  email?: string | null;
  categoria_productos?: string | null;
}

/** Cabecera de una orden de reposición (GET /api/v1/reposiciones). */
export interface ReposicionItem {
  id: string;
  proveedor_id: string;
  proveedor_nombre: string;
  estado: EstadoReposicion;
  fecha_emision: string;
  fecha_estimada_arribo: string | null;
  notas: string | null;
  /** Deuda 1: TRUE = el costo cotizado del proveedor incluye IGV (18%). */
  igv_incluido: boolean;
  /** Deuda 4: factura del proveedor adjunta. */
  factura_numero: string | null;
  factura_url: string | null;
  costo_total: number;
  unidades_totales: number;
  usuario_id: string | null;
  motivo_cancelacion: string | null;
  recibido_en: string | null;
  creado_en: string;
  actualizado_en: string;
}

/** Línea del detalle con los datos del SKU resueltos. */
export interface ReposicionLinea {
  id: string;
  producto_id: string;
  sku: string;
  producto_nombre: string;
  atributos: Record<string, string>;
  costo_unitario: number;
  /** Deuda 1: desglose de IGV del costo (según igv_incluido de la cabecera). */
  costo_base: number | null;
  igv: number | null;
  cantidad_pedida: number;
  subtotal: number;
  /** Deuda 2: recepción parcial por línea. */
  cantidad_recibida: number;
  /** Deuda 3: unidades ya devueltas al proveedor. */
  cantidad_devuelta: number;
}

export interface ReposicionDetalle extends ReposicionItem {
  detalles: ReposicionLinea[];
}

export interface PaginaReposiciones {
  items: ReposicionItem[];
  total: number;
  page: number;
  limit: number;
}

export interface CrearReposicionPayload {
  proveedor_id: string;
  fecha_estimada_arribo?: string | null;
  notas?: string | null;
  /** Deuda 1: el proveedor cotiza con IGV incluido (por defecto sí). */
  igv_incluido?: boolean;
  detalles: Array<{
    producto_id: string;
    costo_unitario: number;
    cantidad_pedida: number;
  }>;
}

/** Body de PATCH /reposiciones/:id/recibir (deuda 2: parcial). */
export interface RecibirReposicionPayload {
  lineas?: Array<{ producto_id: string; cantidad: number }>;
}

/** Body de PATCH /reposiciones/:id/devolver (deuda 3). */
export interface DevolverReposicionPayload {
  lineas: Array<{ producto_id: string; cantidad: number }>;
  motivo: string;
}

/** Body de PATCH /reposiciones/:id/factura (deuda 4). */
export interface FacturaReposicionPayload {
  factura_numero?: string | null;
  factura_url?: string | null;
}

/** Resumen devuelto por PATCH /api/v1/reposiciones/:id/recibir y /devolver. */
export interface RecepcionResultado {
  id: string;
  estado: 'PARCIAL' | 'RECIBIDO';
  lineas_actualizadas: number;
  unidades_ingresadas: number;
}

export interface FiltrosReposiciones {
  page: number;
  limit: number;
  estado?: EstadoReposicion;
  proveedor_id?: string;
}

/**
 * Fila editable del formulario. Los campos numéricos viven como texto para que
 * el input pueda quedar vacío mientras el usuario escribe; se convierten al armar
 * el payload (ver `aNumero` en `totales.ts`).
 */
export interface LineaDraft {
  key: string;
  producto_id: string;
  costo_unitario: string;
  cantidad_pedida: string;
}
