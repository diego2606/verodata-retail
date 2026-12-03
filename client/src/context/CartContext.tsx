import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import {
  carritoApi,
  calcularEnvio,
  calcularTotal,
  errorCarrito,
  UMBRAL_STOCK_BAJO,
} from '../lib/carrito';
import type { Carrito, ItemCarrito, ItemFusion } from '../types/carrito.types';

/** Datos mínimos del producto que alimenta el carrito desde el detalle. */
export interface ProductoParaCarrito {
  id: string;
  sku: string;
  nombre: string;
  /** HU035: nombre del Producto Padre (modelo). */
  modelo_nombre: string | null;
  atributos: Record<string, string>;
  imagen_url: string | null;
  precio_regular: number;
  precio_oferta: number | null;
  precio_unitario: number;
  stock: number;
}

export interface Aviso {
  tipo: 'exito' | 'error';
  texto: string;
}

interface CartContextValue {
  carrito: Carrito | null;
  cargando: boolean;
  drawerAbierto: boolean;
  aviso: Aviso | null;
  totalItems: number;
  subtotal: number;
  envio: number;
  total: number;
  abrirDrawer: () => void;
  cerrarDrawer: () => void;
  agregar: (producto: ProductoParaCarrito, cantidad: number) => void;
  actualizarCantidad: (productoId: string, cantidad: number) => Promise<void>;
  eliminar: (productoId: string) => Promise<void>;
  refrescar: () => Promise<void>;
  /** Vacía la bolsa tras confirmar un pedido (el backend ya limpió la suya). */
  limpiar: () => Promise<void>;
  mostrarAviso: (aviso: Aviso) => void;
}

const CART_KEY = 'verodata_carrito';
const CANTIDAD_MAXIMA = 99;

const CARRITO_VACIO: Carrito = { items: [], total_items: 0, subtotal: 0 };

const CartContext = createContext<CartContextValue | null>(null);

/** Lee el carrito anónimo de localStorage, validando su forma mínima. */
function leerCarritoLocal(): Carrito {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return CARRITO_VACIO;
    const parsed = JSON.parse(raw) as Carrito;
    if (!Array.isArray(parsed.items)) return CARRITO_VACIO;
    return parsed;
  } catch {
    return CARRITO_VACIO;
  }
}

function guardarCarritoLocal(carrito: Carrito): void {
  localStorage.setItem(CART_KEY, JSON.stringify(carrito));
}

/** Reduce con valor inicial explícito (S6959): suma cantidades repetidas. */
function consolidarItems(items: ItemCarrito[]): Carrito {
  const mapa = new Map<string, ItemCarrito>();
  for (const item of items) {
    const previo = mapa.get(item.producto_id);
    if (previo) {
      mapa.set(item.producto_id, { ...previo, cantidad: previo.cantidad + item.cantidad });
    } else {
      mapa.set(item.producto_id, { ...item });
    }
  }
  const itemsConsolidados = Array.from(mapa.values());
  const subtotal = itemsConsolidados.reduce((suma, item) => suma + item.subtotal, 0);
  const totalItems = itemsConsolidados.reduce((suma, item) => suma + item.cantidad, 0);
  return {
    items: itemsConsolidados,
    total_items: totalItems,
    subtotal: Number(subtotal.toFixed(2)),
  };
}

export function CartProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const { isAuthenticated, isLoading } = useAuth();
  const [carrito, setCarrito] = useState<Carrito>(CARRITO_VACIO);
  const [cargando, setCargando] = useState(false);
  const [drawerAbierto, setDrawerAbierto] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  // Evita disparar la fusión dos veces por el mismo cambio de sesión.
  const fusionPendiente = useRef(false);
  const temporizadorAviso = useRef<number | undefined>(undefined);

  const mostrarAviso = useCallback((nuevo: Aviso): void => {
    setAviso(nuevo);
    window.clearTimeout(temporizadorAviso.current);
    temporizadorAviso.current = window.setTimeout(() => setAviso(null), 4000);
  }, []);

  const mensajeError = useCallback((error: unknown): string => {
    return errorCarrito(error)?.message ?? 'No se pudo conectar con el servidor';
  }, []);

  // ─── Sincronización con la sesión (HU021: fusión al login) ──────────────────
  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      // Al cerrar sesión volvemos al carrito anónimo del navegador.
      fusionPendiente.current = false;
      setCarrito(leerCarritoLocal());
      return;
    }

    const local = leerCarritoLocal();
    const hayTemporal = local.items.length > 0;
    if (!hayTemporal && fusionPendiente.current) {
      fusionPendiente.current = false;
      return;
    }

    fusionPendiente.current = true;
    setCargando(true);
    const promesa = hayTemporal
      ? carritoApi.fusionar(
          // S6959: reduce con valor inicial para consolidar duplicados locales.
          local.items.reduce<ItemFusion[]>((acumulados, item) => {
            acumulados.push({ producto_id: item.producto_id, cantidad: item.cantidad });
            return acumulados;
          }, [])
        )
      : carritoApi.obtener();

    void promesa
      .then((response) => {
        if (response.success) {
          setCarrito(response.data);
          // HU021 CA04: limpiar el carrito temporal tras sincronizar.
          guardarCarritoLocal(CARRITO_VACIO);
        }
      })
      .catch(() => mostrarAviso({ tipo: 'error', texto: 'No pudimos sincronizar tu bolsa' }))
      .finally(() => {
        fusionPendiente.current = false;
        setCargando(false);
      });
  }, [isAuthenticated, isLoading, mostrarAviso]);

  const abrirDrawer = useCallback((): void => setDrawerAbierto(true), []);
  const cerrarDrawer = useCallback((): void => setDrawerAbierto(false), []);

  // ─── Mutaciones (HU020 CA01/CA02) ────────────────────────────────────────────

  const agregar = useCallback(
    (producto: ProductoParaCarrito, cantidad: number): void => {
      if (producto.stock <= 0) {
        mostrarAviso({ tipo: 'error', texto: 'Este producto está agotado' });
        return;
      }
      const cantidadTope = Math.min(cantidad, producto.stock, CANTIDAD_MAXIMA);

      if (!isAuthenticated) {
        setCarrito((previo) => {
          const item: ItemCarrito = {
            producto_id: producto.id,
            sku: producto.sku,
            nombre: producto.nombre,
            modelo_nombre: producto.modelo_nombre,
            atributos: producto.atributos,
            imagen_url: producto.imagen_url,
            precio_regular: producto.precio_regular,
            precio_oferta: producto.precio_oferta,
            precio_unitario: producto.precio_unitario,
            cantidad: cantidadTope,
            stock: producto.stock,
            stock_bajo: producto.stock <= UMBRAL_STOCK_BAJO,
            subtotal: Number((producto.precio_unitario * cantidadTope).toFixed(2)),
          };
          const existente = previo.items.find((i) => i.producto_id === producto.id);
          const items = existente
            ? previo.items.map((i) =>
                i.producto_id === producto.id
                  ? {
                      ...i,
                      // HU020 CA02: jamás exceder el stock físico.
                      cantidad: Math.min(i.cantidad + cantidadTope, producto.stock),
                      subtotal: Number(
                        (i.precio_unitario * Math.min(i.cantidad + cantidadTope, producto.stock)).toFixed(2)
                      ),
                    }
                  : i
              )
            : [...previo.items, item];
          const actualizado = consolidarItems(items);
          guardarCarritoLocal(actualizado);
          return actualizado;
        });
        abrirDrawer();
        return;
      }

      setCargando(true);
      void carritoApi
        .agregar(producto.id, cantidadTope)
        .then((response) => {
          if (response.success) {
            setCarrito(response.data);
            abrirDrawer();
          }
        })
        .catch((error: unknown) =>
          mostrarAviso({ tipo: 'error', texto: mensajeError(error) })
        )
        .finally(() => setCargando(false));
    },
    [abrirDrawer, isAuthenticated, mensajeError, mostrarAviso]
  );

  const actualizarCantidad = useCallback(
    async (productoId: string, cantidad: number): Promise<void> => {
      if (cantidad < 1 || cantidad > CANTIDAD_MAXIMA) return;

      if (!isAuthenticated) {
        setCarrito((previo) => {
          const items = previo.items.map((item) =>
            item.producto_id === productoId
              ? {
                  ...item,
                  // HU020 CA02: tope de stock también en el modo invitado.
                  cantidad: Math.min(cantidad, item.stock),
                  subtotal: Number(
                    (item.precio_unitario * Math.min(cantidad, item.stock)).toFixed(2)
                  ),
                }
              : item
          );
          const actualizado = consolidarItems(items);
          guardarCarritoLocal(actualizado);
          return actualizado;
        });
        return;
      }

      void carritoApi
        .actualizarCantidad(productoId, cantidad)
        .then((response) => {
          if (response.success) setCarrito(response.data);
        })
        .catch((error: unknown) =>
          mostrarAviso({ tipo: 'error', texto: mensajeError(error) })
        );
    },
    [isAuthenticated, mensajeError, mostrarAviso]
  );

  const eliminar = useCallback(
    async (productoId: string): Promise<void> => {
      if (!isAuthenticated) {
        setCarrito((previo) => {
          const actualizado = consolidarItems(
            previo.items.filter((item) => item.producto_id !== productoId)
          );
          guardarCarritoLocal(actualizado);
          return actualizado;
        });
        return;
      }

      void carritoApi
        .eliminar(productoId)
        .then((response) => {
          if (response.success) setCarrito(response.data);
        })
        .catch((error: unknown) =>
          mostrarAviso({ tipo: 'error', texto: mensajeError(error) })
        );
    },
    [isAuthenticated, mensajeError, mostrarAviso]
  );

  const refrescar = useCallback(async (): Promise<void> => {
    if (!isAuthenticated) {
      setCarrito(leerCarritoLocal());
      return;
    }
    setCargando(true);
    try {
      const response = await carritoApi.obtener();
      if (response.success) setCarrito(response.data);
    } catch (error: unknown) {
      mostrarAviso({ tipo: 'error', texto: mensajeError(error) });
    } finally {
      setCargando(false);
    }
  }, [isAuthenticated, mensajeError, mostrarAviso]);

  const limpiar = useCallback(async (): Promise<void> => {
    if (!isAuthenticated) {
      guardarCarritoLocal(CARRITO_VACIO);
      setCarrito(CARRITO_VACIO);
      return;
    }
    // El backend ya vació el carrito dentro de la transacción del pedido.
    await refrescar();
  }, [isAuthenticated, refrescar]);

  const totalItems = carrito?.total_items ?? 0;
  const subtotal = carrito?.subtotal ?? 0;
  const envio = calcularEnvio(subtotal);
  const total = calcularTotal(subtotal);

  const value = useMemo<CartContextValue>(
    () => ({
      carrito,
      cargando,
      drawerAbierto,
      aviso,
      totalItems,
      subtotal,
      envio,
      total,
      abrirDrawer,
      cerrarDrawer,
      agregar,
      actualizarCantidad,
      eliminar,
      refrescar,
      limpiar,
      mostrarAviso,
    }),
    [
      carrito,
      cargando,
      drawerAbierto,
      aviso,
      totalItems,
      subtotal,
      envio,
      total,
      abrirDrawer,
      cerrarDrawer,
      agregar,
      actualizarCantidad,
      eliminar,
      refrescar,
      limpiar,
      mostrarAviso,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCarrito(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCarrito debe usarse dentro de un CartProvider');
  }
  return context;
}
