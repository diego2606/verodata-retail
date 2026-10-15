import { expect, test } from '@playwright/test';
import { SUFIJO, loginBackoffice } from './helpers';

/**
 * HU002/HU003/HU005 en el navegador: alta, edición, bloqueo y desbloqueo de
 * colaboradores desde el backoffice. El limpiador `e2e-admin.js --clean` borra
 * las cuentas `e2e.*`.
 */
test.describe('Backoffice · colaboradores', () => {
  const email = `e2e.colab.${SUFIJO}@verodata.test`;
  const documento = `7${SUFIJO}`;

  test('alta → búsqueda → edición → bloqueo → desbloqueo', async ({ page }) => {
    await loginBackoffice(page);
    await page.goto('/admin/users');

    // ── Alta ───────────────────────────────────────────────────────────────
    await page.getByRole('button', { name: /nuevo colaborador/i }).click();
    await expect(page.getByText('Nuevo colaborador interno')).toBeVisible();

    await page.locator('#numero_documento').fill(documento);
    await page.locator('#nombres').fill('E2E');
    await page.locator('#apellidos').fill('Colaborador');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('E2eColaborador123');
    await page.locator('#telefono').fill('988777666');

    // Selector de rol (listbox propio): abrir y elegir ADMIN.
    await page.locator('#id_rol').click();
    await page.getByRole('option', { name: 'ADMIN', exact: true }).click();

    await page.getByRole('button', { name: 'Registrar colaborador' }).click();
    await expect(page.getByText(/registrado|creado/i).first()).toBeVisible({ timeout: 15_000 });

    // ── Búsqueda ───────────────────────────────────────────────────────────
    await page.getByPlaceholder(/buscar por email o documento/i).fill(email);
    const fila = page.getByRole('row', { name: new RegExp(email) });
    await expect(fila).toBeVisible();

    // ── Edición ────────────────────────────────────────────────────────────
    await fila.getByRole('button', { name: 'Editar' }).click();
    await expect(page.getByText('Editar colaborador')).toBeVisible();
    await page.locator('#edit-nombres').fill('E2E Editado');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText(/actualizado/i).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('row', { name: /E2E Editado/ })).toBeVisible();

    // ── Bloqueo ────────────────────────────────────────────────────────────
    await page.getByRole('row', { name: new RegExp(email) }).getByRole('button', { name: 'Bloquear' }).click();
    await expect(page.getByText(/bloquear cuenta/i)).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Bloquear', exact: true }).click();
    await expect(
      page.getByRole('row', { name: new RegExp(email) }).getByRole('button', { name: 'Desbloquear' })
    ).toBeVisible({ timeout: 15_000 });

    // ── Desbloqueo ─────────────────────────────────────────────────────────
    await page
      .getByRole('row', { name: new RegExp(email) })
      .getByRole('button', { name: 'Desbloquear' })
      .click();
    await expect(page.getByText(/desbloquear cuenta/i)).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Desbloquear', exact: true }).click();
    await expect(
      page.getByRole('row', { name: new RegExp(email) }).getByRole('button', { name: 'Bloquear' })
    ).toBeVisible({ timeout: 15_000 });
  });
});
