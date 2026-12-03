import { useCallback, useEffect, useState } from 'react';
import { apiClient, ApiClientError, type ApiResponse } from './apiClient';

export type EstadoApi<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: T };

/** Reintentos automáticos ante caídas momentáneas del server (arranque/reinicio). */
const INTENTOS_EXTRA = 2;
const ESPERAS_MS = [600, 1200];

/** True solo para fallos de conexión (sin código HTTP); los 4xx/5xx de negocio no se reintentan. */
function esFalloConexion(error: unknown): boolean {
  return error instanceof ApiClientError && error.status === undefined;
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** GET con reintento automático: cubre la ventana en que el server está arrancando. */
async function obtenerConReintento<T>(
  path: string,
  signal: AbortSignal
): Promise<ApiResponse<T>> {
  for (let intento = 0; ; intento++) {
    try {
      return await apiClient.get<T>(path, signal);
    } catch (error) {
      const reintenta = esFalloConexion(error) && !signal.aborted;
      if (!reintenta || intento >= INTENTOS_EXTRA) throw error;
      await esperar(ESPERAS_MS[intento] ?? ESPERAS_MS[ESPERAS_MS.length - 1]);
    }
  }
}

/**
 * Hook mínimo de carga de datos con los 4 estados del proyecto
 * (loading / error / success). `path = null` mantiene el estado de carga
 * (útil cuando aún no se debe consultar).
 */
export function useApiData<T>(path: string | null): {
  estado: EstadoApi<T>;
  recargar: () => void;
} {
  const [estado, setEstado] = useState<EstadoApi<T>>({ status: 'loading' });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    setEstado({ status: 'loading' });

    obtenerConReintento<T>(path, controller.signal)
      .then((res: ApiResponse<T>) => {
        if (res.success) setEstado({ status: 'success', data: res.data });
        else setEstado({ status: 'error', message: res.error.message });
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        setEstado({
          status: 'error',
          message: error instanceof Error ? error.message : 'No se pudo cargar la información',
        });
      });

    return () => controller.abort();
  }, [path, nonce]);

  const recargar = useCallback(() => setNonce((n) => n + 1), []);
  return { estado, recargar };
}
