# BRIEF: "Dashboard" del Backoffice — HU012 / RF-07 (sección analítica)

## CONTEXTO
Diseña en Figma el **Dashboard del Backoffice** de VeroData Retail: la primera
pantalla que ve el personal al entrar a `/admin`. Es un diseño **único en el
tema Backoffice** (skill ui-backoffice-supabase): monocromático sobre blanco
`#FFFFFF` / canvas-night `#1C1C1C`, **acento esmeralda único `#3ECF8E`** con
texto oscuro `#171717` sobre él, radios técnicos de **6px** (`rounded-sm`),
tablas densas con hairlines `#DFDFDF` y **Geist Mono** para códigos SKU,
códigos de orden y montos tabulares. Nada de colores decorativos: el único
color es el esmeralda (+ rojo `#DC2626` solo para alertas y cancelados).

Los tokens importables están en `docs/figma/verodata-tokens.json`
(Tokens Studio, tema `backoffice`). El sidebar y el topbar del Backoffice
**ya existen**: no los rediseñes, solo muéstralos como contexto alrededor
del contenido (container útil 1312px, padding 64px).

## DECISIONES DE NEGOCIO (confirmadas)
1. El dashboard tiene **dos capas**: (a) resumen del sistema de 4 tarjetas y
   (b) **sección analítica de ventas** con selector de rango (7 / 14 / 30 días).
2. Todas las métricas de ventas se calculan sobre **precios históricos
   congelados** de `pedido_items` (nunca sobre precios actuales del catálogo).
3. El KPI "Pedidos cancelados" es un **semáforo de negocio**: si es mayor a 0
   la tarjeta se pinta en rojo (meta del proyecto: < 1% de sobreventa).
4. El bloque "Stock crítico" enlaza directo a **Reposiciones**
   (`/admin/reposiciones/nueva?producto_id=…`): de la alerta a la orden de
   compra en un clic.
5. ADMIN y SUPER_ADMIN ven lo mismo (sin diferencias de rol en esta pantalla).

## OBJETIVO: MEJORAR LO QUE YA EXISTE (no copiarlo)
La pantalla **ya está implementada** con esta anatomía: bienvenida con email
+ badge de rol, 4 stat cards (productos activos, categorías, stock bajo,
colaboradores), sección analítica con segmented control 7/14/30, 4 KPIs,
barras "Ingresos por día" (`#24B47E`), dona "Pedidos por estado", tabla de
top productos y tabla de stock crítico. **Tu trabajo es elevar ese diseño,
no replicarlo.** Mantén el ADN del sistema (esmeralda único, radios 6px,
Geist Mono, tablas densas, 4 estados obligatorios) y mejora:

1. **Jerarquía visual**: hoy todo compite al mismo nivel. Propón una
   composición editorial: el bloque analítico como protagonista (más aire,
   títulos de bloque más fuertes, la bienvenida más compacta y funcional).
2. **KPIs con contexto**: agrega a cada KPI una **comparación vs. el periodo
   anterior** (delta % con flecha verde/roja) y/o una **sparkline** de la
   serie del rango dentro de la tarjeta. (Si el backend aún no entrega el
   delta, diseña la aspiración: luego lo implementamos.)
3. **Ingresos por día**: explora barras vs. área con relleno esmeralda al 10%,
   totales del rango en la cabecera de la card, y marcado del "hoy".
4. **Dona con centro**: número total de pedidos en el centro del anillo
   (Geist Mono) y estados ordenados por volumen (no por orden fijo).
5. **Top productos**: agrega thumbnail 40×40 radio 6px y columna de
   tendencia (↑/↓ frente al rango anterior) si aplica.
6. **Stock crítico**: ordena por **severidad** (agotado primero, con badge
   rojo "AGOTADO"; luego bajo stock en naranja) y manten el CTA "Reponer".
7. **Ritmo y densidad**: gaps consistentes (12/16/24), máximo 2 líneas de
   hairline por sección, sin tarjetas dentro de tarjetas.
8. **Modo oscuro (canvas-night) como variante first-class**, no un regalo:
   valida contraste del esmeralda, charts y tablas en `#1C1C1C`.
9. **Responsivo real**: 1312px container → 2 columnas (tablet) → 1 columna
   (móvil) con el orden priorizado: KPIs → ingresos → estados → top → stock.

## ESTRUCTURA DE LA PANTALLA (base actual, a mejorar en Figma)

### 1. Encabezado de bienvenida
- Fila: a la izquierda "Bienvenido, `admin@verodata.com`" (email en **Geist
  Mono**) + subtítulo "Panel de control de VeroData Retail."; a la derecha
  un **badge de rol** mono pequeño: pill gris `#EDEDED` texto `#707070`
  ("ADMIN" o "SUPER_ADMIN").
- Debajo, un hairline de 1px `#DFDFDF` separa el encabezado del contenido.

### 2. Resumen del sistema — 4 cards en grilla (4 columnas desktop, 2 móvil)
Card blanca, borde `#DFDFDF`, radio 6px, padding 16px, **hover: borde
`#C7C7C7`**. Estructura interna: ícono 32×32 en caja gris `#FAFAFA` con
borde hairline (lucide: `Package`, `Layers`, `Warehouse`, `Users`) + etiqueta
13px `#707070` + valor grande 24px `#171717` + sublabel 11px `#B2B2B2`.
Contenido:
- **Productos activos** — "en catálogo"
- **Categorías activas** — "en el árbol"
- **Stock bajo** — "productos con alerta" (si > 0, el ícono/caja lleva tinte
  naranja `#DD6B20` suave)
- **Colaboradores** — "usuarios internos"

### 3. Sección analítica — título de bloque "Analítica de ventas"
Fila de controles a la derecha del título: **segmented control** de rango
(7d / 14d / 30d, activo = pill esmeralda con texto `#171717`) + botón
secundario "Actualizar" (borde hairline, radio 6px).

#### 3.1 Fila de KPIs — 4 cards (misma anatomía que las del resumen)
- **Ventas de hoy** — monto en Geist Mono 24px semibold (ej. "S/ 1,180.50")
- **Pedidos de hoy** — entero grande + sublabel "recibidos hoy"
- **Ticket promedio** — monto mono (ej. "S/ 152.40")
- **Pedidos cancelados** — entero; **si > 0: borde `#DC2626` al 40% y valor
  en rojo** con sublabel "requieren atención"

#### 3.2 "Ingresos por día" (card ancha, 2/3 del ancho)
- Card blanca con borde hairline y padding 12px; título de bloque 15px/600.
- **Gráfico de barras** (recharts): barras esmeralda `#24B47E`, radio superior
  3px, máx 28px de ancho; grilla punteada horizontal `#EDEDED` (sin líneas
  verticales); eje X con fechas `MM-DD` 10px `#707070`; eje Y compacto
  ("1.2k") 10px; **tooltip**: card blanca borde hairline con fecha, monto en
  mono y "N pedidos"; cursor de hover: columna suave `#FAFAFA`.
- Días sin ventas existen y se ven (barras ausentes, eje continuo).

#### 3.3 "Pedidos por estado" (card 1/3 del ancho, a la derecha)
- **Dona** (anillo interior 55%, exterior 85%, separación 2°, borde blanco)
  con la paleta fija:
  - PENDIENTE `#B2B2B2` · PAGADO `#1A7F5A` · EN CAMINO `#4ADE80` ·
    ENTREGADO `#24B47E` · CANCELADO `#DC2626`
- Debajo, **leyenda** vertical con punto de color 10px + etiqueta 12px +
  cantidad en mono alineada a la derecha.
- Tooltip de la dona: "PAGADO — 41 pedidos (55%)".

#### 3.4 Fila final — dos cards a mitades
- **Top productos** (izquierda): tabla densa 3 columnas — SKU (mono 11px),
  Nombre (13px, truncado 1 línea), Unidades + Ingresos (mono, alineado
  derecha). Encabezado uppercase 10px tracking-widest `#707070`. Filas
  separadas por hairline `#EDEDED`, hover `#FAFAFA`. Máx 5 filas.
- **Stock crítico** (derecha): misma anatomía — SKU mono + nombre + columnas
  "Stock actual" / "Mínimo" / **"Faltante" en naranja `#DD6B20` semibold**.
  Fila con hover que muestra a la derecha el link/botón pequeño esmeralda
  **"Reponer →"** (va a la orden de reposición precargada).
  Estado vacío de esta card: "Sin alertas de stock" + ícono check verde.

## ESTADOS OBLIGATORIOS (los 4, en toda la pantalla)
1. **Skeleton** idéntico a cada card (cajas grises `#EDEDED` animadas, mismas
   formas y medidas; el gráfico muestra barras grises planas).
2. **Vacío**: la sección analítica muestra "Aún no hay ventas en este rango"
   con CTA secundario "Ver catálogo" (el stock crítico vacío usa su estado
   propio descrito arriba).
3. **Error con reintento**: banner rojo suave `#FEF2F2`/`#DC2626` + botón
   "Reintentar" (borde hairline).
4. **Éxito**: la composición completa de 3.x.

## MICROINTERACCIONES
- Hover de cards: borde `#C7C7C7` + transición 150ms.
- Tooltip del gráfico: aparece con fade 100ms, sigue la columna.
- Cambio de rango: los gráficos re-renderizan sin "saltar" el layout
  (misma altura 256px en ambos charts).
- "Reponer →" con subrayado al hover.

## DATOS DE EJEMPLO PARA LOS FRAMES (plausibles con la base real)
- Resumen: 465 productos activos, 67 categorías, 6 con stock bajo, 3 colaboradores.
- Rango 30 días: **69 pedidos no cancelados**, ventas del mes ≈ S/ 10,500;
  Ventas de hoy S/ 1,180.50 · 7 pedidos · ticket promedio S/ 152.40 ·
  1 pedido cancelado (tarjeta en rojo).
- Dona (69 pedidos): ENTREGADO 38 · PAGADO 12 · EN CAMINO 8 · PENDIENTE 7 ·
  CANCELADO 4.
- Top productos (SKUs con formato real): `ML-MPE41175726` · "Producto ML #1"
  · 21 u · S/ 6,297.90; `ML-MLM863…` etc.
- Stock crítico: SKU con stock 1 / mínimo 5 / faltante 4 (naranja).

## ENTREGABLES
1. **Frame desktop 1440px** del dashboard completo (éxito, rango 30d).
2. Estados: skeleton, vacío, error (misma pantalla, 3 variaciones).
3. KPI "Pedidos cancelados" en variante normal y en alerta roja.
4. **Frame "antes / después"** (o página anotada) señalando qué mejoraste
   respecto a la implementación actual descrita arriba.
5. Componentes sueltos ordenados en la página: KpiCard (normal + alerta +
   variante con sparkline), StatCard, segmented control de rango, tabla de
   top productos con thumbnails, tabla de stock crítico con fila-hover y
   CTA "Reponer", tooltip del gráfico, leyenda de la dona.
6. **Variante canvas-night** `#1C1C1C` del dashboard completo (first-class).
7. Versión tablet (2 columnas) y móvil (1 columna) del bloque analítico.
8. Todo nombrado y autolayout; colores/textos tomados de los tokens
   (`verodata-tokens.json`, tema `backoffice`).
