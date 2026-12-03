# BRIEF: Diseño del flujo completo de Carrito y Checkout — "VeroData Retail"

## CONTEXTO
Diseña en Figma el flujo completo de Carrito de Compras y Checkout para una tienda
e-commerce peruana multicategoría (estilo Falabella + Amazon + Nike). El diseño debe
continuar visualmente con el Storefront ya existente: misma paleta, misma tipografía,
mismos componentes y mismo header. Nada de estilos nuevos inventados.

## IDENTIDAD VISUAL (OBLIGATORIA — reutilizar del design system existente)
- Canvas base: fondo gris tenue #f8fafc (slate-50); tarjetas y contenedores blanco #ffffff.
- Color de acción: azul corporativo #2563EB (botones "Continuar al pago", "Pagar ahora")
  o negro #0F172A para CTAs primarios. Un solo color de acción, nada multicolor.
- Señalética comercial:
  - Precio de oferta: rojo #dc2626 en negrita.
  - Precio regular: gris #94a3b8 tachado.
  - Badges de descuento: pastilla ("-40%") verde o roja.
  - Badges de envío rápido: "Llega Mañana".
- Tipografía del sistema existente; títulos jerárquicos audaces, precios prominentes.
- Radios suaves (8px), sombras discretas, densidad comercial alta, espacios ajustados.
- Moneda: Soles peruanos, formato "S/ 1,299.90" siempre.
- Iconografía: Lucide (lupa, bolsa/carrito, pin de ubicación, camión, candado).

## ESTRUCTURA DEL HEADER (no rediseñarlo, integrarlo)
Header de 3 niveles ya existente: top utility bar (Ayuda, Venta telefónica),
navegación principal con buscador central prominente y botón de lupa en pastilla
oscura, cuenta ("Hola, [Usuario]") e ícono de carrito con badge numérico; sub-bar
de ubicación "Entrega en: [Distrito]" con pin. El ícono del carrito debe verse
ACTIVO (badge con número) en todas las pantallas del flujo.

## PANTALLAS A DISEÑAR

### 1. Mini-carrito (drawer lateral / flyout)
Se abre al agregar un producto (hover/click en el ícono del header).
- Panel deslizante desde la derecha, ancho ~400px, fondo overlay.
- Lista de ítems: thumbnail 1:1, nombre a 2 líneas, variante, precio oferta en rojo
  con precio regular tachado, stepper de cantidad (- 1 +), botón "Eliminar" sutil.
- Línea "Llega Mañana" por ítem con envío rápido.
- Footer pegajoso (sticky): Subtotal, botón azul "Ver mi bolsa / Ir a pagar",
  link "Ver carrito completo".
- Scroll interno si hay muchos ítems.

### 2. Página Carrito (/carrito) — estado con productos
- Título "Mi bolsa" + contador de ítems.
- Dos columnas: izquierda lista de ítems (misma tarjeta del flyout, más espacio),
  derecha RESUMEN DE COMPRA sticky en tarjeta blanca: subtotal, costo de envío
  (ej. "S/ 9.90" o "GRATIS" en verde si supera S/ 99), TOTAL en negrita grande,
  botón primario "Continuar con el pago", sellos de confianza (compra protegida,
  devoluciones, Yape/Plin/Visa/Mastercard mini-logos).
- Por ítem: stepper con validación (no permitir cantidad > stock; al llegar al
  máximo mostrar "Últimas N unidades" en naranja y deshabilitar el botón +).
- Link "Agregar más productos" y productos sugeridos abajo ("Completa tu compra").

### 3. Carrito vacío (empty state)
- Ilustración simple de bolsa vacía, texto "Tu bolsa está vacía",
  botón azul "Explorar la tienda". Sin botón de pagar.

### 4. Modal de fusión de carrito
Al iniciar sesión con carrito anónimo: modal blanco "¿Unimos tu bolsa?"
explicando que los productos del navegador se sumarán a su cuenta, con validación
de stock (si un ítem excede stock, mostrar advertencia y ajuste). Botones
"Unir y continuar" (azul) / "Mantener solo mi bolsa guardada" (secundario).

### 5. CHECKOUT — Wizard de 3 pasos + confirmación
Indicador de pasos horizontal arriba: 1 Bolsa → 2 Entrega → 3 Pago → ✓ Confirmación,
con pasos completados en azul y clicables para volver.

#### Paso 2 — Entrega
- Modo dual: radio "Ya tengo cuenta" (login inline con correo/contraseña) y
  radio "Comprar como invitado" (destacado, sin fricción, sin contraseña).
- Formulario del comprador: nombres, apellidos, tipo de documento
  (DNI / PASAPORTE / CARNET EXTRANJERÍA en select), número de documento,
  correo, teléfono. Validación inline con mensajes en rojo bajo el campo.
- Envío: lista de direcciones guardadas (radio cards) con la PRINCIPAL
  preseleccionada; opción "+ Nueva dirección" que despliega formulario
  (departamento / provincia / distrito / dirección / referencia) y botón
  "Seleccionar ubicación en el mapa" con preview del mapa.
- Barra de resumen del pedido colapsada arriba (ítems, total parcial).
- Botón "Continuar al pago".

#### Paso 3 — Pago (requisito crítico: logos OFICIALES)
Selector de método de pago como radio-cards apiladas, cada una con su LOGO OFICIAL
a color (usar assets de marca reales de los bancos/billeteras; NO dibujar logos
aproximados ni genéricos; si no hay asset, dejar un placeholder rectangular gris
etiquetado "LOGO OFICIAL — reemplazar"):

  a) YAPE — logo oficial morado/verde. FLUJO TOKENIZADO vía pasarela
     (Mercado Pago Checkout API o Culqi, sandbox): al seleccionar, mostrar
     campo "Número de celular" y campo "Código de aprobación (6 dígitos)"
     con ayuda contextual "Encuentra el código en tu app Yape, luego de
     aprobar el pago" + texto "Validación automática al instante".
     ⚠️ NO diseñar pantallas de QR ni "Nº de operación": el cobro se procesa
     por API y si es aprobado el pedido pasa a PAGADO automáticamente.
     Estados del formulario: validando (spinner), aprobado (check verde),
     rechazado (banner rojo con reintento y aviso de verificar código OTP).
  b) PLIN — logo oficial azul. Igual que Yape (celular + OTP 6 dígitos) si
     la pasarela elegida lo soporta; si no, dejar la card con estado
     "Próximamente" deshabilitada.
  c) TARJETA DE CRÉDITO/DÉBITO — logos oficiales Visa, Mastercard, American
     Express y marcas de cuotas en la cabecera del card. Formulario:
     número de tarjeta (formato 0000 0000 0000 0000 con detección de marca
     y logo dinámico), vencimiento MM/AA, CVV con tooltip "3 dígitos al
     reverso", nombre del titular, select de cuotas ("1 cuota sin interés",
     "3 cuotas sin interés", etc. — UI visual; el cálculo real lo resuelve
     la pasarela), íconos de seguridad PCI + candado y leyenda "No
     almacenamos los datos de tu tarjeta: se tokenizan en la pasarela".
     Nota: "Pedido confirmado al instante" (approved → PAGADO).
  d) TRANSFERENCIA BANCARIA — logos oficiales de bancos (BCP, Interbank,
     Scotiabank, BBVA) en gris/color con CCI de ejemplo y botón "Copiar CCI".
     Nota: "Pedido quedará PENDIENTE hasta validar".
  e) EFECTIVO CONTRA ENTREGA — ícono de billetes, texto explicativo
     ("Paga en efectivo al recibir tu pedido"), nota "Pedido quedará PENDIENTE".

- Resumen sticky a la derecha con total, desglose y botón final
  "Pagar S/ XXX.XX" con candado.
- Estados de error de pago: tarjeta rechazada (banner rojo con reintento).

### 6. Confirmación de pedido
- Pantalla de éxito: check circular verde animado, "¡Pedido confirmado!",
  código de orden grande en monoespaciado "ORD-2026-XXXXX",
  resumen: método de pago elegido (con su logo oficial), total, dirección de
  entrega, timeline de estados (Pendiente → Pagado → Preparado → En camino →
  Entregado) con el estado actual resaltado, botón "Seguir comprando" y
  "Ver mis pedidos". Si fue tarjeta o Yape/Plin APROBADO: "Pedido PAGADO"
  (sin banner de validación). Si fue transferencia o efectivo contra
  entrega: banner naranja "Tu pedido está PENDIENTE de validación, te
  avisaremos por correo".

## ESTADOS Y MICROINTERACCIONES (obligatorios en cada pantalla)
- Skeleton loaders idénticos a la data final (mientras carga el carrito).
- Animación del badge del carrito al agregar producto (+1 con pulso).
- Feedback inmediato al cambiar cantidad (subtotal recalculado en vivo).
- Error de stock insuficiente: mensaje inline rojo por ítem afectado.
- Botones con estados: normal, hover, disabled (gris, cursor no permitido), loading.
- Modal de seguridad tras 3 intentos fallidos de login en el checkout: alerta con
  "¿Olvidaste tu contraseña?" y bloqueo temporal de 5 min con contador.

## ANEXO: COMPONENTE BASE "ItemBolsa" (aprobado por el equipo — reutilizar tal cual)
Patrón validado de la tarjeta de producto dentro de la bolsa. TODA vista del
carrito debe reusar este componente, no rediseñarlo.

- Contenedor: flex row, padding 24, gap 16, fondo #FFFFFF, borde 1px #E2E8F0,
  radio 8px. Altura en Hug (nunca fija), ancho en Fill.
- Fotografía: 124×124, radio 8px, imagen cuadrada 1:1 del producto.
- Columna detalle (Fill, gap 6):
  - Categoría ("POLOS DE ALGODÓN"): Inter 10px/500, #475569, mayúsculas.
  - Título ("Polo Everyday · Hombre"): Inter 16px/600, #0F172A.
  - Variante ("Azul marino · Talla M"): Inter 12px/400, #475569.
  - Fila precios (gap 10): oferta "S/ 59.90" Geist Mono 700 18px #DC2626;
    regular "S/ 99.90" Geist Mono 400 12px tachado #94A3B8.
    Variante con descuento: badge pastilla "-40%" fondo #DC2626 texto blanco.
  - Fila envío (gap 6): ícono camión 16px + "Llega Mañana" Inter 12px/500,
    ambos #15803D.
- Columna acciones (136px fija, column, gap 10):
  - Stepper 110×38, borde #E2E8F0, radio 8: botones 36×36 (− y +), cantidad
    Inter 14px/600 #0F172A centrada.
    - Estado normal: botones fondo blanco, ícono #0F172A.
    - Stock máximo: botón + fondo #F1F5F9 con ícono #94A3B8 (deshabilitado) y
      aviso "Última 1 unidad" Inter 11px/500 #B45309 debajo.
  - Link "Eliminar producto": Inter 12px/500 #475569 (hover #DC2626).
- Variantes del componente: Default / Stock máximo / Hover eliminar /
  Con descuento / Envío estándar (sin "Llega Mañana", mostrar "Envío S/ 9.90").

### Tokens confirmados del sistema (usarlos en todas las pantallas nuevas)
Borde #E2E8F0 · Superficie deshabilitada #F1F5F9 · Tinta #0F172A ·
Secundario #475569 · Apagado #94A3B8 · Oferta #DC2626 · Éxito/envío #15803D ·
Aviso stock #B45309 · Inter (UI) + Geist Mono (precios/números) · Radio 8px ·
Padding de tarjeta 24 · Gaps 6/10/16.

## ANEXO 2: MINI-CARRITO / DRAWER (patrón aprobado por el equipo)
Drawer de 400px de ancho superpuesto al contenido (bajo el header), fondo
blanco, padding 24, gap 20. Alturas en Hug con límite de viewport; solo la
lista hace scroll (gap 20, separadores 1px #E2E8F0 entre ítems).

- Header: "Mi bolsa (2)" Inter 700 24px #0F172A + botón cerrar 32×32 (X 1.7px
  #0F172A). El badge numérico del header principal se sincroniza con el total.
- Toast de éxito (temporal, autodescartable ~4s, overlay; no desplaza el
  layout): fondo #F0FDF4, radio 8, padding 14, check 18px + texto 13px/500,
  ambos #15803D: "Agregaste un producto a tu bolsa".
- Ítem compacto — COMPONENTE "ItemBolsaCompacto" (sin borde de tarjeta):
  - Foto 80×80 radio 8 (imagen cuadrada 1:1).
  - Detalle (Fill, gap 6): categoría 10px/500 #475569; título 14px/600
    #0F172A; variante 12px #475569; precios gap 10 (oferta Geist Mono 700
    15px #DC2626 + regular Geist Mono 12px tachado #94A3B8); envío con
    camión 16px + "Llega Mañana" 12px/500, ambos #15803D.
  - Acciones en fila space-between: stepper 110×38 (igual al ItemBolsa) y
    link "Eliminar producto" 12px/500 #475569.
  - Variantes: Default / Stock máximo (+ deshabilitado #F1F5F9 + aviso
    ámbar "Última 1 unidad") / Stock disponible visible ("Stock disponible"
    11px #475569) / Con descuento (badge "-40%" pastilla #DC2626).
- Footer del drawer:
  - Fila subtotal: "Subtotal (2 productos)" Inter 14px/500 #0F172A + total
    Geist Mono 700 22px #0F172A.
  - Línea de ahorro: "Estás ahorrando" 13px/500 + monto 14px/600, verde
    #15803D.
  - Línea de envío con DOS estados: verde "Envío GRATIS · Compras mayores a
    S/ 99.00" (umbral superado) o neutra #475569 "Te faltan S/ XX.XX para
    envío GRATIS" (pendiente de umbral).
  - CTA primario: botón azul #2563EB, alto 48, radio 8, texto blanco
    14px/600 "Continuar con el pago".
  - Link centrado 13px/600 #2563EB "Ver carrito completo".
  - Legal: candado 16px #475569 + "Compra segura. Precios incluyen IGV."
- Variantes del drawer: Con productos / Bolsa vacía (mensaje "Tu bolsa está
  vacía" + botón "Explorar la tienda", sin lista ni footer) / Con toast /
  Sin toast.
- El footer completo con desglose de envío y TOTAL grande va en la página
  /carrito, no en el drawer (allí el subtotal simple es aceptable).

## ANEXO 3: HEADER STOREFRONT (spec canónica con medidas, aprobada por el equipo)
Header de 3 niveles + promo bar. Todo el flujo de carrito/checkout usa ESTE
header; no rediseñarlo en ninguna pantalla nueva.

1. Utility bar (33px, bg #F8FAFC, padding 9px 64px): promesa a la izquierda,
   enlaces Ayuda / Seguimiento / Venta telefónica a la derecha; Inter 12px/400
   #475569.
2. Barra principal (88px, blanco, padding 0 64px, gap 58):
   - Logo: cuadrado 36×36 bg #0F172A radio 8 con ícono chevrons blanco 2.5px +
     "VeroData" Inter 26px/400 #0F172A + "Retail" Inter 9px/600 #475569.
   - Buscador (Fill): h48, bg #F8FAFC, borde 1px #E2E8F0, radio 999; texto
     15px #475569; botón circular #0F172A 40×40 con lupa blanca 1.7px.
   - Cuenta: ícono user 24px #0F172A + dos líneas: "Invitado"/nombre 12px
     #475569 y "Acceso" 14px/600 #0F172A.
   - Bolsa: carrito 25px #0F172A con badge 18px circular bg #2563EB, número
     Geist Mono 700 10px blanco.
3. Barra de navegación (52px, bordes 1px #E2E8F0 arriba/abajo, padding 0 64px,
   space-between): "☰ Categorías" 14px/600 #0F172A · departamentos 14px/500
   #0F172A (el departamento en promoción va 700 #DC2626) · selector de
   entrega: pin 18px + columna ("Entrega en" 10px #475569 / distrito 13px/600
   #0F172A) + chevron 16px.
4. Promo bar (44px, bg #0F172A, padding 8px 64px): texto blanco 13px centrado
   + separador #94A3B8 + pastilla blanca radio 999 "Yape y Plin" 12px/600
   #0F172A + botón "Comprar" borde 1px blanco radio 8, texto blanco 12px/600.

## ANEXO 4: PROGRESO DE COMPRA Y ESTADO DE BOLSA VACÍA
- Componente "ProgresoCheckout": card blanca, borde 1px #E2E8F0, radio 8,
  padding 20, 4 pasos (1 Bolsa → 2 Entrega → 3 Pago → 4 Confirmación) unidos
  por flechas → Inter 14px #94A3B8 (Fill).
  - Paso activo: círculo 28px bg #2563EB, número blanco 12px/600; etiqueta
    Inter 13px/700 #0F172A.
  - Paso inactivo: círculo bg #E2E8F0, número 12px/600 #475569; etiqueta
    13px/500 #475569.
  - Paso completado: círculo bg #2563EB con check blanco; etiqueta clicable
    para volver.
- Estado vacío (componente + página):
  - Card blanca radio 12, padding 32, centrado: ícono bolsa 80px #94A3B8;
    título "Tu bolsa está vacía" Inter 700 32px #0F172A; subtítulo 16px
    #475569; CTA azul #2563EB 264×48 radio 8 "Explorar la tienda" (⚠️ nunca
    "Continuar con el pago" en la bolsa vacía); tagline 13px #475569.
  - Recovery: título "¿Por dónde empezamos?" Inter 700 22px + 3 cards de
    categoría (borde #E2E8F0 radio 8, padding 20, gap 6): link 17px/600
    #2563EB con → + subtítulo 13px #475569.
  - Beneficios: 3 ítems en fila (íconos 20px #475569: camión / escudo /
    check) con texto Inter 12px/500: "Envío gratis por compras mayores a
    S/ 99.00" · "Pagos protegidos" · "Cambios hasta 30 días".
  - Barra de ayuda final (blanca, h~79): "¿Necesitas ayuda? · Venta
    telefónica · Cambios y devoluciones" 12px #475569.
  - Contenedor de área de compra: padding 28px 64px, gap 24, bg #F8FAFC.
  (⚠️ Unificar: TODAS las páginas del flujo usan 28px 64px, no 20px.)

## ANEXO 5: PÁGINA /CARRITO CON PRODUCTOS
- Área: ProgresoCheckout (paso activo) · fila título: "Mi bolsa" Inter 700
  32px + "2 productos" 14px #475569 (Fill) + link "Seguir comprando" 13px/600
  #2563EB · dos columnas gap 32: productos 824px (Fill) + resumen 384px.
- Columna izquierda (gap 16): instancias de ItemBolsa (NUNCA cards ad-hoc;
  si un ítem difiere es una prop del componente) + toast de envío gratis
  (#F0FDF4, check 18px #15803D, texto 13px/500) + card "Información de
  entrega" (borde #E2E8F0 radio 8 padding 16: camión 20px #15803D + "Llega
  Mañana" 14px/600 + subtítulo 13px #475569 "Entrega en [Distrito], Lima.
  Confirma tu dirección en el siguiente paso").
- Componente "ResumenCompra" (columna derecha, sticky): card blanca borde
  #E2E8F0 radio 8 padding 24 gap 12: título "Resumen de compra" Inter 700
  20px + contador 13px #475569 · separadores 1px #E2E8F0 · filas etiqueta
  14px #475569 / valor de dinero en GEIST MONO (regla: todo valor monetario
  va en Geist Mono) · "GRATIS" 14px/600 #15803D o "S/ 9.90" · nota de umbral
  12px verde · Total 18px/700 + Geist Mono 700 26px + "Incluye IGV" 12px
  #475569 · CTA azul h48 "Continuar con el pago" · lock 16px + "Tu compra
  está protegida" 12px/500 · "Cambios y devoluciones fáciles hasta 30
  días." 12px · variantes: Envío gratis / Envío con costo.
- Debajo del resumen: toast verde "Estás ahorrando S/ XX.XX" · fila "Pago
  seguro" (escudo 18px #475569 + texto 12px/500) · chips de medios de pago:
  138×65 bg #F1F5F9 borde #E2E8F0 radio 8, placeholders "LOGO OFICIAL —
  reemplazar" (Yape, Plin, Visa, Mastercard).
- Componente "CardRecomendacion" (sección "Completa tu compra" 24px/700,
  4 cards en fila gap 24, ancho Fill): card blanca borde #E2E8F0 radio 8
  padding 16 gap 10 · foto CUADRADA 1:1 con radio 8 · título 14px/600
  #0F172A · precios gap 12 (oferta Geist Mono 700 16px #DC2626 + regular
  Geist Mono 12px tachado #94A3B8) · envío 12px/500 #15803D · botón azul
  h48 full "Agregar a la bolsa" (⚠️ nunca "Continuar con el pago") ·
  variantes: Con descuento / Precio único / Ya en bolsa (deshabilitado,
  bg #F1F5F9, "En tu bolsa ✓" #475569).
- Barra de ayuda final: "¿Necesitas ayuda? · Venta telefónica · Cambios y
  devoluciones" 12px #475569.
- Regla transversal anti-bug de etiquetas: cada CTA tiene UN texto canónico
  por contexto — bolsa vacía: "Explorar la tienda" · recomendación:
  "Agregar a la bolsa" / "En tu bolsa ✓" · resumen carrito: "Continuar con
  el pago" · drawer: "Continuar con el pago". No reutilizar textos entre
  contextos.

## DECISIONES DE NEGOCIO (confirmadas con el cliente — las HUs se ajustan a esto)
1. ALCANCE POR OLAS: primero carrito completo (HU020 + HU021); checkout y
   pagos (HU014/HU018/HU019) en la ola siguiente. El diseño Figma cubre TODO
   el flujo; el código avanza por etapas.
2. WIZARD de 4 pasos: Bolsa → Entrega → Pago → Confirmación (componente
   ProgresoCheckout).
3. CHECKOUT INVITADO: sí, compra directa sin crear cuenta (HU014 vigente).
4. DOCUMENTO DE IDENTIDAD: obligatorio para todos los compradores, incluidos
   invitados (DNI / PASAPORTE / CARNET EXTRANJERÍA).
5. ENVÍO: tarifa plana S/ 9.90; GRATIS en compras mayores a S/ 99. Constante
   única de negocio, sin tabla de zonas por ahora.
6. PAGOS (HU019 ajustada): pasarela electrónica en modo sandbox (Mercado Pago
   Checkout API o Culqi).
   - TARJETA: tokenizada en frontend con el SDK (llave pública), cobro en
     backend con llave privada; approved → PAGADO automático.
   - YAPE: número de celular + código de aprobación (OTP de 6 dígitos
     generado en la app Yape), tokenizado con el SDK; cobro por API;
     approved → PAGADO automático. Sin QR ni "Nº de operación".
   - PLIN: igual que Yape si la pasarela lo soporta (Culqi sí; en Mercado
     Pago confirmar disponibilidad); si no, card deshabilitada.
   - TRANSFERENCIA y EFECTIVO CONTRAENTREGA: siguen siendo manuales
     (estado PENDIENTE + validación del admin con comprobante).
   - CUOTAS: UI visual con etiquetas "sin interés"; el cálculo real lo
     resuelve la pasarela.
   - Seguridad: la llave privada JAMÁS llega al frontend; no se almacenan
     datos de tarjeta en la BD (solo token/ID de pago en auditoría).
7. CARRITO DEL CLIENTE REGISTRADO: fusión al login (HU021). El carrito
   anónimo vive en localStorage; el carrito de cuenta persiste en BD
   (tabla nueva `carritos` / `carrito_items` a definir en .ai/02-database.md).
   Al autenticar: fusionar sumando cantidades sin exceder stock y limpiar
   el carrito temporal del navegador.
8. "LLEGA MAÑANA": promesa CALCULADA (stock + zona de entrega), no
   decorativa. Variantes de etiqueta: "Llega Mañana" (verde) / "Llega en
   2-4 días" (neutra) / sin etiqueta si no hay certeza.
9. IGV: precios mostrados incluyen IGV (regla fiscal de Perú); indicar
   siempre "Incluye IGV" en resumen y checkout.

## ANEXO 6: PASO 2 — ENTREGA (frames "Entrega · Invitado" / "Entrega · Nueva dirección", aprobados con ajustes)
Decisiones confirmadas: invitado SIN libreta (formulario directo) · modo
cuenta con login inline + prellenado · comprobante aquí (boleta por defecto) ·
checkout con contenedor angosto propio · mapa real existente · validación de
documento en vivo.

- CONTENEDOR CHECKOUT (token propio, distinto del carrito): ancho 1240px,
  padding lateral 100px, padding vertical 32px. El carrito mantiene su
  contenedor de 1312px/64px; ambos son legítimos.
- ProgresoCheckout: paso 1 COMPLETADO (círculo azul con ✓, clicable para
  volver a /carrito) · paso 2 activo · 3 y 4 inactivos.
- Título: "¿Dónde recibes tu pedido?" Inter 700 32px + subtítulo
  "Completa tus datos y elige una dirección de entrega." 14px #475569.
- COMPONENTE "PedidoColapsado": card blanca borde #E2E8F0 radio 8,
  padding 14 18: ícono bolsa 20px + "N productos · S/ X" 14px/600 +
  "Ver detalle ⌄" 13px/500 #2563EB (expande la lista de ítems).
- COMPONENTE "RadioCardModo" (¿Cómo quieres continuar?): dos radio-cards
  lado a lado, h54, radio 8: "Comprar como invitado" (destacado) y
  "Ya tengo cuenta". Selección: bg #EFF6FF + borde 1px #2563EB + radio
  circular 20px azul con check blanco. Sin selección: blanco + borde
  #E2E8F0 + radio circular 20px borde #94A3B8. Radios NATIVOS estilizados,
  nunca caracteres ◉/○ dibujados.
- COMPONENTE "CampoCheckout": label 13px/600 #0F172A + input h48 radio 8
  borde #E2E8F0 + error inline 12px #DC2626 (variante con error).
  ⚠️ BUG corregido: cada campo con SU etiqueta propia (el frame tenía
  "Correo electrónico" pegado en todos). Campos del comprador:
  Nombres · Apellidos · Tipo de documento (select: DNI / PASAPORTE /
  CARNET EXTRANJERÍA) · Número de documento · Correo electrónico ·
  Celular. Validación EN VIVO: DNI = 8 dígitos numéricos; Pasaporte/CE =
  alfanumérico 9–12; correo con formato; celular 9 dígitos (9XXXXXXXX).
  Si el documento ya existe (409 DOCUMENT_ALREADY_EXISTS): inline +
  CTA "Ya tengo cuenta, inicia sesión".
- COMPONENTE "SelectorComprobante": Boleta (por defecto) / Factura.
  Factura revela: RUC (11 dígitos numéricos) + Razón social. Requerido
  por pedidos.tipo_comprobante (NOT NULL).
- MODO INVITADO — Dirección de entrega = FORMULARIO DIRECTO (sin libreta):
  Departamento · Provincia · Distrito (selects) · Dirección de línea ·
  Referencia (opcional; placeholder real, NUNCA "Ingresa tu correo") ·
  botón azul full-width "Seleccionar ubicación en el mapa" (abre el
  MapaUbicacionPicker real, lazy, con pin y geocodificación inversa que
  autocompleta la referencia). En Figma el mapa esquemático es solo
  placeholder del picker real.
- MODO CUENTA — login inline en el propio paso: correo + contraseña,
  botón "Iniciar sesión"; al validar, los campos del comprador y el
  selector de direcciones se PRELLENAN del perfil (me/profile +
  me/direcciones). Direcciones guardadas como radio-cards (bg #EFF6FF +
  borde azul la seleccionada; la PRINCIPAL preseleccionada) + link
  "+ Nueva dirección" que despliega el formulario del modo invitado.
  Modal de seguridad tras 3 intentos fallidos (HU015 CA04/CA05):
  "¿Olvidaste tu contraseña?" + bloqueo temporal 5 min con contador.
- CTAs canónicos de este paso (anti-bug): "Seleccionar ubicación en el
  mapa" (mapa) · "Guardar dirección" (alta de dirección) ·
  "Continuar con el pago" (único, al pie del flujo, hacia el paso 3).
- COMPONENTE "ResumenCheckout" (columna derecha sticky, Reutiliza
  ResumenCompra): título 20px/700 + contador · líneas de ítems en texto
  12px "Nombre · Cantidad: n · S/ X" (con thumbnail 40×48 si hay items
  largos) · separadores · Subtotal/Envío (GRATIS verde o S/ 9.90) ·
  Total Geist Mono 700 26px · "Incluye IGV" · CTA azul h48 "Continuar
  con el pago" · lock + "Tu compra está protegida" · "Cambios y
  devoluciones fáciles hasta 30 días." · color de tinta: #0F172A
  (⚠️ corregir el typo #0F1729 del frame).
- Toast verde "Llega mañana · Envío gratis" (#F0FDF4) bajo la sección
  de dirección, igual que en carrito.

## ANEXO 7: PASO 3 — PAGO (frame "Pago · Tarjeta", aprobado con ajustes)
Decisiones confirmadas: SOLO Yape + Tarjeta (Plin, transferencia y efectivo
fuera de la UI; el enum metodo_pago_enum los conserva en BD para el futuro) ·
resumen derecho SOLO LECTURA · CTA "Pagar S/ X" · cuotas 1/3/12 · Yape con
celular + OTP · titular requerido.

- Área: contenedor checkout angosto (1240px, padding 32px 100px — unificado
  con el paso 2).
- ProgresoCheckout: pasos 1 y 2 COMPLETADOS (✓✓, clicables) · paso 3 activo.
- Título "Elige cómo pagar" Inter 700 32px + subtítulo "Selecciona tu método
  de pago y completa tu compra de forma segura." 14px.
- PedidoColapsado reutilizado con total en Geist Mono 16px a la derecha.
- COMPONENTE "MetodoPagoCard": fila colapsada (radio 20px + nombre 16px/600
  + subtítulo 12px #475569: Yape → "Paga desde tu app Yape" (⚠️ nunca
  "Escanea y paga": el flujo es celular+OTP, sin QR) · Tarjeta → "Crédito o
  débito"). Seleccionada: borde 1px #2563EB + etiqueta "Seleccionado"
  12px/500 #2563EB + separador + contenido expandido.
- YAPE EXPANDIDO: campo "Número de celular" (9 dígitos, inicia en 9) +
  campo "Código de aprobación (6 dígitos)" con ayuda "Encuentra el código
  en tu app Yape, luego de aprobar el pago" + botón "Pagar S/ X" con
  candado. Estados: validando (spinner en el botón) · aprobado → navega a
  Confirmación · rechazado → banner rojo "No pudimos procesar el pago.
  Verifica el código de aprobación e intenta de nuevo". SIN QR ni
  "Nº de operación" (HU019 CA03 ajustada).
- TARJETA EXPANDIDA:
  - Chips de LOGOS OFICIALES (Visa, Mastercard, Amex, Cuotas) 138×65 bg
    #F1F5F9 borde #E2E8F0 radio 8 con placeholder "LOGO OFICIAL —
    reemplazar".
  - Número de tarjeta formateado "0000 0000 0000 0000" con detección de
    BIN (4→Visa, 5→Mastercard, 34/37→Amex) y chip dinámico de marca
    detectada + "Ejemplo dinámico" 11px.
  - Vencimiento MM/AA (no puede ser pasado) · CVV 3–4 dígitos con tooltip
    "3 dígitos al reverso" + escudo · Nombre del titular REQUERIDO
    (mínimo 2 palabras, autocapitalizado).
  - Cuotas: select "1 cuota sin interés" / "3 cuotas sin interés" /
    "12 cuotas" + nota "Otra opción disponible: 3 cuotas · Sujeto a
    condiciones del banco emisor" 12px #475569. UI visual; el cálculo real
    lo resuelve la pasarela.
  - Línea de seguridad: candado 18px #15803D + "Pago protegido · PCI DSS ·
    Tus datos se transmiten de forma cifrada." 12px/500.
  - Aviso success #F0FDF4: "Confirmación instantánea al aprobarse el pago.
    Recibirás la confirmación por correo."
  - Tarjeta rechazada: banner rojo con reintento (NO los datos de la
    tarjeta: solo token en el backend).
- RESUMEN DERECHO (384px, sticky): SOLO LECTURA — ítems con thumbnail
  80×80 estilo ItemBolsaCompacto PERO sin stepper ni "Eliminar" (la bolsa
  se edita en el paso 1); solo nombre, variante, precio mono y "Llega
  Mañana". Desglose: Subtotal / Envío (GRATIS verde o S/ 9.90) / Total
  Geist Mono 700 26px / "Incluye IGV" · botón azul h48 con candado
  "Pagar S/ X" · lock "Tu compra está protegida" · "Cambios y
  devoluciones fáciles hasta 30 días."
  ⚠️ Bugs del frame corregidos: cada campo con SU etiqueta (el frame
  repetía "Correo electrónico" en número, vencimiento, CVV, titular y
  cuotas) · tinta #0F172A (no #0F1729) · padding vertical 32px.
- Regla de oro del paso: el monto queda CONGELADO (bolsa de solo lectura);
  si el usuario quiere cambiar cantidades, vuelve al paso 1 con el
  stepper del progreso.

## ENTREGABLES
- Páginas de Figma organizadas: Mini-carrito, Carrito, Vacío, Entrega, Pago
  (una variante por método), Confirmación, Estados de error.
- Componentes con variantes y auto-layout en todo; nada de posiciones absolutas.
- Reutilizar los estilos ya definidos del proyecto (colores, textos, grids);
  no crear estilos paralelos.
