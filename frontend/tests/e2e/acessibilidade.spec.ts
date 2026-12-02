import { expect, test } from '@playwright/test';
import { semViolacoesGraves } from './helpers';

// Telas públicas: rodam mesmo sem Supabase configurado.
test('T-FE-1A-07a: /entrar, /cadastro e /recuperar-senha sem violações graves de acessibilidade', async ({
  page,
}) => {
  for (const rota of ['/entrar', '/cadastro', '/recuperar-senha']) {
    await page.goto(rota);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await semViolacoesGraves(page, rota);
  }
});

test('rotas protegidas mandam para /entrar', async ({ page }) => {
  await page.goto('/planos/qualquer/editar');
  await expect(page).toHaveURL(/\/entrar/);
});
