-- ============================================================
-- MigraciÃ³n 028 â Deuda declarada de HU036 (reposiciones)
--
-- 1. RecepciÃ³n parcial: nuevo estado PARCIAL + cantidad_recibida y
--    cantidad_devuelta por lÃ­nea (la recepciÃ³n deja de ser todo-o-nada).
-- 2. IGV en el costo: bandera en la cabecera y desglose costo_base/igv
--    por lÃ­nea (la columna `subtotal` sigue siendo lo pagado al proveedor).
-- 3. Devoluciones a proveedor: nuevo tipo de kardex SALIDA_DEVOLUCION.
-- 4. Factura del proveedor: nÃºmero y documento adjunto en la cabecera.
--
-- Idempotente.
-- ============================================================

-- 1. RECEPCIÃN PARCIAL ------------------------------------------------------
ALTER TYPE estado_reposicion_enum ADD VALUE IF NOT EXISTS 'PARCIAL';

ALTER TABLE detalle_reposicion
    ADD COLUMN IF NOT EXISTS cantidad_recibida INTEGER NOT NULL DEFAULT 0
        CHECK (cantidad_recibida >= 0 AND cantidad_recibida <= cantidad_pedida);
ALTER TABLE detalle_reposicion
    ADD COLUMN IF NOT EXISTS cantidad_devuelta INTEGER NOT NULL DEFAULT 0
        CHECK (cantidad_devuelta >= 0 AND cantidad_devuelta <= cantidad_recibida);

-- Backfill: las Ã³rdenes ya RECIBIDO quedaron con toda la mercaderÃ­a en stock.
UPDATE detalle_reposicion d
   SET cantidad_recibida = d.cantidad_pedida
  FROM ordenes_reposicion o
 WHERE d.orden_id = o.id
   AND o.estado = 'RECIBIDO'
   AND d.cantidad_recibida = 0;

-- 2. IGV EN EL COSTO ---------------------------------------------------------
-- igv_incluido = TRUE  -> el proveedor cotizÃ³ precios con IGV incluido:
--                         costo_base = costo_unitario / 1.18, igv = resto.
-- igv_incluido = FALSE -> el precio cotizado no lleva IGV desglosable
--                         (operaciÃ³n exonerada o pago aparte).
ALTER TABLE ordenes_reposicion
    ADD COLUMN IF NOT EXISTS igv_incluido BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE detalle_reposicion
    ADD COLUMN IF NOT EXISTS costo_base NUMERIC(12, 2) CHECK (costo_base >= 0);
ALTER TABLE detalle_reposicion
    ADD COLUMN IF NOT EXISTS igv NUMERIC(12, 2) CHECK (igv >= 0);

-- 3. DEVOLUCIONES A PROVEEDOR ------------------------------------------------
ALTER TYPE tipo_movimiento_enum ADD VALUE IF NOT EXISTS 'SALIDA_DEVOLUCION';

-- 4. FACTURA DEL PROVEEDOR ---------------------------------------------------
ALTER TABLE ordenes_reposicion ADD COLUMN IF NOT EXISTS factura_numero VARCHAR(50);
ALTER TABLE ordenes_reposicion ADD COLUMN IF NOT EXISTS factura_url TEXT;
