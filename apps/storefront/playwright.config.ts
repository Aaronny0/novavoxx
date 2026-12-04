import { defineConfig, devices } from '@playwright/test';

/**
 * Parcours de bout en bout sur la boutique réelle (API + base de démo).
 * Utilise le navigateur installé (Edge ou Chrome) : `PW_CHANNEL=chrome npm run e2e` pour Chrome.
 * Les serveurs locaux existants sont réutilisés ; sinon ils sont démarrés.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    channel: process.env.PW_CHANNEL ?? 'msedge',
    trace: 'retain-on-failure',
    locale: 'fr-FR',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL ?? 'msedge' } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: process.env.PW_CHANNEL ?? 'msedge' } },
  ],
  webServer: [
    { command: 'npm run dev:api', cwd: '../..', url: 'http://localhost:4000/api/v1/markets', reuseExistingServer: true, timeout: 120_000 },
    { command: 'npm run dev:web', cwd: '../..', url: 'http://localhost:3000/fr', reuseExistingServer: true, timeout: 180_000 },
  ],
});
