-- 024 — HU018/HU019: método de pago, referencia de transacción y código de orden.
-- `metodo_pago_enum` se crea aquí: HU019 lo referenciaba pero el esquema físico
-- todavía no lo tenía. Solo TARJETA y YAPE_PLIN entran en la ola de la pasarela
-- (Culqi sandbox); TRANSFERENCIA y EFECTIVO_CONTRAENTREGA quedan en el enum para
-- validación manual posterior.

CREATE TYPE metodo_pago_enum AS ENUM (
    'TARJETA',
    'YAPE_PLIN',
    'TRANSFERENCIA',
    'EFECTIVO_CONTRAENTREGA'
);

ALTER TABLE pedidos
    ADD COLUMN metodo_pago     metodo_pago_enum,
    -- ID de transacción de la pasarela (o referencia bancaria en validación manual).
    -- Nunca se almacenan datos de tarjeta: solo el identificador (HU019 CA04).
    ADD COLUMN referencia_pago VARCHAR(100),
    -- HU018 CA01: código público de la orden (ORD-AAAA-XXXXX) generado con
    -- node:crypto; UNIQUE permite múltiples NULL para filas históricas.
    ADD COLUMN codigo          VARCHAR(20) UNIQUE;

CREATE INDEX idx_pedidos_metodo_pago ON pedidos(metodo_pago);
