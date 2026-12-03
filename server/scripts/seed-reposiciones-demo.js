/**
 * Semilla de órdenes de reposición de prueba (deuda de HU036).
 *
 *   node scripts/seed-reposiciones-demo.js            # siembra el set de demo
 *   node scripts/seed-reposiciones-demo.js --clean    # revierte el set (stock incluido)
 *
 * Estados cubiertos: PENDIENTE, PARCIAL (recepción parcial), RECIBIDO
 * (recepción completa + factura + devolución) y CANCELADO. Las recepciones
 * suman stock con su movimiento de kardex ENTRADA_REPOSICION y la devolución
 * registra SALIDA_DEVOLUCION. IGV desglosado (deuda 1).
 *
 * PRNG determinista (LCG con semilla fija): datos reproducibles sin Math.random.
 */
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

const MARCA_SEED = '[seed-reposiciones-demo]';
const PROVEEDOR_DEMO = 'Distribuidora Demo S.A.C.';

function crearGenerador(semilla) {
  let estado = semilla >>> 0;
  return () => {
    estado = (estado * 1664525 + 1013904223) >>> 0;
    return estado / 0x100000000;
  };
}

const TASA_IGV = 1.18;
function redondear(v) {
  return Math.round(v * 100) / 100;
}

async function limpiar() {
  const ordenes = await pool.query(
    `SELECT id FROM ordenes_reposicion WHERE notas = $1`,
    [MARCA_SEED]
  );
  if (ordenes.rows.length === 0) return 0;
  const ids = ordenes.rows.map((r) => r.id);

  // Revierte el stock según los movimientos de kardex del set demo.
  const movs = await pool.query(
    `SELECT producto_id, tipo, cantidad FROM movimientos_inventario
      WHERE referencia_tipo = 'ORDEN_REPOSICION' AND referencia_id = ANY($1::uuid[])`,
    [ids]
  );
  for (const m of movs.rows) {
    const delta = m.tipo === 'SALIDA_DEVOLUCION' ? m.cantidad : -m.cantidad;
    await pool.query(
      `UPDATE inventario SET stock_actual = GREATEST(stock_actual + $2, 0), actualizado_en = NOW() WHERE producto_id = $1`,
      [m.producto_id, delta]
    );
  }
  await pool.query(`DELETE FROM movimientos_inventario WHERE referencia_tipo = 'ORDEN_REPOSICION' AND referencia_id = ANY($1::uuid[])`, [ids]);
  await pool.query(`DELETE FROM ordenes_reposicion WHERE id = ANY($1::uuid[])`, [ids]);
  return ids.length;
}

(async () => {
  const esClean = process.argv.includes('--clean');
  const eliminadas = await limpiar();

  if (esClean) {
    console.log(`[seed-reposiciones] ${eliminadas} orden(es) demo eliminadas (stock revertido)`);
    pool.end();
    return;
  }

  // 1. Proveedor demo (único y reutilizable).
  const prov = await pool.query(
    `INSERT INTO proveedores (nombre_empresa, contacto_nombre, telefono, email, categoria_productos)
     VALUES ($1, 'Sofía Ramírez', '901222333', 'ventas@demo-proveedor.pe', 'varios')
     ON CONFLICT (nombre_empresa) DO UPDATE SET nombre_empresa = EXCLUDED.nombre_empresa
     RETURNING id`,
    [PROVEEDOR_DEMO]
  );
  const proveedorId = prov.rows[0].id;

  // 2. Productos con fila de inventario (los 8 con menor stock, ajustable).
  const productos = await pool.query(
    `SELECT p.id, p.nombre, i.stock_actual
       FROM productos p
       INNER JOIN inventario i ON i.producto_id = p.id
      WHERE p.activo = TRUE
      ORDER BY i.stock_actual ASC
      LIMIT 8`
  );
  if (productos.rows.length < 4) {
    console.error('[seed-reposiciones] no hay suficientes productos con inventario');
    pool.end();
    return;
  }
  const rnd = crearGenerador(20261203);
  const elegidos = productos.rows.slice(0, 8);

  /** Crea una orden con líneas de costo con IGV incluido y, opcionalmente, la recibe. */
  async function crearOrden({ lineas, recibir = false, parcialHasta = null, cancelada = false, factura = false, devolver = 0 }) {
    const detalles = lineas.map(([producto, cantidad]) => {
      const costoUnitario = redondear(20 + rnd() * 180);
      const base = redondear(costoUnitario / TASA_IGV);
      return { producto_id: producto.id, costo_unitario: costoUnitario, base, igv: redondear(costoUnitario - base), cantidad };
    });
    const costoTotal = redondear(detalles.reduce((s, d) => s + d.costo_unitario * d.cantidad, 0));
    const unidades = detalles.reduce((s, d) => s + d.cantidad, 0);

    const orden = await pool.query(
      `INSERT INTO ordenes_reposicion
         (proveedor_id, igv_incluido, notas, costo_total, unidades_totales, estado, motivo_cancelacion, factura_numero, factura_url)
       VALUES ($1, TRUE, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        proveedorId,
        MARCA_SEED,
        costoTotal,
        unidades,
        cancelada ? 'CANCELADO' : parcialHasta ? 'PARCIAL' : recibir ? 'RECIBIDO' : 'PENDIENTE',
        cancelada ? 'Seed de demostración: el proveedor suspendió el despacho' : null,
        factura ? 'F001-00000001' : null,
        factura ? 'https://storage.demo/factura-f001-1.pdf' : null,
      ]
    );
    const ordenId = orden.rows[0].id;

    for (const d of detalles) {
      const recibida = cancelada ? 0 : recibir ? d.cantidad : parcialHasta ? Math.max(0, Math.floor(d.cantidad / 2)) : 0;
      await pool.query(
        `INSERT INTO detalle_reposicion
           (orden_id, producto_id, costo_unitario, costo_base, igv, cantidad_pedida, cantidad_recibida, cantidad_devuelta)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [ordenId, d.producto_id, d.costo_unitario, d.base, d.igv, d.cantidad, recibida, 0]
      );
      if (recibida > 0) {
        const stock = await pool.query(
          `UPDATE inventario SET stock_actual = stock_actual + $2, actualizado_en = NOW()
            WHERE producto_id = $1 RETURNING stock_actual`,
          [d.producto_id, recibida]
        );
        await pool.query(
          `INSERT INTO movimientos_inventario (producto_id, tipo, cantidad, stock_resultante, referencia_tipo, referencia_id)
           VALUES ($1, 'ENTRADA_REPOSICION', $2, $3, 'ORDEN_REPOSICION', $4)`,
          [d.producto_id, recibida, stock.rows[0].stock_actual, ordenId]
        );
        if (parcialHasta === null) {
          await pool.query(`UPDATE ordenes_reposicion SET recibido_en = NOW() WHERE id = $1`, [ordenId]);
        }
      }
    }

    // Deuda 3: devolución de 1 unidad de la primera línea de la orden RECIBIDO.
    if (recibir && devolver > 0) {
      const d = detalles[0];
      const stock = await pool.query(
        `UPDATE inventario SET stock_actual = stock_actual - $2, actualizado_en = NOW()
          WHERE producto_id = $1 AND stock_actual >= $2 RETURNING stock_actual`,
        [d.producto_id, devolver]
      );
      if (stock.rows.length > 0) {
        await pool.query(
          `INSERT INTO movimientos_inventario (producto_id, tipo, cantidad, stock_resultante, referencia_tipo, referencia_id, motivo)
           VALUES ($1, 'SALIDA_DEVOLUCION', $2, $3, 'ORDEN_REPOSICION', $4, $5)`,
          [d.producto_id, devolver, stock.rows[0].stock_actual, ordenId, 'Seed: unidades con empaque dañado']
        );
        await pool.query(
          `UPDATE detalle_reposicion SET cantidad_devuelta = cantidad_devuelta + $2 WHERE orden_id = $1 AND producto_id = $3`,
          [ordenId, devolver, d.producto_id]
        );
      }
    }

    return ordenId;
  }

  // 3. El set de demo: 2 PENDIENTE, 1 PARCIAL, 2 RECIBIDO (1 con factura y devolución), 1 CANCELADO.
  await crearOrden({ lineas: [[elegidos[0], 20], [elegidos[1], 10]] });
  await crearOrden({ lineas: [[elegidos[2], 15]] });
  await crearOrden({ lineas: [[elegidos[3], 12], [elegidos[4], 8]], parcialHasta: 1 });
  await crearOrden({ lineas: [[elegidos[5], 10], [elegidos[6], 6]], recibir: true });
  await crearOrden({ lineas: [[elegidos[7], 5]], recibir: true, factura: true, devolver: 1 });
  await crearOrden({ lineas: [[elegidos[0], 8]], cancelada: true });

  console.log(`[seed-reposiciones] 6 órdenes demo sembradas (2 PENDIENTE, 1 PARCIAL, 2 RECIBIDO, 1 CANCELADO)`);
  pool.end();
})().catch((e) => {
  console.error('[seed-reposiciones] ERR:', e.message);
  pool.end();
  process.exit(1);
});
