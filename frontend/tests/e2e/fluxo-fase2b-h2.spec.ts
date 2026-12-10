import { expect, test } from '@playwright/test';
import {
  ativarDuasEtapas,
  hasSupabaseEnvConfigured,
  menuDaConta,
  semViolacoesGraves,
} from './helpers';

// Fase 2B — H2 contra o Supabase local (seed): a Marina é bolsista no Lab H2 Um, colaboradora no
// Lab H2 Dois e coordenadora do Lab H2 Três. O Início junta os três, com o papel de cada um, e o
// seletor no topo da navegação mostra um laboratório por vez.
test.describe.configure({ mode: 'serial' });
test.skip(
  !hasSupabaseEnvConfigured(),
  'Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY: os testes de fluxo precisam do Supabase local (supabase start).',
);

const marina = 'tres.labs@lab.local';

test('T-FE-2B-H2: uma pessoa em três laboratórios com papéis diferentes', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(marina);
  await page.getByLabel('Senha').fill('lab-local-123');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(menuDaConta(page)).toBeVisible({ timeout: 20_000 });

  // Coordenadora do Lab H2 Três: a verificação em duas etapas vem primeiro.
  await expect(
    page.getByRole('heading', { name: 'Ative a verificação em duas etapas' }),
  ).toBeVisible({
    timeout: 20_000,
  });
  await ativarDuasEtapas(page, marina);

  // Início: os três laboratórios, cada um com o papel dela.
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Lab H2 Um' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Lab H2 Dois' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lab H2 Três' })).toBeVisible();
  await expect(page.getByText('Bolsista', { exact: true })).toBeVisible();
  await expect(page.getByText('Colaborador', { exact: true })).toBeVisible();
  await expect(page.getByText('Coordenação', { exact: true }).first()).toBeVisible();
  await semViolacoesGraves(page, '/ (três laboratórios)');

  // Seletor no topo da navegação: só o Lab H2 Dois, onde ela colabora (sem plano).
  const seletor = page.locator('#escopo-de-lab');
  await seletor.selectOption({ label: 'Lab H2 Dois · Colaborador' });
  await expect(page.getByRole('heading', { name: 'Lab H2 Dois' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lab H2 Um' })).toHaveCount(0);
  await expect(page.getByText('Onde você colabora')).toBeVisible();
  await expect(page.getByText('Plano da Marina no Lab Um')).toHaveCount(0);

  // A escolha fica no aparelho.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Lab H2 Um' })).toHaveCount(0, {
    timeout: 20_000,
  });
  await expect(page.getByRole('heading', { name: 'Lab H2 Dois' })).toBeVisible();

  // De volta a "Todos": o plano do Lab Um aparece, com o nome do laboratório.
  await seletor.selectOption({ label: 'Todos os laboratórios' });
  await expect(page.getByText('Plano da Marina no Lab Um').first()).toBeVisible({
    timeout: 20_000,
  });
});
