-- 026 — HU022: correo del comprador congelado en el pedido.
-- Necesario para el seguimiento público por código + correo (invitados),
-- y para notificar cambios de estado. Análogo al resto del snapshot: la
-- orden no consulta tablas maestras futuras.

ALTER TABLE pedidos ADD COLUMN email_comprador VARCHAR(150);

CREATE INDEX idx_pedidos_email_comprador ON pedidos(email_comprador);
