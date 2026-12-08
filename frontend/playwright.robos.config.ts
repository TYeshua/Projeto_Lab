// Robôs de QA (tests/robos). Sem ROBO_BASE_URL: o build local com o Supabase local do CI.
// Com ROBO_BASE_URL: a homologação, só as jornadas @leve. Com ZAP_PROXY: todo o tráfego do
// navegador passa pelo OWASP ZAP, que aprende o app pelo que os robôs fazem (a varredura
// passiva acontece ali; a ativa, depois, em scripts/robos/zap.mjs).
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = process.env.ROBO_BASE_URL ?? `http://127.0.0.1:${PORT}`;
const ZAP = process.env.ZAP_PROXY;
// Na homologação nada de trace, vídeo ou captura: eles gravam o que é digitado (a senha das
// contas de robô) e o repositório é público, então os artefatos também são.
const HOMOLOGACAO = Boolean(process.env.ROBO_BASE_URL);

export default defineConfig({
  testDir: './tests/robos',
  testMatch: '**/*.robo.ts',
  outputDir: './test-results/robos',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 5 * 60_000,
  reporter:
    process.env.CI && !HOMOLOGACAO
      ? [['list'], ['html', { open: 'never', outputFolder: 'robos-relatorio/qa' }]]
      : 'list',
  use: {
    baseURL: BASE_URL,
    trace: HOMOLOGACAO ? 'off' : 'retain-on-failure',
    video: HOMOLOGACAO ? 'off' : 'retain-on-failure',
    screenshot: HOMOLOGACAO ? 'off' : 'only-on-failure',
    locale: 'pt-BR',
    timezoneId: 'America/Belem',
    ...(ZAP ? { proxy: { server: ZAP }, ignoreHTTPSErrors: true } : {}),
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    // Celular: toque, tela estreita e rede 4G lenta não emulada aqui (o CI já é rápido); o
    // que muda é a navegação (barra inferior e folha "Mais") e o toque no lugar do mouse.
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
  webServer: process.env.ROBO_BASE_URL
    ? undefined
    : {
        command: 'npm run preview:e2e',
        port: PORT,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
});
