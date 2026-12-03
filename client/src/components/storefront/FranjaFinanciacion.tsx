import React from 'react';
import { BadgePercent, CreditCard, Truck, Wallet } from 'lucide-react';

const BENEFICIOS = [
  {
    Icono: CreditCard,
    titulo: 'Cuotas sin interés',
    descripcion: 'Hasta 12 cuotas con tu tarjeta',
  },
  {
    Icono: BadgePercent,
    titulo: 'Ofertas vigentes',
    descripcion: 'Descuentos de la semana en la vitrina',
  },
  {
    Icono: Truck,
    titulo: 'Envío GRATIS',
    descripcion: 'En compras mayores a S/ 99.00',
  },
  {
    Icono: Wallet,
    titulo: 'Yape y Plin',
    descripcion: 'Pago digital al confirmar tu pedido',
  },
];

/**
 * Franja de financiación y beneficios bajo el hero (skill ui-storefront-retail §3:
 * "Franja de Financiación: grilla horizontal con accesos rápidos").
 */
export function FranjaFinanciacion(): React.ReactElement {
  return (
    <section aria-label="Beneficios de compra" className="w-full border-b border-store-line bg-store-surface">
      <div className="mx-auto grid w-full max-w-[1312px] grid-cols-2 gap-md px-lg py-md lg:grid-cols-4">
        {BENEFICIOS.map(({ Icono, titulo, descripcion }) => (
          <div key={titulo} className="flex items-center gap-md">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-store-canvas text-store-accent">
              <Icono size={20} aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-sm font-semibold text-store-ink">{titulo}</span>
              <span className="text-xs text-store-ink-soft">{descripcion}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
