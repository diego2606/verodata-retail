-- ============================================================
-- MigraciÃ³n 027 â Retiro de la columna deprecada productos.modelo
-- Cierra la deuda de HU035: el storefront, el carrito y el mÃ³dulo
-- products ya agrupan por `productos_modelo.id` (modelo_id); el
-- texto `productos.modelo` ya no tiene lectores.
--
-- El backfill de la migraciÃ³n 017 enlazÃ³ el 100% de los SKUs
-- (verificable: SELECT COUNT(*) FROM productos WHERE modelo_id IS NULL -> 0).
--
-- Idempotente.
-- ============================================================

ALTER TABLE productos DROP COLUMN IF EXISTS modelo;
