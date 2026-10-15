import { expect, test } from '@playwright/test';
import { PROVEEDOR_E2E, loginBackoffice } from './helpers';

/**
 * HU036 en el navegador: crear una orden de reposición y confirmar la recepción
 * desde la pantalla de detalle. El limpiador revierte el stock y borra la orden.
 */
test.describe('Backoffice · reposiciones', () => {
  test('crear orden y confirmar la recepción de mercadería', async ({ page }) => {
    await loginBackoffice(page);
    await page.goto('/admin/reposiciones');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/reposiciones/i);

    // ── Crear la orden ─────────────────────────────────────────────────────
    await page.getByRole('link', { name: /nueva reposición/i }).first().click();
    await expect(page).toHaveURL(/\/admin\/reposiciones\/nueva/);

    await page.getByLabel('Proveedor de la orden').click();
    await page.getByRole('option', { name: PROVEEDOR_E2E }).click();

    await page.getByRole('button', { name: /agregar producto/i }).click();
    await page.getByLabel('Producto de la línea').click();
    await page.getByRole('option').nth(1).click(); // primer producto real de la lista

    await page.getByLabel('Costo unitario').fill('12.5');
    await page.getByLabel('Cantidad pedida').fill('2');

    // Totales en vivo.
    await expect(page.getByText(/S\/\s*25[.,]00/).first()).toBeVisible();

    await page.getByRole('button', { name: /guardar orden/i }).click();

    // ── Detalle y recepción ────────────────────────────────────────────────
    await expect(page).toHaveURL(/\/admin\/reposiciones\/[0-9a-f-]{36}/, { timeout: 15_000 });
    const botonRecepcion = page.getByRole('button', { name: /confirmar recepción de mercadería/i });
    await expect(botonRecepcion).toBeVisible();

    await botonRecepcion.click();

    // Tras confirmar: badge verde, botón fuera y mensaje de éxito.
    await expect(page.getByText(/unidad\(es\) sumadas al stock/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Recibido').first()).toBeVisible();
    await expect(botonRecepcion).toHaveCount(0);
  });

  test('una orden recibida ya no ofrece confirmar la recepción', async ({ page }) => {
    await loginBackoffice(page);
    await page.goto('/admin/reposiciones');

    // La primera orden con estado Recibido no muestra el botón en su detalle.
    const fila = page.getByRole('row', { name: /Recibido/ }).first();
    await fila.getByRole('link', { name: /ver detalle/i }).click();

    await expect(page.getByRole('button', { name: /confirmar recepción de mercadería/i })).toHaveCount(0);
    await expect(page.getByText(/recepción confirmada/i)).toBeVisible();
  });
});
