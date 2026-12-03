/**
 * Notificaciones por correo (HU022, decisión de negocio 5).
 * Usa nodemailer con SMTP configurable por variables de entorno; si no hay
 * SMTP configurado, registra en consola y continúa (el cambio de estado
 * nunca debe fallar por el correo).
 *
 * El HTML se arma con tablas y estilos inline (patrón de compatibilidad con
 * clientes de correo tipo Gmail/Outlook que no soportan <style> externo).
 */

import nodemailer from 'nodemailer';

export interface CorreoCambioEstado {
  email: string;
  codigo: string;
  estado: string;
}

function transporter(): import('nodemailer').Transporter | null {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASSWORD
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
  });
}

const ETIQUETAS: Record<string, string> = {
  PENDIENTE: 'Pendiente de pago',
  PAGADO: 'Pago confirmado',
  EN_CAMINO: 'En camino',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

const DESCRIPCIONES: Record<string, string> = {
  PENDIENTE: 'Recibimos tu pedido. Aún falta completar el pago.',
  PAGADO: 'Confirmamos tu pago. Ya estamos preparando tu paquete.',
  EN_CAMINO: 'Tu paquete salió de nuestro almacén y va rumbo a tu dirección.',
  ENTREGADO: 'Tu pedido fue entregado. ¡Gracias por comprar en VeroData Retail!',
  CANCELADO: 'Tu pedido fue cancelado. Si tienes dudas, contáctanos.',
};

const COLORES_ESTADO: Record<string, string> = {
  PENDIENTE: '#d97706',
  PAGADO: '#16a34a',
  EN_CAMINO: '#2563eb',
  ENTREGADO: '#16a34a',
  CANCELADO: '#dc2626',
};

/** Cadena normal de avance (HU022 CA02); CANCELADO es una rama aparte. */
const CADENA_ESTADOS = ['PENDIENTE', 'PAGADO', 'EN_CAMINO', 'ENTREGADO'] as const;

function escapar(valor: string): string {
  return valor
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** Paso del stepper: realizado (✓), actual (●) o pendiente (○). */
function celdaStepper(estado: string, actual: string): string {
  const idx = CADENA_ESTADOS.indexOf(estado as (typeof CADENA_ESTADOS)[number]);
  const idxActual = CADENA_ESTADOS.indexOf(actual as (typeof CADENA_ESTADOS)[number]);
  const activo = idx <= idxActual;
  const color = activo ? '#2563eb' : '#cbd5e1';
  const peso = idx === idxActual ? '700' : '400';
  const simbolo = idx < idxActual ? '✓' : '●';
  return `
        <td style="padding:0 8px; text-align:center;">
          <div style="font-size:14px; color:${color};">${simbolo}</div>
          <div style="font-size:10px; letter-spacing:0.5px; color:${peso === '700' ? '#0f172a' : '#94a3b8'}; font-weight:${peso}; text-transform:uppercase;">${escapar(ETIQUETAS[estado] ?? estado)}</div>
        </td>`;
}

function plantillaHtml(notificacion: CorreoCambioEstado): string {
  const etiqueta = ETIQUETAS[notificacion.estado] ?? notificacion.estado;
  const descripcion = DESCRIPCIONES[notificacion.estado] ?? '';
  const colorEstado = COLORES_ESTADO[notificacion.estado] ?? '#2563eb';
  const urlApp = process.env.APP_URL ?? 'http://localhost:5173';
  const cancelado = notificacion.estado === 'CANCELADO';

  const stepper = cancelado
    ? `
      <div style="padding:16px 0 4px; font-size:13px; color:#dc2626;">
        El pedido no seguirá avanzando en la cadena de estados.
      </div>`
    : `
      <table role="presentation" style="width:100%; border-collapse:collapse; margin-top:16px;">
        <tr>${CADENA_ESTADOS.map((e) => celdaStepper(e, notificacion.estado)).join('')}</tr>
      </table>`;

  return `
<!DOCTYPE html>
<html lang="es">
  <body style="margin:0; padding:0; background-color:#f8fafc;">
    <div style="display:none; max-height:0; overflow:hidden;">Pedido ${escapar(notificacion.codigo)}: ${escapar(etiqueta)}</div>
    <table role="presentation" width="100%" style="background-color:#f8fafc; padding:24px 12px; border-collapse:collapse;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" style="max-width:560px; width:100%; background-color:#ffffff; border-radius:8px; border:1px solid #e2e8f0; border-collapse:collapse; overflow:hidden;">
            <!-- Encabezado de marca -->
            <tr>
              <td style="background-color:#0f172a; padding:20px 28px;">
                <span style="font-size:20px; font-weight:700; color:#ffffff; font-family:Arial, sans-serif;">VeroData</span>
                <span style="font-size:20px; font-weight:700; color:#2563eb; font-family:Arial, sans-serif;">Retail</span>
                <div style="font-size:11px; color:#94a3b8; font-family:Arial, sans-serif; margin-top:4px;">Actualización de tu pedido</div>
              </td>
            </tr>
            <!-- Cuerpo -->
            <tr>
              <td style="padding:28px; font-family:Arial, sans-serif;">
                <p style="margin:0 0 16px; font-size:15px; color:#334155;">Hola,</p>
                <p style="margin:0 0 24px; font-size:15px; color:#334155; line-height:1.6;">
                  Tu pedido cambió de estado. Te contamos en qué va:
                </p>

                <!-- Caja de estado -->
                <div style="border-left:4px solid ${colorEstado}; background-color:#f8fafc; border-radius:6px; padding:16px 20px; margin-bottom:20px;">
                  <div style="font-size:12px; color:#64748b; margin-bottom:6px;">Estado actual</div>
                  <div style="font-size:20px; font-weight:700; color:${colorEstado};">${escapar(etiqueta)}</div>
                  <div style="font-size:13px; color:#475569; margin-top:6px; line-height:1.5;">${escapar(descripcion)}</div>
                </div>

                <!-- Código del pedido -->
                <table role="presentation" width="100%" style="border-collapse:collapse; margin-bottom:8px;">
                  <tr>
                    <td style="font-size:12px; color:#64748b; padding:4px 0;">Pedido</td>
                    <td style="text-align:right; font-family:'Courier New', monospace; font-size:14px; font-weight:700; color:#0f172a; padding:4px 0;">${escapar(notificacion.codigo)}</td>
                  </tr>
                </table>
                ${stepper}

                <!-- Botón -->
                <table role="presentation" width="100%" style="border-collapse:collapse; margin-top:28px;">
                  <tr>
                    <td align="center">
                      <a href="${urlApp}/seguimiento" style="display:inline-block; background-color:#2563eb; color:#ffffff; text-decoration:none; font-size:14px; font-weight:700; padding:12px 28px; border-radius:6px; font-family:Arial, sans-serif;">Seguir mi pedido</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:14px 0 0; text-align:center; font-size:12px; color:#94a3b8;">
                  También puedes verlo desde tu cuenta en "Mis pedidos".
                </p>
              </td>
            </tr>
            <!-- Pie -->
            <tr>
              <td style="padding:16px 28px; background-color:#f8fafc; border-top:1px solid #e2e8f0;">
                <p style="margin:0; font-size:11px; color:#94a3b8; font-family:Arial, sans-serif; line-height:1.6;">
                  Este es un correo automático de VeroData Retail. Si no esperabas esta notificación, puedes ignorarlo.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function plantillaTexto(notificacion: CorreoCambioEstado): string {
  const etiqueta = ETIQUETAS[notificacion.estado] ?? notificacion.estado;
  const descripcion = DESCRIPCIONES[notificacion.estado] ?? '';
  return [
    `VeroData Retail - Actualización de tu pedido`,
    ``,
    `Tu pedido ${notificacion.codigo} cambió de estado: ${etiqueta}.`,
    descripcion,
    ``,
    `Sigue el detalle en la página de seguimiento o desde tu cuenta (Mis pedidos).`,
  ].join('\n');
}

/** Envía (o simula, sin SMTP) la notificación de cambio de estado. */
export async function notificarCambioEstado(notificacion: CorreoCambioEstado): Promise<void> {
  const remitente = process.env.SMTP_FROM ?? 'ventas@verodata.com';
  const etiqueta = ETIQUETAS[notificacion.estado] ?? notificacion.estado;

  const smtp = transporter();
  if (!smtp) {
    console.log(`[Notificador] SMTP no configurado — correo simulado a ${notificacion.email}: ${notificacion.codigo} → ${etiqueta}`);
    return;
  }

  try {
    await smtp.sendMail({
      from: remitente,
      to: notificacion.email,
      subject: `VeroData Retail · Pedido ${notificacion.codigo}: ${etiqueta}`,
      text: plantillaTexto(notificacion),
      html: plantillaHtml(notificacion),
    });
  } catch (error) {
    // El correo no debe romper la transición de estado: queda en el log.
    console.error('[Notificador] Error enviando correo:', error);
  }
}

export const correoService = { notificarCambioEstado };
