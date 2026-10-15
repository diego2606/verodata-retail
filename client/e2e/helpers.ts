import { expect, type Page } from '@playwright/test';

/** Credenciales creadas por `server/scripts/e2e-admin.js`. */
export const E2E_ADMIN = {
  email: 'e2e.superadmin@verodata.test',
  password: 'E2ePassword123',
};

export const PROVEEDOR_E2E = 'Proveedor E2E';

/** Sufijo único por corrida para no chocar con datos previos. */
export const SUFIJO = Date.now().toString().slice(-9);

/** Inicia sesión en el Backoffice con la cuenta E2E. */
export async function loginBackoffice(page: Page): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(E2E_ADMIN.email);
  await page.locator('#password').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard/);
}

/** Abre una sección del sidebar. */
export async function irASeccion(page: Page, etiqueta: string): Promise<void> {
  await page.getByRole('link', { name: etiqueta, exact: true }).click();
}
