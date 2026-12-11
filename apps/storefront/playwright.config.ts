import { defineConfig, devices } from '@playwright/test';

/**
 * Parcours de bout en bout sur la boutique réelle (API + base de démo).
 * Utilise le navigateur installé (Edge ou Chrome) : `PW_CHANNEL=chrome pnpm e2e` pour Chrome.
 * Les serveurs sont démarrés sur des ports dédiés, avec la base e2e (voir scripts/e2e.mjs).
 */
if (process.env.E2E_DB_ISOLATED !== '1') {
  throw new Error('Lancez les tests e2e avec « pnpm --filter @novavox/storefront e2e » (base dédiée novavox_e2e) : Playwright seul pourrait viser la base de développement.');
}
const API_PORT = process.env.E2E_API_PORT ?? '4100';
const WEB_PORT = process.env.E2E_WEB_PORT ?? '3100';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? `http://localhost:${WEB_PORT}`,
    channel: process.env.PW_CHANNEL ?? 'msedge',
    trace: 'retain-on-failure',
    locale: 'fr-FR',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL ?? 'msedge' } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: process.env.PW_CHANNEL ?? 'msedge' } },
  ],
  webServer: [
    // Jamais de réutilisation des serveurs de développement (ils pointent vers la base de développement).
    { command: 'pnpm dev:api', cwd: '../..', url: `http://localhost:${API_PORT}/api/v1/markets`, reuseExistingServer: false, timeout: 120_000 },
    { command: `pnpm --filter @novavox/storefront exec next dev -p ${WEB_PORT}`, cwd: '../..', url: `http://localhost:${WEB_PORT}/fr`, reuseExistingServer: false, timeout: 180_000 },
  ],
});
