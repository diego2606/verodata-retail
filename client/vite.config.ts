import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Cabeceras de seguridad del OWASP Secure Headers Project (hallazgos Medium
 * de OWASP ZAP: 10038 CSP Not Set, 10020 Anti-clickjacking, 10021 nosniff,
 * y las reglas de calidad de CSP 10110+).
 *
 * Se aplican en `server` (dev) y `preview` (build de producción).
 *
 * Diferencia dev vs. producción:
 * - El CSP de `preview` (lo que sirve la tienda real) es ESTRICTO: sin
 *   'unsafe-inline', con orígenes explícitos (sin wildcards) — así lo valida
 *   OWASP ZAP sin alertas Medium.
 * - El CSP de `server` (desarrollo) mantiene 'unsafe-inline' en script-src
 *   por requisito del HMR/React Refresh de Vite, y `ws://localhost:5173`
 *   para el websocket de recarga. Es riesgo aceptado y documentado: solo
 *   existe en el servidor de desarrollo, nunca en producción.
 *
 * Nota de despliegue: la CSP lista los orígenes externos que la tienda usa
 * hoy (Culqi, Google Maps/Fonts, Storage de Supabase). Al pasar a producción
 * hay que revisarlos contra los dominios definitivos.
 */

const ORIGENES = {
  supabaseStorage: 'https://qlzoikhffgqvxmjimrne.supabase.co',
  culqi: {
    sdk: 'https://js.culqi.com',
    api: 'https://api.culqi.com',
    checkout: 'https://checkout.culqi.com',
    checkoutview: 'https://checkoutview.culqi.com',
    secure: 'https://secure.culqi.com',
  },
  mapas: {
    script: 'https://maps.googleapis.com',
    gstatic: 'https://maps.gstatic.com',
  },
  fuentes: {
    css: 'https://fonts.googleapis.com',
    woff: 'https://fonts.gstatic.com',
  },
}

/** CSP estricta: la que debe servir la tienda en producción (preview). */
const cspProduccion = [
  "default-src 'self'",
  `script-src 'self' ${ORIGENES.culqi.sdk} ${ORIGENES.mapas.script}`,
  "style-src 'self' https://fonts.googleapis.com",
  `font-src 'self' ${ORIGENES.fuentes.woff} data:`,
  `img-src 'self' data: blob: ${ORIGENES.supabaseStorage} ${ORIGENES.mapas.script} ${ORIGENES.mapas.gstatic}`,
  `connect-src 'self' http://localhost:3000 ${ORIGENES.culqi.api} ${ORIGENES.mapas.script} ${ORIGENES.supabaseStorage}`,
  `frame-src ${ORIGENES.culqi.sdk} ${ORIGENES.culqi.checkout} ${ORIGENES.culqi.checkoutview} ${ORIGENES.culqi.secure}`,
  `form-action 'self' ${ORIGENES.culqi.checkout} ${ORIGENES.culqi.secure}`,
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ')

/** CSP de desarrollo: agrega lo que exige la recarga en vivo de Vite.
 *  (Directivas independientes, sin duplicar: en CSP la primera directiva
 *  repetida gana y las demás se ignoran.) */
const cspDesarrollo = [
  "default-src 'self'",
  // 'unsafe-inline' solo en dev, por dos requisitos del HMR de Vite:
  //  1) script: el React Refresh/HMR inyecta un <script> inline.
  //  2) style: Vite entrega el CSS de los módulos como <style> dinámicos.
  // En producción (cspProduccion) NO existen: el build sirve CSS externo.
  `script-src 'self' 'unsafe-inline' ${ORIGENES.culqi.sdk} ${ORIGENES.mapas.script}`,
  `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
  `font-src 'self' ${ORIGENES.fuentes.woff} data:`,
  `img-src 'self' data: blob: ${ORIGENES.supabaseStorage} ${ORIGENES.mapas.script} ${ORIGENES.mapas.gstatic}`,
  `connect-src 'self' http://localhost:3000 ws://localhost:5173 ${ORIGENES.culqi.api} ${ORIGENES.mapas.script} ${ORIGENES.supabaseStorage}`,
  `frame-src ${ORIGENES.culqi.sdk} ${ORIGENES.culqi.checkout} ${ORIGENES.culqi.checkoutview} ${ORIGENES.culqi.secure}`,
  `form-action 'self' ${ORIGENES.culqi.checkout} ${ORIGENES.culqi.secure}`,
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ')

const cabecerasSeguridad = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // Sin el polyfill inline de modulepreload: permite CSP de producción estricta.
  build: { modulePreload: { polyfill: false } },
  server: {
    port: 5173,
    headers: { ...cabecerasSeguridad, 'Content-Security-Policy': cspDesarrollo },
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    headers: { ...cabecerasSeguridad, 'Content-Security-Policy': cspProduccion },
  },
})
