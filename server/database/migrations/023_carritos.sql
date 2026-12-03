-- 023 — HU020/HU021: Carrito persistente del cliente registrado.
-- El carrito anónimo (invitado) vive en localStorage del navegador; el carrito
-- de cuenta vive aquí. Al iniciar sesión el frontend fusiona el temporal con
-- este carrito (sumando cantidades sin exceder el stock físico).
-- El ítem apunta al SKU (`productos.id`), que es quien tiene stock en `inventario`.

CREATE TABLE carritos (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id     UUID NOT NULL UNIQUE REFERENCES usuarios(id) ON DELETE CASCADE,
    creado_en      TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE carrito_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    carrito_id  UUID NOT NULL REFERENCES carritos(id) ON DELETE CASCADE,
    producto_id UUID NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
    cantidad    INTEGER NOT NULL CHECK (cantidad > 0),
    agregado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    -- Un mismo SKU aparece una sola vez por carrito; el service suma cantidades.
    CONSTRAINT uq_carrito_producto UNIQUE (carrito_id, producto_id)
);

CREATE INDEX idx_carrito_items_carrito ON carrito_items(carrito_id);
CREATE INDEX idx_carrito_items_producto ON carrito_items(producto_id);
