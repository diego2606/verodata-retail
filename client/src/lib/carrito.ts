import { apiClient, type ApiResponse, ApiClientError } from './apiClient';
import type { Carrito, ErrorCarrito, ItemFusion } from '../types/carrito.types';

/** Constantes de envío (decisiones de negocio 2026-11): tarifa plana + umbral gratis. */
export const COSTO_ENVIO = 9.9;
export const UMBRAL_ENVIO_GRATIS = 99;
export const UMBRAL_STOCK_BAJO = 5;
export const CANTIDAD_MAXIMA = 99;

/** HU020 CA03: costo de envío en PEN según el subtotal. */
export function calcularEnvio(subtotal: number): number {
  return subtotal > 0 && subtotal <= UMBRAL_ENVIO_GRATIS ? COSTO_ENVIO : 0;
}

/** HU020 CA03: total a pagar (subtotal + envío, precios ya con IGV). */
export function calcularTotal(subtotal: number): number {
  return Number((subtotal + calcularEnvio(subtotal)).toFixed(2));
}

/** Texto del aviso de umbral para el drawer/summary. */
export function textoEnvio(subtotal: number): { falta: number | null; gratis: boolean } {
  if (subtotal <= 0) return { falta: null, gratis: false };
  if (subtotal > UMBRAL_ENVIO_GRATIS) return { falta: null, gratis: true };
  return { falta: Number((UMBRAL_ENVIO_GRATIS - subtotal).toFixed(2)), gratis: false };
}

/**
 * Variante legible "Azul marino · Talla M" desde los atributos del SKU.
 * S2871: sort con comparador locale fijo para un orden reproducible.
 */
export function textoVariantes(atributos: Record<string, string> | null | undefined): string {
  if (!atributos) return '';
  return Object.entries(atributos)
    .sort(([a], [b]) => a.localeCompare(b, 'es'))
    .map(([, valor]) => valor)
    .join(' · ');
}

/** Extrae el envelope de error del backend para mensajes inline (stock, 404). */
export function errorCarrito(error: unknown): ErrorCarrito | null {
  if (error instanceof ApiClientError) return null;
  const posible = error as { error?: ErrorCarrito };
  return posible?.error ?? null;
}

export const carritoApi = {
  obtener(signal?: AbortSignal): Promise<ApiResponse<Carrito>> {
    return apiClient.get<Carrito>('/api/v1/carrito', signal);
  },

  agregar(productoId: string, cantidad: number, signal?: AbortSignal): Promise<ApiResponse<Carrito>> {
    return apiClient.post<Carrito>('/api/v1/carrito/items', { producto_id: productoId, cantidad }, signal);
  },

  actualizarCantidad(
    productoId: string,
    cantidad: number,
    signal?: AbortSignal
  ): Promise<ApiResponse<Carrito>> {
    return apiClient.patch<Carrito>(`/api/v1/carrito/items/${productoId}`, { cantidad }, signal);
  },

  eliminar(productoId: string, signal?: AbortSignal): Promise<ApiResponse<Carrito>> {
    return apiClient.delete<Carrito>(`/api/v1/carrito/items/${productoId}`, signal);
  },

  /** HU021: fusiona el carrito anónimo (localStorage) con el de la cuenta. */
  fusionar(items: ItemFusion[], signal?: AbortSignal): Promise<ApiResponse<Carrito>> {
    return apiClient.post<Carrito>('/api/v1/carrito/fusionar', { items }, signal);
  },
};
