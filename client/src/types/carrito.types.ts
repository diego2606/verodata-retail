/** Tipos del carrito (HU020/HU021) — espejo del backend `modules/carritos`. */

export interface ItemCarrito {
  producto_id: string;
  sku: string;
  nombre: string;
  /** HU035: nombre del Producto Padre (modelo) para mostrar en el carrito. */
  modelo_nombre: string | null;
  /** Atributos de la variante (ej. { COLOR: 'Azul marino', SIZE: 'M' }). */
  atributos: Record<string, string>;
  imagen_url: string | null;
  precio_regular: number;
  precio_oferta: number | null;
  /** Precio vigente: oferta si existe, regular si no. */
  precio_unitario: number;
  cantidad: number;
  stock: number;
  /** HU020 CA02: "Últimas N unidades" cuando el stock consume casi toda la existencia. */
  stock_bajo: boolean;
  subtotal: number;
}

export interface Carrito {
  items: ItemCarrito[];
  /** Suma de cantidades: badge del header y contador "N productos". */
  total_items: number;
  subtotal: number;
}

/** Ítem del carrito anónimo que se envía a /fusionar tras iniciar sesión. */
export interface ItemFusion {
  producto_id: string;
  cantidad: number;
}

/** Error de dominio del backend (envelope ApiFailure). */
export interface ErrorCarrito {
  code: string;
  message: string;
  details: { stock_disponible?: number; producto_id?: string } | null;
}
