import { expect, test } from '@playwright/test';
import {
  ativarDuasEtapas,
  hasSupabaseEnvConfigured,
  menuDaConta,
  semViolacoesGraves,
} from './helpers';

// Fase 2B — H6 contra o Supabase local (seed do H4): a coordenação do Lab H4 envia o logo,
// ajusta o recorte, salva (WebP no bucket "laboratorios" + set_lab_image) e o vê no banner.
test.describe.configure({ mode: 'serial' });
test.skip(
  !hasSupabaseEnvConfigured(),
  'Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY: os testes de fluxo precisam do Supabase local (supabase start).',
);

const coordenacao = 'coord.h4@lab.local';
const LAB_H4 = '10000000-0000-0000-0000-0000000000b4';
// PNG de 2 × 1 pixels (vermelho e azul).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8DAwPAfAAcAAf9+CLHQAAAAAElFTkSuQmCC',
  'base64',
);

test('T-FE-2B-H6: a coordenação envia o logo do laboratório e o vê no banner', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(coordenacao);
  await page.getByLabel('Senha').fill('lab-local-123');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(menuDaConta(page)).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByRole('heading', { name: 'Ative a verificação em duas etapas' }),
  ).toBeVisible({ timeout: 20_000 });
  await ativarDuasEtapas(page, coordenacao);

  await page.goto(`/lab/${LAB_H4}`);
  await expect(page.getByRole('heading', { name: 'Lab H4', level: 1 })).toBeVisible({
    timeout: 20_000,
  });
  // Sem imagem: banner na cor de destaque e o logo com as iniciais.
  const banner = page.getByTestId('banner-do-lab');
  await expect(banner).toBeVisible({ timeout: 20_000 });
  await expect(banner.locator('img')).toHaveCount(0);

  await page.getByLabel('Escolher a imagem do logo').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  const dialogo = page.getByRole('dialog', { name: 'Ajustar o logo' });
  await expect(dialogo).toBeVisible();
  const recorte = dialogo.getByRole('group', { name: /Recorte do logo/ });
  await recorte.focus();
  await page.keyboard.press('ArrowLeft');
  await dialogo.getByRole('button', { name: 'Salvar logo' }).click();
  await expect(page.getByText('Logo atualizado.')).toBeVisible({ timeout: 20_000 });
  await expect(banner.locator('img')).toHaveCount(1, { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Remover logo' })).toBeVisible();
  await semViolacoesGraves(page, '/lab/:id (logo e banner)');
});
