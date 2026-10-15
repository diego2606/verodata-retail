import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas E2E (navegador) del Backoffice y la Tienda.
 *
 * Requiere la API (`server`, puerto 3000) y el front (`client`, puerto 5173).
 * Si ya están levantados, Playwright los reutiliza; si no, los arranca.
 *
 * Antes de la primera corrida:  npm --prefix server run e2e:seed
 * Al terminar:                 npm --prefix server run e2e:clean
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list']],
  timeout: 30_000,
  expect: { timeout: 10_000 },

  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

  webServer: [
    {
      command: 'npm run dev',
      cwd: '../server',
      url: 'http://localhost:3000/api/v1/status',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: 'npm run dev',
      cwd: '.',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
