#!/usr/bin/env node
/*
 * Datos de prueba para las pruebas E2E (Playwright).
 *
 *   node scripts/e2e-admin.js            # crea/actualiza el SUPER_ADMIN y el proveedor de prueba
 *   node scripts/e2e-admin.js --clean    # revierte TODO lo que crean las E2E (stock incluido)
 *
 * El usuario se recrea cada vez (idempotente) y se limpia al terminar.
 * La cuenta es exclusiva para pruebas: `e2e.superadmin@verodata.test`.
 */
require('dotenv').config();
const bcrypt = require('bcrypt');
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

const EMAIL = 'e2e.superadmin@verodata.test';
const PASSWORD = 'E2ePassword123';
const DOCUMENTO = '99999999';
const PROVEEDOR = 'Proveedor E2E';
const NOTA_E2E = 'E2E';

async function seed() {
  const rol = await pool.query(`SELECT id FROM roles WHERE nombre = 'SUPER_ADMIN'`);
  const rolId = rol.rows[0].id;
  const hash = await bcrypt.hash(PASSWORD, Number(process.env.BCRYPT_ROUNDS ?? 10));

  // Recrear la cuenta (cascadea datos_personales) para partir de un estado limpio.
  await pool.query(`DELETE FROM usuarios WHERE email = $1`, [EMAIL]);
  const usuario = await pool.query(
    `INSERT INTO usuarios (rol_id, email, password_hash) VALUES ($1, $2, $3) RETURNING id`,
    [rolId, EMAIL, hash]
  );
  await pool.query(
    `INSERT INTO datos_personales (usuario_id, tipo_documento, numero_documento, nombres, apellidos, telefono)
     VALUES ($1, 'DNI', $2, 'E2E', 'Superadmin', '900000000')`,
    [usuario.rows[0].id, DOCUMENTO]
  );

  const prov = await pool.query(
    `INSERT INTO proveedores (nombre_empresa, contacto_nombre, telefono)
     VALUES ($1, 'E2E', '900000001') RETURNING id`,
    [PROVEEDOR]
  );

  console.log('E2E listo:');
  console.log(`  email    : ${EMAIL}`);
  console.log(`  password : ${PASSWORD}`);
  console.log(`  proveedor: ${PROVEEDOR} (${prov.rows[0].id})`);
}

async function clean() {
  // Las órdenes de las pruebas se identifican por su proveedor de prueba (o por la nota).
  const marca = `(p.nombre_empresa = $1 OR o.notas = $2)`;
  const args = [PROVEEDOR, NOTA_E2E];

  // 1. Revertir el stock de las órdenes recibidas por las E2E.
  const revertidas = await pool.query(
    `UPDATE inventario i
        SET stock_actual = i.stock_actual - d.total, actualizado_en = NOW()
       FROM (
         SELECT dr.producto_id, SUM(dr.cantidad_pedida) AS total
           FROM detalle_reposicion dr
           JOIN ordenes_reposicion o ON o.id = dr.orden_id
           LEFT JOIN proveedores p ON p.id = o.proveedor_id
          WHERE ${marca} AND o.estado = 'RECIBIDO'
          GROUP BY dr.producto_id
       ) d
      WHERE i.producto_id = d.producto_id
      RETURNING i.producto_id`,
    args
  );

  // 2. Kardex de esas órdenes.
  await pool.query(
    `DELETE FROM movimientos_inventario
      WHERE referencia_id IN (
        SELECT o.id FROM ordenes_reposicion o
          LEFT JOIN proveedores p ON p.id = o.proveedor_id
         WHERE ${marca}
      )`,
    args
  );

  // 3. Órdenes y proveedor de prueba.
  const ordenes = await pool.query(
    `DELETE FROM ordenes_reposicion o
      USING proveedores p
      WHERE o.proveedor_id = p.id AND ${marca}
      RETURNING o.id`,
    args
  );
  await pool.query(`DELETE FROM ordenes_reposicion WHERE notas = $1`, [NOTA_E2E]);
  await pool.query(`DELETE FROM proveedores WHERE nombre_empresa = $1`, [PROVEEDOR]);

  // 4. Cuentas creadas por las pruebas (e2e.*).
  const usuarios = await pool.query(`DELETE FROM usuarios WHERE email LIKE 'e2e.%' RETURNING email`);

  console.log('Limpieza E2E:');
  console.log(`  stock revertido en ${revertidas.rowCount} producto(s)`);
  console.log(`  órdenes eliminadas: ${ordenes.rowCount}`);
  console.log(`  usuarios eliminados: ${usuarios.rowCount}`);
}

(async () => {
  try {
    if (process.argv.includes('--clean')) await clean();
    else await seed();
  } catch (error) {
    console.error('Error en el sembrador E2E:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
