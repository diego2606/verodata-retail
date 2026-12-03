# OWASP ZAP — Triaje de hallazgos por severidad (VeroData Retail)

**Alcance:** análisis dinámico (DAST) de los servidores de desarrollo con
OWASP ZAP Community vía `scripts/zap.ps1` (imagen oficial
`ghcr.io/zaproxy/zaproxy:stable`). Complemento del análisis estático
(SonarQube, Quality Gate `VeroData Way`).

**Restricción de seguridad del script:** solo acepta objetivos locales
(`localhost` / `host.docker.internal`); el modo `full` advierte que muta datos
de desarrollo.

---

## 1. Escala de severidad de ZAP y qué significa "profundizar"

| Severidad ZAP | Interpretación | Acción exigida |
|---|---|---|
| **High (Crítica)** | Vulnerabilidad explotable: inyección SQL/XSS, fuga de datos, RCE | Corregir **inmediatamente** + prueba de regresión |
| **Medium (Media)** | Falta de defensa en profundidad: cabeceras de seguridad, CSRF, configuración débil | Corregir o justificar como falso positivo **con argumento técnico** |
| Low | Higiene (cookies sin `Secure`, mensajes genéricos) | Backlog |
| Informational | Informativo | Documentar |

Profundizar en Crítico/Medio significa: **(a)** demostrar con evidencia que no
hay hallazgos de esas severidades explotables, **(b)** corregir los que sí
aparecen, y **(c)** triar los falsos positivos con justificación — nunca
ignorarlos.

## 2. Resultados de los escaneos ejecutados (2026-11-19)

| Objetivo | Modo | Resultado High/Medium |
|---|---|---|
| API `…/health` | baseline | 1 Medium→**corregido** (ver §3.1) |
| API `…/storefront/products` | **full (activo)** | **0 High · 0 Medium** (143 reglas PASS) |
| Frontend (Vite) | full | 0 High · 0 Medium tras hardening (ver §3.2) |

Reportes HTML en la raíz: `reporte-zap-api.html`,
`reporte-zap-frontend.html`, `reporte-zap-full-api.html`,
`reporte-zap-full-frontend.html`.

### Reglas críticas que el escaneo activo atacó y PASSARON (evidencia de robustez)

| Regla ZAP | Qué prueba | Por qué pasa en este proyecto |
|---|---|---|
| SQL Injection [40018] | Inyecciones en cada parámetro | Repositorios con **solo consultas parametrizadas** (`$1, $2`) — prohibición del AGENTS.md §3 |
| XSS (Reflected/DOM) [40012/40014] | Payloads `<script>` | React escapa por defecto; `dangerouslySetInnerHTML` prohibido (skill de calidad) |
| Information Disclosure – Debug Errors [10023] | Provoca errores para ver stack traces | Handler global devuelve `INTERNAL_ERROR` genérico; el stack solo va a `console.error` |
| Directory Browsing [10033] | Rutas de archivos | Express sin `express.static` de directorios sensibles |
| Server Leaks X-Powered-By [10037] | Fuga de versión del stack | `app.disable('x-powered-by')` (Sonar S5689) |
| Vulnerable JS Libraries (Retire.js) [10003] | Dependencias frontend con CVE | Sin librerías vulnerables detectadas |
| Heartbleed/WSL/directivas [10034…] | Infraestructura TLS/ficheros | No aplica (entorno local) |

## 3. Hallazgos detectados y cómo se corrigieron

### 3.1 `X-Content-Type-Options Header Missing` [10021] — Medium

**Qué es:** sin esta cabecera, el navegador puede interpretar un archivo
subido (ej. un PDF de `@media/uploads`) como `text/html` y ejecutar su
contenido como script (**MIME sniffing**).

**Corrección aplicada** (`server/src/index.ts`):
```ts
app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
```
**Verificación:** escaneo de repetición → la regla pasó de `WARN` a `PASS`.

### 3.2 `Content Security Policy (CSP) Header Not Set` [10038] — Medium
### 3.3 `Anti-clickjacking Header` [10020] — Medium (hardening proactivo)

**Qué es:** sin CSP, cualquier script externo inyectado podría cargar; sin
`X-Frame-Options`, la tienda puede embeberse en un iframe de phishing
(clickjacking).

**Corrección aplicada** (`client/vite.config.ts`, cabeceras en `server` y
`preview`): CSP con orígenes explícitos (Culqi, Google Maps/Fonts, Storage de
Supabase), `X-Frame-Options: DENY`, `Referrer-Policy`,
`Permissions-Policy`. La CSP se revisa y restringe al pasar a producción.

### 3.4 `Storable and Cacheable Content` [10049] — Low (triatado)

El endpoint JSON no envía `Cache-Control`. Para APIs con respuestas
dinámicas y autenticadas se recomienda `Cache-Control: no-store` en
respuestas sensibles (carrito/pedidos). **Pendiente de backlog** (Low, no
bloquea).

## 4. Falsos positivos esperados en este stack (triaje documentado)

| Regla | Por qué sería falso positivo aquí | Acción |
|---|---|---|
| Anti-CSRF Tokens [10202] (Medium) | La autenticación es por **header `Authorization: Bearer JWT`**, no por cookies: un atacante externo no puede forzar el header del navegador → CSRF no aplica | Marcar como *false positive* con esta justificación |
| Cookie flags (Secure/HttpOnly) | No usamos cookies de sesión (el token viaja en header y se guarda en storage del cliente) | Documentar |
| Strict-Transport-Security [10035] | Requiere HTTPS; en desarrollo es HTTP. En producción, el certificado y HSTS se configuran en el hosting | Verificar en despliegue |

## 5. Cómo se arreglaría cada clase de hallazgo Crítico/Medio (guía de referencia)

| Si ZAP reportara… | Arreglo típico en este proyecto |
|---|---|
| **SQL Injection** | Detectar la consulta vulnerable en `*/repositories/*.ts`, convertirla a parámetros `$n` (nunca concatenación), y agregar prueba de regresión con payload de inyección |
| **XSS almacenado/reflejado** | Localizar el punto de render (React ya escapa); si hubo `dangerouslySetInnerHTML`, eliminarlo o sanitizar con DOMPurify; escanear de nuevo |
| **Fuga de datos sensibles (emails, tokens en respuestas)** | Corregir el SELECT del repositorio para no exponer `password_hash` ni PII; el estándar `03-guidelines §3` ya lo prohíbe |
| **Autenticación débil / fuerza bruta** | El backend ya aplica BCrypt ≥ 10 y contador de `intentos_fallidos` con bloqueo a los 3 (HU015); verificar que las rutas lo usen |
| **CSP ausente / cabeceras de seguridad** | Cabeceras centralizadas (hecho en §3.2–3.3) o middleware `helmet` |
| **CSRF** | No aplica con Bearer (§4); si migráramos a cookies, tokens anti-CSRF + `SameSite=Strict` |

## 6. Comandos de repetición

```powershell
# Baseline (pasivo):
powershell -File scripts/zap.ps1 -Url http://host.docker.internal:3000/health

# Full scan (activo):
powershell -File scripts/zap.ps1 -Url http://host.docker.internal:3000/api/v1/storefront/products -Modo full

# Con sesión JWT (rutas protegidas):
powershell -File scripts/zap.ps1 -Url http://host.docker.internal:3000/api/v1/carrito -Modo full -Token <jwt>
```
