import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';

const PASOS = ['Bolsa', 'Entrega', 'Pago', 'Confirmación'] as const;
export type NumeroPaso = 1 | 2 | 3 | 4;

interface ProgresoCheckoutProps {
  /** Paso activo (número azul). */
  pasoActual: NumeroPaso;
  /** Paso anterior al activo se considera completado (✓ clicable para volver). */
  onVolverAPaso?: (paso: NumeroPaso) => void;
}

/**
 * Indicador de pasos del checkout (Anexo 4 del brief): círculo 28px; activo
 * azul con número, completado azul con ✓ (clicable), inactivo #E2E8F0.
 */
export function ProgresoCheckout({ pasoActual, onVolverAPaso }: ProgresoCheckoutProps): React.ReactElement {
  return (
    <div className="flex items-center gap-6 rounded-lg border border-store-line bg-store-surface px-5 py-5">
      {PASOS.map((etiqueta, indice) => {
        const numero = (indice + 1) as NumeroPaso;
        const completado = numero < pasoActual;
        const activo = numero === pasoActual;
        return (
          <React.Fragment key={etiqueta}>
            {indice > 0 && (
              <span className="flex-1 text-sm text-store-ink-mute" aria-hidden="true">
                →
              </span>
            )}
            <div className="flex items-center gap-2.5">
              {completado && onVolverAPaso ? (
                <button
                  type="button"
                  onClick={() => onVolverAPaso(numero)}
                  aria-label={`Volver al paso ${numero}: ${etiqueta}`}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-store-accent text-white transition-opacity hover:opacity-90"
                >
                  <Check size={14} strokeWidth={2.2} aria-hidden="true" />
                </button>
              ) : (
                <span
                  className={cn(
                    'flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold',
                    activo
                      ? 'bg-store-accent text-white'
                      : 'bg-store-line text-store-ink-soft'
                  )}
                  aria-current={activo ? 'step' : undefined}
                >
                  {completado ? <Check size={14} strokeWidth={2.2} aria-hidden="true" /> : numero}
                </span>
              )}
              <span
                className={cn(
                  'text-[13px]',
                  activo ? 'font-bold text-store-ink' : completado ? 'font-medium text-store-ink' : 'font-medium text-store-ink-soft'
                )}
              >
                {etiqueta}
              </span>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}
