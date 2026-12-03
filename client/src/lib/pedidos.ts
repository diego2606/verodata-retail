import { apiClient, type ApiResponse } from './apiClient';

/** Respuesta de POST /api/v1/pedidos (espejo del backend modules/pedidos). */
export interface PedidoConfirmado {
  pedido_id: string;
  codigo: string;
  estado: 'PAGADO' | 'PENDIENTE';
  total: number;
  metodo_pago: 'TARJETA' | 'YAPE_PLIN';
}

/** Ítem del carrito anónimo que acompaña al checkout de invitado (HU014). */
export interface ItemPedidoInvitado {
  producto_id: string;
  cantidad: number;
}

/** Datos del paso 2 (Entrega) que llegan al pago vía sessionStorage. */
export interface DatosEntrega {
  comprador: {
    tipo_documento: 'DNI' | 'PASAPORTE' | 'CARNET_EXTRANJERIA';
    numero_documento: string;
    nombres: string;
    apellidos: string;
    email: string;
    telefono: string;
  };
  direccion: {
    departamento: string;
    provincia: string;
    distrito: string;
    direccion_linea: string;
    referencia?: string;
  };
  tipo_comprobante: 'BOLETA' | 'FACTURA';
  ruc_factura?: string;
  razon_social_factura?: string;
}

export interface CrearPedidoPayload {
  /** Snapshot del comprador (backend lo espera en el primer nivel). */
  tipo_documento: 'DNI' | 'PASAPORTE' | 'CARNET_EXTRANJERIA';
  numero_documento: string;
  nombres: string;
  apellidos: string;
  email: string;
  telefono: string;
  direccion: {
    departamento: string;
    provincia: string;
    distrito: string;
    direccion_linea: string;
    referencia?: string;
  };
  tipo_comprobante: 'BOLETA' | 'FACTURA';
  ruc_factura?: string;
  razon_social_factura?: string;
  metodo_pago: 'TARJETA' | 'YAPE_PLIN';
  token_pago: string;
  items?: ItemPedidoInvitado[];
}

export const pedidosApi = {
  crear(payload: CrearPedidoPayload, signal?: AbortSignal): Promise<ApiResponse<PedidoConfirmado>> {
    return apiClient.post<PedidoConfirmado>('/api/v1/pedidos', payload, signal);
  },

  /** HU022: pedidos del cliente autenticado (pestaña "Mis pedidos"). */
  mis(signal?: AbortSignal): Promise<ApiResponse<PedidoResumen[]>> {
    return apiClient.get<PedidoResumen[]>('/api/v1/pedidos/mios', signal);
  },

  /** HU022: detalle completo de un pedido propio. */
  detalle(pedidoId: string, signal?: AbortSignal): Promise<ApiResponse<PedidoDetalle>> {
    return apiClient.get<PedidoDetalle>(`/api/v1/pedidos/mios/${pedidoId}`, signal);
  },

  /** HU022 CA01: seguimiento público de invitados (código + correo). */
  seguimiento(
    codigo: string,
    email: string,
    signal?: AbortSignal
  ): Promise<ApiResponse<Seguimiento>> {
    return apiClient.post<Seguimiento>('/api/v1/pedidos/seguimiento', { codigo, email }, signal);
  },

  /** HU022: listado filtrado del backoffice (ADMIN / SUPER_ADMIN). */
  listarAdmin(
    filtros: { busqueda: string; estado: string; metodo: string; pagina: number; limite: number },
    signal?: AbortSignal
  ): Promise<ApiResponse<PedidosAdminLista>> {
    const params = new URLSearchParams();
    if (filtros.busqueda) params.set('busqueda', filtros.busqueda);
    if (filtros.estado) params.set('estado', filtros.estado);
    if (filtros.metodo) params.set('metodo', filtros.metodo);
    params.set('pagina', String(filtros.pagina));
    params.set('limite', String(filtros.limite));
    return apiClient.get<PedidosAdminLista>(`/api/v1/pedidos?${params.toString()}`, signal);
  },

  /** HU022: detalle para el drawer del backoffice. */
  detalleAdmin(pedidoId: string, signal?: AbortSignal): Promise<ApiResponse<PedidoDetalle>> {
    return apiClient.get<PedidoDetalle>(`/api/v1/pedidos/${pedidoId}`, signal);
  },

  /** HU022: transición de estado en cadena fija (+ motivo en cancelación). */
  cambiarEstado(
    pedidoId: string,
    estado: string,
    motivo?: string,
    signal?: AbortSignal
  ): Promise<ApiResponse<{ codigo: string; estado: string }>> {
    return apiClient.patch<{ codigo: string; estado: string }>(
      `/api/v1/pedidos/${pedidoId}/estado`,
      { estado, motivo: motivo || undefined },
      signal
    );
  },
};

/** sessionStorage: datos del paso 2 (Entrega) que consume el paso 3 (Pago). */
export const LLAVE_ENTREGA = 'verodata_checkout_entrega';

/** sessionStorage: pedido confirmado que consume el paso 4 (Confirmación). */
export const LLAVE_PEDIDO = 'verodata_pedido_confirmado';

/* ─── HU022: trazabilidad de pedidos ────────────────────────────────────────── */

export interface ItemPedidoCliente {
  nombre: string;
  sku?: string;
  precio_unitario: number;
  cantidad: number;
}

export interface EventoEstado {
  estado: string;
  creado_en: string;
  actor?: string;
  motivo?: string | null;
}

/** Tarjeta de la lista "Mis pedidos". */
export interface PedidoResumen {
  pedido_id: string;
  codigo: string;
  estado: string;
  metodo_pago: string;
  total: number;
  creado_en: string;
  items: ItemPedidoCliente[];
}

/** Detalle completo (cliente dueño / backoffice). */
export interface PedidoDetalle {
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
  items: ItemPedidoCliente[];
  timeline: EventoEstado[];
  referencia_pago: string | null;
}

/** Respuesta del seguimiento público (sin datos sensibles completos). */
export interface Seguimiento {
  codigo: string;
  estado: string;
  creado_en: string;
  total: number;
  metodo_pago: string;
  comprador_abreviado: string;
  distrito: string;
  items: Array<{ nombre: string; cantidad: number }>;
  timeline: EventoEstado[];
}

/** Listado del backoffice. */
export interface PedidosAdminLista {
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

export const ETIQUETA_ESTADO: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  PAGADO: 'Pagado',
  EN_CAMINO: 'En camino',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

/** Colores de badge por estado (storefront: pastilla radio 999). */
export const CLASES_ESTADO: Record<string, string> = {
  PENDIENTE: 'bg-[#FEF3C7] text-[#B45309]',
  PAGADO: 'bg-[#F0FDF4] text-[#15803D]',
  EN_CAMINO: 'bg-[#EFF6FF] text-[#2563EB]',
  ENTREGADO: 'bg-store-line text-store-ink-soft',
  CANCELADO: 'bg-red-50 text-store-offer',
};

/** Cadena fija de estados para el backoffice (decisión de negocio 2). */
export const SIGUIENTE_ESTADO: Record<string, string> = {
  PENDIENTE: 'PAGADO',
  PAGADO: 'EN_CAMINO',
  EN_CAMINO: 'ENTREGADO',
  ENTREGADO: '',
  CANCELADO: '',
};
