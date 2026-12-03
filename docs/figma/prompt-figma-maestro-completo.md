# PROMPT MAESTRO: Fin del diario de Figma — VeroData Retail (Backoffice completo + Seguimiento)

## CONTEXTO GLOBAL
Este prompt cierra el diseño del proyecto **VeroData Retail** (Sistema de
Gestión Minorista y Comercio Omnicanal). El archivo Figma ya tiene diseñado:
**Portada del storefront, Carrito + Checkout completo (4 pasos), "Mis
pedidos" + "Pedidos" del backoffice, y la Cuenta del cliente** (Datos /
Direcciones con mapa / Seguridad / Pedidos). **Eso NO se repite.** Este
brief diseña lo único que falta, con DOS temas coexistentes:

- **TEMA BACKOFFICE** (skill ui-backoffice-supabase): monocromático sobre
  blanco `#FFFFFF` / canvas-night `#1C1C1C`, **acento esmeralda único
  `#3ECF8E`** con texto oscuro `#171717` sobre él, radios técnicos **6px**,
  tablas densas con hairlines `#DFDFDF`, **Geist Mono** para SKU, códigos de
  orden y montos tabulares. Rojo `#DC2626` solo para peligro; naranja
  `#DD6B20` solo para advertencias de stock.
- **TEMA STOREFRONT** (estilo Falabella): blanco/slate `#F8FAFC`, azul
  comercial `#2563EB`, texto `#0F172A`, Geist Variable + Geist Mono para
  montos. Solo se usa en la PARTE E.

Los tokens importables están en `docs/figma/verodata-tokens.json`
(Tokens Studio for Figma, temas `backoffice`, `auth` y `storefront`).

## REGLAS DE ORO (aplican a TODAS las pantallas de este brief)
1. **Los 4 estados obligatorios** en cada pantalla: **skeleton** idéntico a
   los datos que carga (cajas grises `#EDEDED` con las mismas formas),
   **vacío** con llamada a la acción clara, **error** con banner suave +
   botón "Reintentar", y **éxito**.
2. **Mejora, no copies**: donde describimos una pantalla ya implementada,
   el trabajo es elevarla (jerarquía, ritmo, contraste, microinteracciones)
   manteniendo el ADN del sistema. Incluye un frame anotado "antes/después".
3. **Modo oscuro first-class** para las pantallas del Backoffice: cada una
   tiene variante en canvas-night `#1C1C1C` (validando contraste del
   esmeralda, badges y tablas).
4. **Responsivo**: Backoffice con container útil 1312px/padding 64px
   (desktop), 2 columnas en tablet y 1 columna en móvil con orden
   priorizado. La PARTE E (storefront) es responsiva real 360px→1920px.
5. Nada de degradados, nada de tarjetas dentro de tarjetas, gaps
   consistentes (12/16/24/32) y focus-visible accesible en todo.
6. Todo autolayout, nombrado y medido; colores/textos desde los tokens.

════════════════════════════════════════════════════════════════════
# PARTE A — DASHBOARD DEL BACKOFFICE (HU012 / RF-07)
════════════════════════════════════════════════════════════════════

### A.1 Anatomía actual (base a mejorar, no a copiar)
1. **Bienvenida**: "Bienvenido, `admin@verodata.com`" (email en Geist Mono) +
   "Panel de control de VeroData Retail." + badge de rol mono (pill gris
   `#EDEDED`/`#707070`). Hairline debajo.
2. **4 stat cards** (borde `#DFDFDF`, radio 6px, padding 16, hover borde
   `#C7C7C7`; ícono 32×32 en caja `#FAFAFA`): Productos activos / Categorías
   activas / Stock bajo (ícono con tinte naranja si > 0) / Colaboradores.
3. **Analítica de ventas**: título + **segmented control** de rango
   (7d/14d/30d, activo = esmeralda con texto `#171717`) + botón "Actualizar".
   - **4 KPIs**: Ventas de hoy (mono), Pedidos de hoy, Ticket promedio (mono),
     Pedidos cancelados (**si > 0: borde `#DC2626` al 40% + valor rojo**).
   - **"Ingresos por día"** (card 2/3): barras esmeralda `#24B47E` radio
     superior 3px máx 28px, grilla punteada `#EDEDED` sin verticales, eje X
     fechas MM-DD, eje Y compacto, tooltip blanco con fecha + monto mono +
     N pedidos, cursor de hover `#FAFAFA`.
   - **"Pedidos por estado"** (card 1/3): dona 55%/85% separación 2°, borde
     blanco, con paleta fija: PENDIENTE `#B2B2B2` · PAGADO `#1A7F5A` ·
     EN CAMINO `#4ADE80` · ENTREGADO `#24B47E` · CANCELADO `#DC2626`; leyenda
     vertical con punto + etiqueta + cantidad mono derecha.
   - **Top productos** (mitad): tabla SKU mono / nombre truncado / unidades +
     ingresos mono derecha; filas hover `#FAFAFA`, máx 5.
   - **Stock crítico** (mitad): SKU mono / nombre / Stock actual / Mínimo /
     **Faltante en naranja semibold** + CTA esmeralda pequeño **"Reponer →"**
     (enlaza a Reposición precargada). Vacío: "Sin alertas de stock" + check.

### A.2 Mejoras a explorar (el corazón de esta parte)
1. **Jerarquía editorial**: la sección analítica como protagonista (más
   aire, títulos de bloque más fuertes); la bienvenida más compacta.
2. **KPIs con contexto**: delta % vs. periodo anterior (flecha verde/roja)
   y/o **sparkline** del rango dentro de cada KPI. (El delta aún no existe
   en el backend: diseña la aspiración, lo implementamos luego.)
3. **Ingresos por día**: explora barras vs. área con relleno esmeralda 10%,
   total del rango en la cabecera de la card y marcado del "hoy".
4. **Dona con centro**: total de pedidos en Geist Mono dentro del anillo;
   estados ordenados por volumen (no orden fijo).
5. **Top productos**: thumbnail 40×40 radio 6px + columna de tendencia ↑/↓.
6. **Stock crítico por severidad**: agotados primero con badge rojo
   **"AGOTADO"**, luego bajos en naranja; conserva "Reponer →".
7. **Ritmo**: gaps 12/16/24/32, máx 2 hairlines por sección, sin cards
   anidadas.
8. **Responsive**: 4→2→1 columnas; móvil ordena KPIs → ingresos → estados →
   top → stock.

### A.3 Datos de ejemplo (plausibles con la base real)
465 productos activos · 67 categorías · 6 con stock bajo · 3 colaboradores ·
69 pedidos no cancelados en 30 días · ventas del mes ≈ S/ 10,500 · Ventas de
hoy S/ 1,180.50 · 7 pedidos · ticket promedio S/ 152.40 · 1 cancelado
(tarjeta roja). Dona (69): ENTREGADO 38 · PAGADO 12 · EN CAMINO 8 ·
PENDIENTE 7 · CANCELADO 4. Top 1: `ML-MPE41175726` · 21 u · S/ 6,297.90.
Stock crítico: SKU con stock 1 / mínimo 5 / faltante 4.

════════════════════════════════════════════════════════════════════
# PARTE B — INVENTARIO DEL BACKOFFICE (HU010 / HU012 / HU023)
════════════════════════════════════════════════════════════════════
Página `/admin/inventario` con **3 pestañas** (patrón de tabs con hairline
inferior y texto activo `#171717` + indicador esmeralda): **Stock**, **Alertas**
y **Movimientos (kardex)**. Debajo de cada pestaña, barra de búsqueda con
placeholder contextual y filtros.

### B.1 Pestaña "Stock"
- Tabla densa: **Thumbnail** 40×40 radio 6px + nombre (2 líneas máx, con el
  nombre del modelo padre en 11px `#707070` debajo) · SKU (mono) · Categoría ·
  **Stock actual** (mono tabular) · **Stock mínimo** (mono) · **Estado** con
  badge pill: "Óptimo" (esmeralda suave), "Bajo" (naranja), "Agotado" (rojo).
- **Acción por fila**: botón fantasma "Ajustar" → **modal de ajuste**:
  producto con thumbnail + stock actual grande mono; inputs "Cantidad de
  movimiento" (entero, con toggle +/- o campo con signo) y "Motivo" (textarea,
  requerido ≥ 10 caracteres); nota: "El ajuste queda registrado en el kardex
  con tu usuario"; botones Volver / **Guardar ajuste** (esmeralda).
- Ordenable por stock y búsqueda por nombre/SKU.

### B.2 Pestaña "Alertas"
- Banner superior resumen: "N productos por debajo del mínimo" con ícono
  `Warehouse` naranja.
- Tabla: SKU mono · Producto + thumbnail · **Stock actual** / **Mínimo** /
  **Faltante** (naranja semibold, = mínimo − actual) · CTA por fila
  **"Reponer →"** (esmeralda, abre la reposición precargada).
- Vacío: check verde + "Sin alertas de stock. Todo por encima del mínimo."

### B.3 Pestaña "Movimientos (kardex)" — la joya, HU023
- **Filtros en fila**: Select de tipo ("Todos los tipos" / Ingresos
  (reposición) / Ventas / Ajustes manuales / Devoluciones), Select de producto
  (buscable, muestra SKU) y rango de fechas (desde–hasta). Botón limpiar
  filtros cuando hay alguno activo.
- Tabla paginada (10/25/50) con columnas: **Fecha** (dd MMM HH:mm, 11px) ·
  **SKU** (mono) · Producto (truncado) · **Tipo** con **badge pill de signo**:
  - `Ingreso` (ENTRADA_REPOSICION): borde/soft esmeralda, **+N** verde
    accesible `#1A7F5A` en mono.
  - `Venta` (SALIDA_VENTA): borde rojo suave, **−N** en rojo, mono.
  - `Ajuste` (AJUSTE): borde gris, **±N** en `#707070`, mono.
  - `Devolución` (SALIDA_DEVOLUCION): borde naranja suave, **−N** naranja, mono.
- Columnas **Cantidad con signo** (mono tabular) · **Stock resultante**
  (mono) · **Referencia/Motivo** (texto 12px: "Reposición ORD-…" o el motivo
  del operador; el código en mono) · **Usuario** (email 11px `#707070`).
- Regla de oro del kardex: **cada fila suma una historia** — el tooltip o la
  expansión de fila puede mostrar el detalle completo del movimiento.
- Vacío con filtros: "No hay movimientos con esos filtros" + limpiar filtros.

### B.4 Estados y variantes
Skeleton de tabla (filas grises), vacío por pestaña, error con reintento,
modal de ajuste en canvas-night, y la tabla del kardex en 1 columna móvil
(cards compactas: badge tipo + SKU + cantidad con signo + fecha).

════════════════════════════════════════════════════════════════════
# PARTE C — REPOSICIONES DEL BACKOFFICE (HU036 + deuda implementada)
════════════════════════════════════════════════════════════════════
Módulo `/admin/reposiciones` con **3 pantallas**:

### C.1 Historial
- Tabla: ID corto mono (primeros 8 del UUID) · Proveedor · **Estado badge**:
  `PENDIENTE` ámbar `#DD6B20` · `PARCIAL` ámbar oscuro `#B45309` (punto en
  el badge) · `RECIBIDO` esmeralda · `CANCELADO` rojo · Emisión · Arribo
  estimado · Unidades (mono) · **Costo total** (mono, S/).
- Fila clickable → detalle. Filtros: estado y proveedor (Selects) + paginación.

### C.2 Nueva orden (60/40: formulario + resumen sticky)
- **Datos**: Select proveedor · Fecha estimada de arribo (date) · **Toggle
  "El proveedor cotiza con IGV (18%) incluido"** (switch esmeralda; el texto
  de ayuda cambia: "se desglosa base + IGV por línea" vs "precio sin IGV
  desglosable") · Notas (textarea).
- **Líneas dinámicas**: tabla con Select de producto (formato
  "SKU · Nombre (stock N)") + costo unitario (input numérico) + cantidad +
  subtotal mono en vivo + eliminar fila. Botón "Agregar producto". Vacío:
  panel punteado "Aún no agregaste productos a esta orden" + CTA.
- **Resumen sticky** (aside): Líneas · Unidades · **de ello IGV (18%)**
  (solo si el toggle está activo; mono) · **Costo total** grande mono.
  Nota: "La orden nace en estado Pendiente. El stock no cambia hasta
  confirmar la recepción." Botón esmeralda "Guardar orden".

### C.3 Detalle de orden
- Cabecera: "Orden `a1b2c3d4`" mono + **badge de estado** + proveedor.
- Acciones según estado: **PENDIENTE**: "Cancelar orden" (fantasma) +
  "Confirmar Recepción de Mercadería" (esmeralda primario) · **PARCIAL**:
  "Recibir mercadería faltante" + banner ámbar "Recepción parcial: la orden
  puede seguir recibiendo mercadería faltante" · **RECIBIDO/PARCIAL**:
  "Adjuntar factura" (fantasma) · **CANCELADO**: banner rojo "El stock de la
  tienda no se modificó".
- **Datos de la orden**: grid de dt/dd — Proveedor, Emisión, Arribo
  estimado, Unidades totales (mono), Costo total (mono), **IGV del costo**
  (mono o "— (precio sin IGV)"), **Factura** (mono; con link al documento si
  tiene URL; "Sin adjuntar" en gris), Recibido, Creada, Notas.
- **Tabla de líneas**: SKU mono · Producto + atributos (11px gris) · **Costo
  unitario** (mono; debajo "base S/ X + IGV S/ Y" en 10px gris si desglosa) ·
  **Pedida** / **Recibida** / **Devuelta** (mono) · Subtotal (mono) ·
  columna acciones: botón fantasma **"Devolver"** cuando
  recibida > devuelta.
- **Modal devolución**: producto + "disponible para devolver: N ud." (mono),
  inputs Cantidad (entero) y Motivo (mín. 10 caracteres), aviso "El stock se
  resta y queda registrado en el kardex", botón peligro "Registrar
  devolución".
- **Modal factura**: Número de factura + URL del documento (opcional) +
  Guardar.
- **Modal cancelación**: motivo opcional + advertencia "no se sumará stock".

════════════════════════════════════════════════════════════════════
# PARTE D — CONTENIDO DE LA PORTADA, mini-CMS (HU034)
════════════════════════════════════════════════════════════════════
Página `/admin/contenido` con **4 pestañas**: **Hero** · **Cintillo** ·
**Banda editorial** · **Confianza** (las 3 primeras gestionan banners; la 4ª
edita los textos de la franja de confianza vía `sitio_config`).

- **Lista de banners** (por pestaña): card/tabla con **thumbnail de la
  imagen** 96×54 radio 6px · Título (+ **etiqueta/eyebrow** 11px encima en
  gris, solo HERO y Banda editorial) · **Vigencia** ("Siempre" o "12 nov –
  20 dic 2026", 11px mono) · Estado (badge Activo esmeralda / Inactivo
  gris) · Orden (mono) · acciones (Editar / Activar-Desactivar /
  Eliminar con confirmación).
- **Reordenar por arrastre**: handle de 6 puntos al hover de la fila;
  indicador de drop y transición 150ms.
- **Modal crear/editar banner**: campos Título · Etiqueta (solo HERO/Banda,
  máx 80) · Subtítulo · Texto del CTA · URL del CTA · **Imagen** (dropzone
  16:9 con preview) · Vigencia desde/hasta (2 dates, opcionales, con hint
  "vacío = siempre vigente") · Toggle Activo. Validación inline
  (aria-live) y los 4 estados al guardar.
- **Pestaña Confianza**: formulario de 3–4 ítems de texto de la franja
  (ícono + título + descripción) con preview inline de cómo se verá la
  franja en la portada.
- **Botón "Previsualizar portada"** en la cabecera: abre overlay con un
  mock de la portada pública usando el contenido real de las tablas.

════════════════════════════════════════════════════════════════════
# PARTE E — SEGUIMIENTO PÚBLICO DEL PEDIDO (única pantalla STOREFRONT)
════════════════════════════════════════════════════════════════════
Página pública `/seguimiento` en **tema Falabella** (blanco `#FFFFFF` sobre
`#F8FAFC`, azul `#2563EB`, texto `#0F172A`, montos en Geist Mono). Es la
ruta de los invitados: llega desde el correo y desde el botón "Rastrear mi
pedido" del checkout.

- **Estado inicial (vacío elegante)**: card centrada máx 560px con ícono
  `package` en círculo azul suave `#EFF6FF`, título 28px "Rastrea tu
  pedido", subtítulo "Ingresa el código de tu orden y el correo con el que
  compraste.", y el formulario:
  - Input "Código de orden" (auto-uppercase; placeholder `ORD-2026-XXXXX`;
    validación de patrón `ORD-AAAA-XXXXX` inline con mensaje rojo 13px).
  - Input "Correo de compra" (email; validación inline).
  - Botón primario azul "Consultar estado" (full width).
- **Resultado**: card con **código grande en Geist Mono** + **badge de
  estado** (paleta ya aprobada: PENDIENTE `#FEF3C7`/`#B45309` · PAGADO
  `#F0FDF4`/`#15803D` · EN CAMINO `#EFF6FF`/`#2563EB` · ENTREGADO
  `#F1F5F9`/`#475569` · CANCELADO `#FEF2F2`/`#DC2626`), fecha + método de
  pago + total mono + comprador abreviado ("Ana G.") + distrito + mini-
  resumen de ítems (hasta 2 thumbnails 56×56 + "+N más").
- **Timeline vertical** (el mismo patrón del paso 4 del checkout y de "Mis
  pedidos", reutilizar): PENDIENTE → PAGADO → EN CAMINO → ENTREGADO con
  check verde en completadas, punto azul en la actual, gris en futuras;
  CANCELADO se muestra como banner rojo con su motivo en lugar de timeline.
  Cada hito con fecha y hora.
- **Privacidad**: nunca se muestran datos completos del comprador (solo
  nombre abreviado y distrito). Si código+correo no coinciden: error
  genérico "No encontramos un pedido con esos datos" (sin revelar cuál de
  los dos falló).
- Skeleton durante la consulta (card con líneas grises animadas).
- Reutiliza el Header 3 niveles y el Footer del storefront (no rediseñar).

════════════════════════════════════════════════════════════════════
# ORGANIZACIÓN DEL ARCHIVO FIGMA (entregable final)
════════════════════════════════════════════════════════════════════
1. **Página "00 — Tokens & Setup"**: los tokens del JSON aplicados (colores,
   tipografías, radios, espaciados) + componentes base (badge, botón, input,
   select, tabla, modal, card, tabs, toggle, skeleton).
2. **Página "01 — Dashboard"**: frame 1440 éxito + 4 estados + KPI alerta +
   canvas-night + tablet/móvil + **frame anotado antes/después**.
3. **Página "02 — Inventario"**: 3 pestañas en éxito + kardex con los 4
   tipos de badge + modal de ajuste + vacíos + canvas-night.
4. **Página "03 — Reposiciones"**: historial + nueva (con y sin toggle IGV)
   + detalle en los 4 estados (PENDIENTE / PARCIAL / RECIBIDO / CANCELADO)
   + modales (devolución, factura, cancelación) + canvas-night.
5. **Página "04 — Contenido"**: 4 pestañas + modal de banner + drag state +
   preview de portada + canvas-night.
6. **Página "05 — Seguimiento (storefront)"**: vacío + consulta + resultado
   en los 5 estados de pedido + error genérico + skeleton + móvil 360px.
7. Todo con autolayout, nombres claros, y los 4 estados en cada pantalla.
8. Al terminar, el diario queda completo: Portada, Carrito+Checkout,
   Pedidos, Cuenta, **Dashboard, Inventario/Kardex, Reposiciones,
   Contenido y Seguimiento** — el 100% del producto.
