import { defineConfig, devices } from '@playwright/test';

// Banco de telas simuladas (seção 10 da Fase 1D): sem Supabase, com sessão e dados de fixtures.
const PORT = 4174;

const desktop = { viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1 };
// Fase 1E: iPhone 16 Pro e iPad 11" em WebKit (o motor do Safari), em pé e deitados.
const aparelho = (width: number, height: number) => ({
  browserName: 'webkit' as const,
  viewport: { width, height },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
  colorScheme: 'light' as const,
});
// Os testes da Fase 1D ficam nos projetos dela; os aparelhos rodam só capturas e responsividade.
const SO_1E = /(responsivo|capturas)\.telas\.ts/;
const SEM_1E = /responsivo\.telas\.ts/;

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
      testIgnore: SEM_1E,
      use: { ...devices['Desktop Chrome'], ...desktop, colorScheme: 'light' },
    },
    {
      name: 'desktop-escuro',
      testIgnore: SEM_1E,
      use: { ...devices['Desktop Chrome'], ...desktop, colorScheme: 'dark' },
    },
    {
      name: 'celular-claro',
      testIgnore: SEM_1E,
      use: { ...devices['Desktop Chrome'], ...celular, colorScheme: 'light' },
    },
    {
      name: 'celular-escuro',
      testIgnore: SEM_1E,
      use: { ...devices['Desktop Chrome'], ...celular, colorScheme: 'dark' },
    },
    { name: 'iphone16pro-retrato', testMatch: SO_1E, use: aparelho(402, 874) },
    { name: 'iphone16pro-paisagem', testMatch: SO_1E, use: aparelho(874, 402) },
    { name: 'ipad11-retrato', testMatch: SO_1E, use: aparelho(820, 1180) },
    { name: 'ipad11-paisagem', testMatch: SO_1E, use: aparelho(1180, 820) },
  ],
  webServer: {
    command: 'node tests/visual/servidor-telas.mjs',
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
