// Simulação com robôs (tests/simulacao): montagem dos laboratórios e rotina diária.
// ROBO_BASE_URL aponta para o ambiente (a homologação). Sem ele: o ensaio no build local com o
// Supabase local (CI). ROBO_VER=1 abre os navegadores, em velocidade de gente, para assistir.
import { defineConfig } from '@playwright/test';

const PORT = 4173;
const VER = process.env.ROBO_VER === '1';

export default defineConfig({
  testDir: './tests/simulacao',
  testMatch: '**/*.sim.ts',
  outputDir: './test-results/simulacao',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 4 * 60 * 60_000,
  reporter: 'list',
  use: {
    headless: !VER,
    launchOptions: VER ? { slowMo: 60 } : undefined,
    // Os navegadores de cada robô são abertos pelo palco (palco.ts), com o vídeo de cada um.
    trace: 'off',
    video: 'off',
  },
  webServer: process.env.ROBO_BASE_URL
    ? undefined
    : {
        command: 'npm run preview:e2e',
        port: PORT,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
});
