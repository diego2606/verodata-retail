import { expect, test } from '@playwright/test';
import { irASeccion, loginBackoffice } from './helpers';

test.describe('Backoffice · acceso y navegación', () => {
  test('un invitado no entra al backoffice', async ({ page }) => {
    await page.goto('/admin/dashboard');
    // ProtectedRoute redirige al login.
    await expect(page).toHaveURL(/\/login/);
  });

  test('el SUPER_ADMIN inicia sesión y recorre todas las secciones', async ({ page }) => {
    const errores: string[] = [];
    page.on('pageerror', (error) => errores.push(error.message));

    await loginBackoffice(page);

    const secciones: Array<[string, RegExp]> = [
      ['Dashboard', /bienvenido/i],
      ['Catálogo', /catálogo/i],
      ['Categorías', /categorías/i],
      ['Atributos', /atributos/i],
      ['Inventario', /inventario/i],
      ['Reposiciones', /reposiciones/i],
      ['Contenido', /contenido/i],
      ['Pedidos', /pedidos/i],
      ['Usuarios', /colaboradores/i],
    ];

    for (const [etiqueta, titulo] of secciones) {
      await irASeccion(page, etiqueta);
      await expect(page.getByRole('heading', { level: 1 }).first()).toContainText(titulo);
    }

    expect(errores, `Errores de JS en la consola: ${errores.join(' | ')}`).toEqual([]);
  });

  test('una ruta desconocida del backoffice vuelve al dashboard', async ({ page }) => {
    await loginBackoffice(page);
    await page.goto('/admin/ruta-inexistente');
    await expect(page).toHaveURL(/\/admin\/dashboard/);
  });
});
