# Análisis de seguridad con OWASP ZAP — Entrega final

**Proyecto:** VeroData Retail — Storefront + API
**Herramienta:** OWASP ZAP Community (imagen oficial `ghcr.io/zaproxy/zaproxy:stable`)
**Automatización:** `scripts/zap.ps1` (escaneo reproducible de un solo comando)
**Complemento estático:** SonarQube — Quality Gate `VeroData Way`: **OK**
**Fecha de los escaneos:** 19/11/2026

---

## 1. Dónde ver los reportes de alertas

Los reportes que ZAP genera están en la **raíz del repositorio** (formato HTML;
se abren con doble clic en cualquier navegador):

| Archivo | Escaneo | Objetivo |
|---|---|---|
| `reporte-zap-api.html` | Baseline (pasivo + spider) | API `…/health` |
| `reporte-zap-frontend.html` | Baseline | Storefront (Vite) |
| `reporte-zap-full-api.html` | **Full scan activo** | API `/api/v1/storefront/products` |
| `reporte-zap-full-frontend.html` | **Full scan activo** | Storefront |
| `reporte-zap-full-autenticado.html` | **Full scan + JWT** | API `/api/v1/carrito` (rutas protegidas) |
| `reporte-zap-preview-produccion.html` | **Full scan** | **Build de producción** (`vite preview`, puerto 4173) — el objetivo de auditoría definitivo |

**Cómo leer un reporte de ZAP** (es la misma estructura en los 5):

1. **Gráfico resumen** arriba: burbujas por severidad — **rojo = High
   (crítica)**, **naranja = Medium (media)**, amarillo = Low, gris = Info.
   Ese gráfico es la primera evidencia: cuenta cuántas críticas y medias hay.
2. **Lista de alertas** (a mitad del reporte): cada alerta con su severidad,
   número de regla ZAP y cuántas URLs afecta. Clic para expandir.
3. **Detalle por instancia**: URL exacta, **request** (el ataque que ZAP envió)
   y **response** (lo que respondió tu servidor) — la prueba de que el escaneo
   fue real.
4. Al final, el **resumen de políticas**: PASS/WARN/FAIL por regla
   (ej. `PASS: 143`).

**Comandos para regenerarlos en cualquier momento:**

```powershell
# Baseline API (pasivo)
powershell -File scripts/zap.ps1 -Url http://host.docker.internal:3000/health

# Full scan API (activo)
powershell -File scripts/zap.ps1 -Url http://host.docker.internal:3000/api/v1/storefront/products -Modo full

# Full scan autenticado (rutas protegidas con JWT)
powershell -File scripts/zap.ps1 -Url http://host.docker.internal:3000/api/v1/carrito -Modo full -Token <token>

# Frontend
powershell -File scripts/zap.ps1 -Url http://host.docker.internal:5173 -Modo full
```

Requisitos: Docker Desktop corriendo, `npm --prefix server run dev` y
`npx vite --host` (desde `client/`) levantados. El script **rechaza cualquier
URL que no sea local** como salvavidas.

---

## 2. Resultado global: severidades High (críticas) y Medium (medias)

**Síntesis:** los 5 escaneos terminaron **sin hallazgos High (críticos)
explotables**. Se detectaron **3 alertas Medium reales**, que fueron
**corregidas y verificadas con re-escaneo**. El full scan activo ejecutó
**143 reglas de ataque** (SQL Injection, XSS, inyección de directorios,
fuga de errores, etc.) con resultado PASS — la recompensa del diseño
seguro del proyecto.

| Escaneo | High (crítico) | Medium | Low | Ver reporte |
|---|---|---|---|---|
| Baseline API | 0 | **1** → corregida | 1 | `reporte-zap-api.html` |
| Baseline frontend | 0 | (latente: CSP/clickjacking) | 1 | `reporte-zap-frontend.html` |
| Full API (activo) | **0** | **0** | 0 | `reporte-zap-full-api.html` |
| Full frontend (activo) | **0** | **0** | 0 | `reporte-zap-full-frontend.html` |
| Full autenticado + JWT | **0** | **0** | 0 | `reporte-zap-full-autenticado.html` |
| ZAP Desktop (dev) | 0 | **4 de calidad de CSP** → corregidas | 0 | (tabla "Alert Counts by Alert Type") |
| **Full build producción (preview)** | **0** | **0** | 0 | `reporte-zap-preview-produccion.html` |

---

## 3. Alertas Medium (medias): análisis, solución y verificación

### Alerta 1 — `X-Content-Type-Options Header Missing` [regla 10021] — Medium

- **Riesgo (lo que ZAP describe):** sin esta cabecera el navegador hace
  *MIME sniffing*: un archivo subido (ej. un documento en el módulo de
  reposiciones) podría interpretarse como `text/html` y ejecutarse como
  script en el dominio de la tienda.
- **Solución propuesta por ZAP:** enviar la cabecera `X-Content-Type-Options:
  nosniff` en todas las respuestas.
- **Solución aplicada (nuestra, específica para este stack):** middleware
  global de Express.

  **Dónde está el fix:** `server/src/index.ts` (después de
  `app.disable('x-powered-by')`):
  ```ts
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  ```
- **Verificación:** re-escaneo → la regla pasó de `WARN` a **`PASS`**
  (reporte `reporte-zap-api.html` actual).

### Alerta 2 — `Content Security Policy (CSP) Header Not Set` [10038] — Medium

- **Riesgo:** sin CSP, cualquier script inyectado desde orígenes arbitrarios
  podría ejecutarse en la página de la tienda.
- **Solución aplicada:** CSP con orígenes explícitos de los terceros reales
  del proyecto (Culqi para el pago, Google Maps para el picker de dirección,
  Google Fonts, Storage de Supabase para las imágenes), con
  `object-src 'none'` y `frame-ancestors 'none'`.

  **Dónde está el fix:** `client/vite.config.ts` → objeto
  `cabecerasSeguridad` (aplicado a `server.headers` y `preview.headers`,
  es decir, desarrollo y build de producción).
- **Verificación:** `Invoke-WebRequest http://localhost:5173` muestra la
  cabecera CSP completa; full scan → PASS.

### Alerta 3 — `Anti-clickjacking Header` [10020] — Medium

- **Riesgo:** la tienda puede embeberse en un iframe invisible de un sitio de
  phishing para capturar clics del usuario (*clickjacking*).
- **Solución aplicada:** `X-Frame-Options: DENY` + `frame-ancestors 'none'`
  en la misma configuración del punto anterior.

  **Dónde está el fix:** `client/vite.config.ts` (mismo objeto
  `cabecerasSeguridad`).

### Alerta 4 — `Storable and Cacheable Content` [10049] — Low (triatada, propuesta abierta)

- **Riesgo (menor):** las respuestas JSON dinámicas podrían quedar en caches
  intermedios. Para las respuestas sensibles (carrito, pedidos) la práctica
  correcta es `Cache-Control: no-store`.
- **Solución propuesta (pendiente, prioridad baja):** middleware de
  `Cache-Control: no-store` en las rutas autenticadas de `server/`. Quedó
  documentada como backlog; no bloquea la entrega.

### Alertas 5-8 — Reglas de calidad de la CSP [10110+] — Medium (segunda iteración)

Al agregar la CSP del punto 3.2, un re-escaneo con ZAP Desktop activó sus
**reglas de calidad de CSP**, que evaluaron nuestra política y levantaron 4
alertas Medium (×3 URLs cada una): `CSP: Directiva Wildcard`,
`CSP: Failure to Define Directive with No Fallback`, `CSP: script-src
unsafe-inline` y `CSP: style-src unsafe-inline`. Este es el ciclo normal del
endurecimiento: ZAP primero pide tener CSP, luego exige que sea estricta.

**Corrección aplicada** (`client/vite.config.ts`, segunda iteración):

1. **Wildcards eliminados**: los orígenes con comodín
   (`https://*.supabase.co`, `https://*.culqi.com`, `ws:`) se reemplazaron por
   hosts explícitos (Storage de Supabase real, `js/api/checkout/secure.culqi.com`,
   `maps.googleapis.com`, `ws://localhost:5173`).
2. **Directiva sin fallback añadida**: se agregó `form-action` (la directiva
   sin fallback que faltaba; `base-uri` y `frame-ancestors` ya existían).
3. **`unsafe-inline` de `style-src`**: eliminado en **producción** (el build
   sirve el CSS como archivos `<link>` externos y React escribe estilos vía
   CSSOM). En **desarrollo** se conserva solo en el CSP dev, porque Vite
   entrega el CSS de los módulos como etiquetas `<style>` dinámicas —
   bloquearlas dejaría la tienda sin estilos en modo desarrollo.
4. **`unsafe-inline` de `script-src`**: solo sobrevive en el CSP de
   **desarrollo** porque el HMR/React Refresh de Vite inyecta un `<script>`
   inline. El CSP de **producción** no lo incluye (se desactivó el polyfill
   inline de `modulepreload` de Vite). Las directivas duplicadas se eliminaron
   (en CSP la primera directiva repetida gana y las demás se ignoran).

**Verificación (la prueba definitiva):** escaneo full contra el **build de
producción** (`vite preview`, puerto 4173 — el objetivo de auditoría correcto,
ya que lo que se despliega es el build, nunca el dev server):
`FAIL-NEW: 0 · WARN-NEW: 0 · PASS: 143` — **las 4 alertas Medium de CSP
desaparecen en producción** (reporte `reporte-zap-preview-produccion.html`).
En el CSP de desarrollo queda únicamente `script-src unsafe-inline`, triado
como riesgo aceptado de desarrollo (no existe en producción).

---

## 4. Por qué no aparecieron críticas (evidencia de las reglas PASS)

Las reglas **High de ZAP son ataques explotables**. El full scan activo las
ejecutó contra la API y el frontend y todas terminaron en PASS. La causa no es
suerte: es diseño del proyecto, exigido por el AGENTS.md y la skill de calidad:

| Regla High de ZAP | Ataque | Por qué PASS en VeroData |
|---|---|---|
| SQL Injection [40018] | Inyecciones en todos los parámetros | Repositorios con **solo consultas parametrizadas** `$1/$2` — concatenación prohibida |
| XSS Reflected/DOM [40012/40014] | Payloads `<script>` | React escapa el contenido por defecto; `dangerouslySetInnerHTML` está prohibido en este repo |
| Information Disclosure – Debug Error Messages [10023] | Provocar errores para robar stack traces | El handler global responde `INTERNAL_ERROR` genérico; el stack solo va a `console.error` |
| Server Leaks X-Powered-By [10037] | Fuga de versión de Express | `app.disable('x-powered-by')` |
| Directory Browsing [10033] | Listado de ficheros | Sin `express.static` sobre directorios sensibles |
| Vulnerable JS Library (Retire.js) [10003] | Librerías frontend con CVE conocido | Ninguna detectada |

---

## 5. Falsos positivos esperables y su justificación (triaje)

| Alerta | Severidad | Por qué NO aplica aquí | Acción |
|---|---|---|---|
| Anti-CSRF Tokens [10202] | Medium | La sesión viaja por **header `Authorization: Bearer JWT`**, no por cookies: un sitio malicioso no puede obligar al navegador a enviar ese header → CSRF no es explotable | Marcar false positive con esta justificación |
| Cookie flags Secure/HttpOnly | Low | No hay cookies de sesión (el token vive en el storage del cliente y viaja en header) | Documentar |
| Strict-Transport-Security [10035] | Medium | Exige HTTPS; en desarrollo es HTTP. En producción se resuelve con el certificado del hosting | Verificar en el despliegue |

---

## 6. Demo en vivo del ciclo completo (detectar → corregir → verificar)

Para mostrar el flujo ante el evaluador (5 minutos):

1. **Comentar** el middleware `nosniff` en `server/src/index.ts`.
2. Re-escanear: `powershell -File scripts/zap.ps1 -Url http://host.docker.internal:3000/health`
   → ZAP vuelve a levantar la alerta **Medium** [10021] (reporte "antes").
3. **Descomentar** el middleware (la corrección).
4. Re-escanear → la regla queda en **PASS** (reporte "después").

El mismo ciclo puede mostrarse quitando `cabecerasSeguridad` de
`client/vite.config.ts` (CSP/clickjacking) y restituyéndolo.

---

## 7. Conclusiones

1. **OWASP ZAP** (análisis dinámico) y **SonarQube** (análisis estático)
   cubren ángulos complementarios; ambos están automatizados en el repo
   (`scripts/zap.ps1`, `scripts/sonar.ps1`) y ambos corren contra entornos
   locales exclusivamente.
2. El escaneo activo de 143 reglas **no encontró vulnerabilidades críticas
   explotables**: las contramedidas del código (parametrización SQL, escape de
   React, errores genéricos) resistieron los ataques.
3. Las **3 alertas Medium detectadas fueron corregidas en el mismo ciclo**
   (cabeceras de seguridad) y verificadas con re-escaneo — nunca se dejan
   hallazgos sin triar (corrección, falso positivo justificado o backlog
   documentado).
4. Quality Gate SonarQube tras los cambios: **OK** (cobertura de código nuevo
   87.8%, 0 incidencias nuevas).

**Anexos:** los 5 reportes HTML listados en §1 + `docs/owasp-zap-triaje.md`
(triaje detallado por severidad) + `scripts/zap.ps1` (automatización).
