-- 025 — HU022: trazabilidad de estados del pedido (auditoría de transiciones).
-- Cada cambio de estado del backoffice queda registrado con autor, fecha y
-- motivo (solo CANCELADO exige motivo). El alta inicial (PENDIENTE) y el
-- PAGADO por pasarela se insertan dentro de la transacción del pedido.

CREATE TABLE pedidos_estados (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pedido_id  UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    estado     estado_pedido_enum NOT NULL,
    usuario_id UUID REFERENCES usuarios(id) ON DELETE SET NULL,
    motivo     TEXT,
    creado_en  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pedidos_estados_pedido ON pedidos_estados(pedido_id, creado_en);
