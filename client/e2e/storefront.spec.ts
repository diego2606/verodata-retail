import { expect, test } from '@playwright/test';
import { SUFIJO } from './helpers';

test.describe('Tienda pública · registro por correo', () => {
  test('la home carga con el contenido de la portada', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/VeroData/i);
    // Hay al menos un enlace al catálogo en la portada.
    await expect(page.getByRole('link', { name: /catálogo/i }).first()).toBeVisible();
  });

  test('un visitante puede crear su cuenta y queda autenticado', async ({ page }) => {
    const email = `e2e.cliente.${SUFIJO}@verodata.test`;

    await page.goto('/cuenta/registro');
    await expect(page.getByRole('heading', { name: /crear mi cuenta/i })).toBeVisible();

    await page.locator('#reg-tipo').selectOption('DNI');
    await page.locator('#reg-numero').fill(`8${SUFIJO}`);
    await page.locator('#reg-nombres').fill('E2E');
    await page.locator('#reg-apellidos').fill('Cliente');
    await page.locator('#reg-email').fill(email);
    await page.locator('#reg-password').fill('E2eCliente123');
    await page.locator('#reg-confirmar').fill('E2eCliente123');

    await page.getByRole('button', { name: 'Crear cuenta' }).click();

    // El registro hace login automático y entra al perfil.
    await expect(page).toHaveURL(/\/cuenta\/perfil/, { timeout: 15_000 });
    await expect(page.getByText(email)).toBeVisible();
  });

  test('el registro avisa cuando las contraseñas no coinciden', async ({ page }) => {
    await page.goto('/cuenta/registro');
    await page.locator('#reg-password').fill('E2eCliente123');
    await page.locator('#reg-confirmar').fill('OtraPassword123');
    await expect(page.getByText(/las contraseñas no coinciden/i)).toBeVisible();
  });
});
