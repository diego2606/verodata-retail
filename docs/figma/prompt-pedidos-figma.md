# BRIEF: "Mis pedidos" (storefront) + "Pedidos" (backoffice) — HU022

## CONTEXTO
Diseña en Figma la última pieza del e-commerce VeroData Retail: la
trazabilidad del pedido (HU022). Son DOS mundos con DOS temas distintos que
ya existen en el proyecto: el **Storefront** (estilo Falabella, blanco +
azul #2563EB, Geist Mono para montos) y el **Backoffice** (skill
ui-backoffice-supabase: monocromático sobre blanco/canvas-night #1c1c1c,
acento esmeralda único #3ecf8e con texto oscuro #171717, radios 6px
`rounded-sm`, tablas densas, fuentes monospace para códigos). Nada de
mezclar estilos entre mundos.

## DECISIONES DE NEGOCIO (confirmadas)
1. El cliente solo CONSULTA sus pedidos (lectura; sin cancelar ni editar).
2. El backoffice avanza en cadena fija: PENDIENTE → PAGADO → EN_CAMINO →
   ENTREGADO, con CANCELADO como salida especial que exige motivo.
3. El INVITADO revisa su pedido en una página pública de seguimiento con
   código ORD + correo del comprador.
4. "Mis pedidos" es una PESTAÑA más del perfil del cliente
   (Datos / Direcciones / Configuración / Mis pedidos).
5. Cada cambio de estado dispara CORREO al cliente (la UI muestra el
   correo como actividad, sin diseñar la plantilla del email aquí).
6. Backoffice: ADMIN y SUPER_ADMIN ambos ven y gestionan pedidos.

## PARTE A — STOREFRONT (tema Falabella)

### A1. Pestaña "Mis pedidos" en el perfil (/cuenta/perfil)
- El perfil ya tiene navegación por secciones (Datos personales,
  Direcciones, Configuración). Agregar la cuarta pestaña "Mis pedidos"
  con ícono `package` (mismo patrón de pestañas existente).
- Vista: lista de tarjetas de pedido, una por pedido, apiladas (gap 16):
  - Cabecera de tarjeta: fila con "Pedido" + código en **Geist Mono
    700 16px** (ej. ORD-2026-A98CE) a la izquierda; a la derecha el
    **badge de estado** con pastilla radio 999:
    - PENDIENTE: fondo #FEF3C7, texto #B45309.
    - PAGADO: fondo #F0FDF4, texto #15803D.
    - EN_CAMINO: fondo #EFF6FF, texto #2563EB.
    - ENTREGADO: fondo #F1F5F9, texto #475569.
    - CANCELADO: fondo #FEF2F2, texto #DC2626.
  - Línea de fecha: "19 nov 2026 · Tarjeta · S/ 360.00 · Incluye IGV"
    (monto en Geist Mono).
  - Mini-resumen de ítems: hasta 2 thumbnails 56×56 radio 8 + texto
    "Court Essential · Unisex × 1" y un "+N más" si hay más.
  - Acción: botón/link "Ver detalle →" 13px/600 #2563EB.
- Estado vacío: "Aún no tienes pedidos" + botón azul "Explorar la tienda"
  (patrón de la bolsa vacía).
- Skeleton idéntico a las tarjetas mientras carga.
- Página: padding igual al perfil actual, contenedor 1312px/64px.

### A2. Detalle del pedido (expandible o vista propia — elegir la que
meljor se integre con el perfil existente)
- Cabecera: código mono grande + badge de estado + fecha completa.
- Timeline vertical de estados (mismo componente del paso 4 del
  checkout, ahora con 5 etapas): PENDIENTE → PAGADO → EN CAMINO →
  ENTREGADO; CANCELADO se muestra como banner rojo en vez de timeline,
  con el motivo si existe.
  - Etapa actual: punto azul #2563EB + texto 600; etapas futuras gris
    #94A3B8; etapa completada: check verde #15803D.
- Snapshot del comprador (leído, gris): "Enviar a: Av. José Larco 123,
  dep. 402, Miraflores, Lima, Lima — Ana García · DNI 87654321".
- Ítems: filas ItemBolsaCompacto en SOLO LECTURA (foto 80×80, nombre,
  variante, precio mono, "Cantidad: n").
- Resumen: Subtotal / Envío (GRATIS verde o S/ 9.90) / TOTAL mono 26px /
  "Incluye IGV" + método de pago con nota "Pago procesado por Culqi".
- Sin botones de acción (solo lectura). Link "Volver a Mis pedidos".

### A3. Seguimiento público para invitados (/seguimiento)
- Página pública SIN sesión, dentro del header del storefront, contenedor
  angosto del checkout (1240px).
- Hero simple: "Sigue tu pedido" 32px/700 + texto "Ingresa el código de
  tu orden y el correo con el que compraste.".
- Formulario 2 campos: "Código de orden" (placeholder ORD-2026-XXXXX,
  mono) + "Correo electrónico" + botón azul h48 "Consultar estado".
- Resultado (misma página, debajo): versión compacta del detalle A2 —
  código, badge, timeline y resumen SIN datos sensibles completos
  (mostrar solo nombre abreviado y distrito de entrega).
- Errores: "No encontramos un pedido con ese código y correo" (banner
  naranja/rojo suave). Validación inline: código con patrón
  ORD-AAAA-XXXXX y correo con formato.
- Con esto el invitado no necesita cuenta (decisión de negocio 3).

## PARTE B — BACKOFFICE (tema monocromático esmeralda)

### B1. Página "Pedidos" (/admin/orders — reemplaza el placeholder)
- Sidebar del backoffice: ítem "Pedidos" con ícono `shopping-bag`, a la
  altura de Inventario (visible para ADMIN y SUPER_ADMIN).
- Título de página: "Pedidos" + subtítulo "Órdenes de venta y su
  trazabilidad de estados.".
- Barra de filtros (estilo UsersPage/InventoryPage): búsqueda por código
  o documento (placeholder "Buscar por código ORD o documento…",
  monospace para el input si aplica), select de estado
  (Todos/PENDIENTE/PAGADO/EN_CAMINO/ENTREGADO/CANCELADO), select de
  método de pago (Todos/TARJETA/YAPE_PLIN), y paginación.
- **Tabla densa** (patrón backoffice): columnas Código (mono),
  Comprador (nombre + documento apilados), Fecha, Total (mono, alineado
  derecha), Método, **Estado** (badge pastilla con los mismos colores
  semánticos del storefront pero radiados 6px: pendiente ámbar, pagado
  esmeralda #3ecf8e/#171717, en camino azul tenue sobre canvas dark,
  entregado gris, cancelado rojo tenue), Acciones (link "Detalle").
- Filas con hover sutil; vacío filtrado: "Ningún pedido coincide con los
  filtros aplicados." + Limpiar filtros; vacío real: empty state con
  acción al catálogo.
- Skeleton de tabla idéntico mientras carga.

### B2. Detalle / gestión del pedido (drawer o página — drawer recomendado)
- Drawer lateral derecho 480px sobre la tabla (patrón Modal existente del
  backoffice, radios 6px, fondo #ffffff sobre canvas-night con overlay).
- Contenido:
  - Cabecera: código mono 18px + badge de estado + botón cerrar (X).
  - Snapshot del comprador en bloque gris claro (#f8fafc, radio 6):
    nombres, documento, correo, teléfono, dirección de envío completa.
  - Ítems: tabla mini con SKU (mono), nombre, cantidad, precio
    histórico y subtotal (mono, derecha).
  - Resumen: Subtotal / Envío / Total (mono) / Comprobante
    (BOLETA o FACTURA + RUC si existe) / Método + referencia de pago
    (ID Culqi en mono, con icono de copiar).
  - **Timeline de estados** con quién y cuándo: cada transición como
    fila "PAGADO — por Culqi · 19 nov 2026 14:32" / "EN CAMINO — por
    admin@verodata.com · 20 nov 2026 09:15" (la actividad es auditable).
- **Acciones según estado (cadena fija)**:
  - PENDIENTE → botón "Marcar PAGADO" (esmeralda) + botón secundario
    "Cancelar" (borde rojo).
  - PAGADO → botón "Marcar EN CAMINO".
  - EN CAMINO → botón "Marcar ENTREGADO".
  - ENTREGADO / CANCELADO → sin acciones (solo consulta).
  - Regla visible en la UI: "Los estados avanzan en orden y no se
    pueden revertir."
- **Cancelar exige motivo**: al pulsar Cancelar, modal de confirmación
  (patrón Modal del backoffice) con textarea "Motivo de cancelación"
  (obligatorio, mínimo 10 caracteres) y nota "Se notificará al cliente
  por correo. El stock no se restaura automáticamente: ajustar en
  Inventario si aplica.".
- Cada acción dispara confirmación inline y mensaje de éxito/fallo del
  sistema (toast del backoffice).

## ESTADOS Y MICROINTERACCIONES (obligatorios en cada pantalla)
- Skeletons idénticos a la data final (tarjetas en storefront, filas de
  tabla en backoffice).
- Badges de estado con transición de color al refrescar.
- Botones con estados normal/hover/disabled/loading (en backoffice el
  botón de transición muestra spinner "Actualizando…").
-Errores con reintento; vacíos con llamada a la acción.
- Accesibilidad: badges con aria-label del estado completo; timeline con
  aria-current en la etapa activa.

## ENTREGABLES
- Storefront: pestaña Mis pedidos, tarjetas de pedido, detalle con
  timeline, seguimiento público, vacíos/skeletons.
- Backoffice: página Pedidos con filtros y tabla, drawer de detalle con
  snapshot/ítems/timeline, botones de transición por estado, modal de
  cancelación con motivo, badges y estados de carga.
- Componentes con variantes y auto-layout en todo; reutilizar los estilos
  ya definidos de cada tema (nada de estilos paralelos).
