#!/usr/bin/env node
/*
 * Semilla de pedidos históricos para el dashboard analítico (módulo analítico).
 *
 *   node scripts/seed-pedidos-demo.js            # siembra ~70 pedidos de los últimos 30 días
 *   node scripts/seed-pedidos-demo.js --clean    # elimina solo los pedidos de esta semilla
 *
 * Los pedidos usan el snapshot histórico real (pedido_items con precios congelados
 * y timeline en pedidos_estados) y compradores invitados con correo *@verodata.dev.
 * NO descuenta stock: son ventas ya materializadas del pasado.
 *
 * PRNG determinista (LCG con semilla fija): datos reproducibles sin Math.random.
 */
require('dotenv').config();
const { randomInt } = require('node:crypto');
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

const DOMINIO_DEMO = '@verodata.dev';
const DIAS = 30;
const TOTAL_PEDIDOS = 70;

// Distribución ponderada de estados (índices por peso acumulado).
const ESTADOS = [
  ['ENTREGADO', 55],
  ['PAGADO', 15],
  ['EN_CAMINO', 10],
  ['PENDIENTE', 10],
  ['CANCELADO', 10],
];

const NOMBRES = ['Ana', 'Luis', 'Rosa', 'Carla', 'Diego', 'María', 'José', 'Elena', 'Pedro', 'Lucía', 'Jorge', 'Paula'];
const APELLIDOS = ['Quispe', 'Rojas', 'Torres', 'Vargas', 'Huamán', 'Sánchez', 'Flores', 'Ríos', 'Castillo', 'Mendoza'];
const DISTRITOS = ['Miraflores', 'San Isidro', 'Surco', 'La Molina', 'Barranco', 'Jesús María', 'Los Olivos', 'Ate'];
const METODOS = ['TARJETA', 'YAPE_PLIN'];

/** PRNG determinista (LCG, semilla fija): misma corrida → mismos datos. */
function crearGenerador(semilla) {
  let estado = semilla >>> 0;
  return () => {
    estado = (estado * 1664525 + 1013904223) >>> 0;
    return estado / 0x100000000;
  };
}

function elegir(lista, rnd) {
  return lista[Math.floor(rnd() * lista.length)];
}

function elegirEstado(rnd) {
  const total = ESTADOS.reduce((suma, [, peso]) => suma + peso, 0);
  let dado = rnd() * total;
  for (const [estado, peso] of ESTADOS) {
    dado -= peso;
    if (dado <= 0) return estado;
  }
  return 'ENTREGADO';
}

function generarCodigo() {
  const hex = randomInt(0, 0x100000).toString(16).toUpperCase().padStart(5, '0');
  return `ORD-2026-${hex}`;
}

async function limpiar() {
  // HU023: revierte el stock vendido por los pedidos demo antes de borrarlos,
  // para que cada corrida del seed sea idempotente en el inventario.
  const movs = await pool.query(
    `SELECT m.producto_id, m.cantidad, m.tipo
       FROM movimientos_inventario m
       JOIN pedidos p ON p.id = m.referencia_id
      WHERE m.referencia_tipo = 'PEDIDO'
        AND p.es_invitado = TRUE
        AND p.email_comprador LIKE $1`,
    [`%${DOMINIO_DEMO}`]
  );
  for (const m of movs.rows) {
    if (m.tipo === 'SALIDA_VENTA') {
      await pool.query(
        `UPDATE inventario
            SET stock_actual = stock_actual + $2, actualizado_en = NOW()
          WHERE producto_id = $1`,
        [m.producto_id, m.cantidad]
      );
    }
  }
  await pool.query(
    `DELETE FROM movimientos_inventario m
       USING pedidos p
      WHERE m.referencia_id = p.id
        AND m.referencia_tipo = 'PEDIDO'
        AND p.es_invitado = TRUE
        AND p.email_comprador LIKE $1`,
    [`%${DOMINIO_DEMO}`]
  );
  const r = await pool.query(
    `DELETE FROM pedidos
      WHERE es_invitado = TRUE
        AND email_comprador LIKE $1`,
    [`%${DOMINIO_DEMO}`]
  );
  console.log(
    `[seed-demo] ${r.rowCount} pedidos demo eliminados (stock de ${movs.rowCount} movimientos revisado)`
  );
}

async function sembrar() {
  // Productos reales del catálogo para los ítems (snapshot histórico).
  const productos = await pool.query(
    `SELECT id, sku, nombre, precio_regular, COALESCE(precio_oferta, precio_regular) AS precio
       FROM productos
      WHERE activo = TRUE
      ORDER BY id
      LIMIT 20`
  );
  if (productos.rows.length === 0) {
    throw new Error('No hay productos activos en el catálogo: siembra el catálogo primero.');
  }

  const rnd = crearGenerador(20261119);
  const ahora = Date.now();
  const DIA_MS = 24 * 60 * 60 * 1000;
  let creados = 0;

  for (let n = 0; n < TOTAL_PEDIDOS; n++) {
    const estado = elegirEstado(rnd);
    // Distribución de días: más denso en la semana reciente (rampa de crecimiento).
    const atras = Math.floor(Math.pow(rnd(), 1.4) * DIAS);
    const diaBase = ahora - atras * DIA_MS;
    const creadoEn = new Date(diaBase - Math.floor(rnd() * 14 * 60 * 60 * 1000)); // hora del día

    const nombre = elegir(NOMBRES, rnd);
    const apellido = elegir(APELLIDOS, rnd);
    const distrito = elegir(DISTRITOS, rnd);
    const metodo = elegir(METODOS, rnd);
    const correo = `${nombre.toLowerCase()}.${apellido.toLowerCase()}${n}${DOMINIO_DEMO}`;
    const direccion = `Av. ${elegir(['Los Pinos', 'La Encalada', 'Prime', 'El Derby', 'Sangarilla'], rnd)} ${randomInt(100, 999)}, ${distrito}`;

    // 1 a 3 líneas de pedido con precios del snapshot.
    const numLineas = 1 + Math.floor(rnd() * 3);
    const items = [];
    for (let i = 0; i < numLineas; i++) {
      const prod = elegir(productos.rows, rnd);
      const cantidad = 1 + Math.floor(rnd() * 3);
      items.push({ prod, cantidad });
    }
    const total = Number(
      items.reduce((suma, it) => suma + Number(it.prod.precio) * it.cantidad, 0).toFixed(2)
    );

    // Estados posteriores al pago solo si el pedido no quedó PENDIENTE.
    const referencia =
      estado === 'PENDIENTE' ? null : `chr_demo_${randomInt(100000, 999999)}`;

    const pedido = await pool.query(
      `INSERT INTO pedidos (
         es_invitado, tipo_documento_comprador, numero_documento_comprador,
         nombres_comprador, apellidos_comprador, email_comprador, direccion_envio,
         tipo_comprobante, total, estado, metodo_pago, referencia_pago, codigo, creado_en, actualizado_en
       ) VALUES (
         TRUE, 'DNI', $1, $2, $3, $4, $5, 'BOLETA', $6, $7, $8, $9, $10, $11, $11
       ) RETURNING id`,
      [
        String(randomInt(10000000, 79999999)),
        nombre,
        apellido,
        correo,
        direccion,
        total,
        estado,
        metodo,
        referencia,
        generarCodigo(),
        creadoEn.toISOString(),
      ]
    );
    const pedidoId = pedido.rows[0].id;

    for (const it of items) {
      await pool.query(
        `INSERT INTO pedido_items (pedido_id, producto_id, nombre_historico, sku_historico, precio_unitario_historico, cantidad)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [pedidoId, it.prod.id, it.prod.nombre, it.prod.sku, it.prod.precio, it.cantidad]
      );
    }

    // HU023 CA03: cada venta no cancelada descuenta stock de verdad y queda en
    // el kardex como SALIDA_VENTA con su stock resultante y su fecha histórica.
    // Top-up mínimo para no agotar el catálogo de demostración.
    if (estado !== 'CANCELADO') {
      for (const it of items) {
        await pool.query(
          `UPDATE inventario
              SET stock_actual = stock_actual + ($2 - stock_actual)
            WHERE producto_id = $1 AND stock_actual < $2`,
          [it.prod.id, it.cantidad + 1]
        );
        const stock = await pool.query(
          `UPDATE inventario
              SET stock_actual = stock_actual - $2, actualizado_en = NOW()
            WHERE producto_id = $1 AND stock_actual >= $2
            RETURNING stock_actual`,
          [it.prod.id, it.cantidad]
        );
        if ((stock.rowCount ?? 0) > 0) {
          await pool.query(
            `INSERT INTO movimientos_inventario
                (producto_id, tipo, cantidad, stock_resultante, referencia_tipo, referencia_id, creado_en)
             VALUES ($1, 'SALIDA_VENTA', $2, $3, 'PEDIDO', $4, $5)`,
            [it.prod.id, it.cantidad, stock.rows[0].stock_actual, pedidoId, creadoEn.toISOString()]
          );
        }
      }
    }

    // Timeline auditable: PENDIENTE al nacer; PAGADO ~2h después (si no quedó pendiente).
    const transiciones = [['PENDIENTE', null]];
    if (estado !== 'PENDIENTE') {
      transiciones.push(['PAGADO', null]);
      if (estado === 'EN_CAMINO' || estado === 'ENTREGADO' || estado === 'CANCELADO') {
        transiciones.push(estado === 'CANCELADO' ? ['CANCELADO', 'El comprador solicitó la cancelación del pedido.'] : ['EN_CAMINO', null]);
      }
      if (estado === 'ENTREGADO') transiciones.push(['ENTREGADO', null]);
    }
    let offset = 0;
    for (const [estadoPaso, motivo] of transiciones) {
      await pool.query(
        `INSERT INTO pedidos_estados (pedido_id, estado, motivo, creado_en)
         VALUES ($1, $2, $3, $4)`,
        [pedidoId, estadoPaso, motivo, new Date(creadoEn.getTime() + offset).toISOString()]
      );
      offset += 2 * 60 * 60 * 1000; // 2h entre pasos
    }
    creados += 1;
  }

  console.log(`[seed-demo] ${creados} pedidos demo sembrados (${DIAS} días, compradores ${DOMINIO_DEMO})`);
}

async function main() {
  const limpiarSolo = process.argv.includes('--clean');
  try {
    await limpiar();
    if (!limpiarSolo) await sembrar();
  } catch (error) {
    console.error('[seed-demo] ERROR:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
