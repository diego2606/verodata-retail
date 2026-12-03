import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, PackageSearch, Phone } from 'lucide-react';
import { CONTENEDOR_TIENDA } from '../../lib/utils';

const CONTENEDOR = CONTENEDOR_TIENDA;

interface SeccionAyuda {
  id: string;
  titulo: string;
  parrafos: string[];
}

/** Contenido estático de ayuda al cliente (enlaces reales del footer). */
const SECCIONES: SeccionAyuda[] = [
  {
    id: 'cambios',
    titulo: 'Cambios y devoluciones',
    parrafos: [
      'Tienes hasta 30 días calendario desde la entrega para solicitar un cambio o devolución, siempre que el producto esté sin uso, con sus etiquetas y empaque original.',
      'Para iniciar el proceso, ingresa a tu cuenta, abre la pestaña "Mis pedidos" y selecciona el pedido correspondiente, o contáctanos por teléfono con tu código de pedido (formato ORD-2026-XXXXXX) a la mano.',
      'Si el producto llegó defectuoso o incompleto, el cambio o la devolución del dinero es inmediato y sin costo de envío.',
    ],
  },
  {
    id: 'faq',
    titulo: 'Preguntas frecuentes',
    parrafos: [
      '¿Cómo rastreo mi pedido? Con tu código de pedido y el correo con el que compraste, desde la página de seguimiento — no necesitas cuenta.',
      '¿Hacen envíos a todo el Perú? Sí. El envío cuesta S/ 9.90 y es GRATIS en compras mayores a S/ 99.00.',
      '¿Puedo comprar sin crear una cuenta? Sí, el checkout acepta compras como invitado; solo pedimos los datos de entrega y comprobante.',
      '¿Qué medios de pago aceptan? Tarjetas de crédito y débito (Visa, Mastercard, Amex) y Yape, procesados de forma segura por Culqi.',
    ],
  },
  {
    id: 'terminos',
    titulo: 'Términos y condiciones',
    parrafos: [
      'Los precios de la tienda incluyen IGV y están expresados en soles peruanos (PEN). El precio ofertado reemplaza al precio regular mientras la oferta esté vigente.',
      'La disponibilidad del producto se confirma al momento del pago; si un producto se agota tras el cobro, se reembolsa el importe íntegro por el mismo medio de pago.',
      'El stock mostrado es el disponible al momento de la consulta y se descuenta de forma atómica al confirmar cada compra para evitar sobreventa.',
    ],
  },
  {
    id: 'libro',
    titulo: 'Libro de reclamaciones',
    parrafos: [
      'Conforme a lo dispuesto por INDECOPI, ponemos a disposición el Libro de Reclamaciones virtual. Puedes registrarlo por teléfono al (01) 480 2000 en horario de atención.',
      'Para tu reclamo necesitarás: tipo y número de documento, código del pedido, descripción del hecho y el tipo de reclamo (queja o reclamo). El plazo de respuesta no excede los 30 días hábiles.',
    ],
  },
  {
    id: 'tallas',
    titulo: 'Guía de tallas',
    parrafos: [
      'Calzado: las tallas siguen la escala peruana estándar; si estás entre dos tallas, recomendamos elegir la mayor para calzado deportivo y la exacta para calzado formal.',
      'Ropa: las tallas van de la S a la XXL según la guía del fabricante, indicada en la variante de cada producto dentro de su ficha.',
      'Ante cualquier duda, el equipo de venta telefónica puede confirmar medidas del modelo específico antes de tu compra.',
    ],
  },
];

function ItemIndice({ id, titulo }: { id: string; titulo: string }): React.ReactElement {
  return (
    <a
      href={`#${id}`}
      className="flex items-center justify-between rounded-sm px-sm py-xs text-sm text-store-ink-soft transition-colors hover:bg-store-canvas hover:text-store-ink"
    >
      {titulo}
      <ChevronRight size={14} aria-hidden="true" />
    </a>
  );
}

/** Centro de ayuda del storefront: contenido estático anclado desde footer y utility bar. */
export function AyudaPage(): React.ReactElement {
  return (
    <div className={`${CONTENEDOR} flex flex-col gap-lg py-xl`}>
      <div className="flex flex-col gap-xs">
        <h1 className="text-display-md font-semibold text-store-ink">Ayuda</h1>
        <p className="text-sm text-store-ink-soft">
          Todo lo que necesitas saber para comprar en VeroData Retail.
        </p>
      </div>

      <div className="grid gap-xl lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Índice */}
        <nav aria-label="Índice de ayuda" className="flex flex-col self-start rounded-md border border-store-line bg-store-surface p-sm lg:sticky lg:top-[136px]">
          {SECCIONES.map((seccion) => (
            <ItemIndice key={seccion.id} id={seccion.id} titulo={seccion.titulo} />
          ))}
          <Link
            to="/seguimiento"
            className="flex items-center justify-between rounded-sm px-sm py-xs text-sm font-semibold text-store-accent transition-colors hover:bg-store-accent/10"
          >
            <span className="flex items-center gap-xs">
              <PackageSearch size={14} aria-hidden="true" />
              Rastrear pedido
            </span>
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </nav>

        {/* Contenido */}
        <div className="flex min-w-0 flex-col gap-lg">
          {SECCIONES.map((seccion) => (
            <section
              key={seccion.id}
              id={seccion.id}
              className="scroll-mt-[160px] rounded-md border border-store-line bg-store-surface p-lg"
              aria-labelledby={`titulo-${seccion.id}`}
            >
              <h2 id={`titulo-${seccion.id}`} className="text-lg font-semibold text-store-ink">
                {seccion.titulo}
              </h2>
              <div className="mt-sm flex flex-col gap-sm">
                {seccion.parrafos.map((parrafo, index) => (
                  <p key={index} className="text-sm leading-relaxed text-store-ink-soft">
                    {parrafo}
                  </p>
                ))}
              </div>
            </section>
          ))}

          {/* CTA de venta telefónica */}
          <div className="flex items-center gap-md rounded-md border border-store-line bg-store-surface p-lg">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-store-ink text-white">
              <Phone size={18} aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <span className="font-mono text-base font-semibold text-store-ink">(01) 480 2000</span>
              <span className="text-xs text-store-ink-soft">
                Venta telefónica · Lun a Sáb, 9:00 – 20:00
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
