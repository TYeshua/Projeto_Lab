import { defineConfig, devices } from '@playwright/test';

// Banco de telas simuladas (seção 10 da Fase 1D): sem Supabase, com sessão e dados de fixtures.
const PORT = 4174;

const desktop = { viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1 };
const celular = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
};

export default defineConfig({
  testDir: './tests/visual',
  testMatch: /.*\.telas\.ts/,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 60_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled', caret: 'hide' },
  },
  snapshotPathTemplate: '{testDir}/linha-de-base/{arg}-{projectName}{ext}',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'pt-BR',
    timezoneId: 'America/Belem',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop-claro',
      use: { ...devices['Desktop Chrome'], ...desktop, colorScheme: 'light' },
    },
    {
      name: 'desktop-escuro',
      use: { ...devices['Desktop Chrome'], ...desktop, colorScheme: 'dark' },
    },
    {
      name: 'celular-claro',
      use: { ...devices['Desktop Chrome'], ...celular, colorScheme: 'light' },
    },
    {
      name: 'celular-escuro',
      use: { ...devices['Desktop Chrome'], ...celular, colorScheme: 'dark' },
    },
  ],
  webServer: {
    command: 'node tests/visual/servidor-telas.mjs',
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
