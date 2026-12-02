import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

function hasSupabaseEnvConfigured(): boolean {
  if (process.env.VITE_SUPABASE_URL?.trim() && process.env.VITE_SUPABASE_ANON_KEY?.trim()) {
    return true;
  }

  const envFiles = ['.env', '.env.local'];
  for (const fileName of envFiles) {
    const fullPath = resolve(process.cwd(), fileName);
    if (!existsSync(fullPath)) {
      continue;
    }
    const content = readFileSync(fullPath, 'utf8');
    const hasUrl = /^VITE_SUPABASE_URL\s*=\s*\S+/m.test(content);
    const hasKey = /^VITE_SUPABASE_ANON_KEY\s*=\s*\S+/m.test(content);
    if (hasUrl && hasKey) {
      return true;
    }
  }

  return false;
}

test('T-FE-05: em /diagnostico o motor Python chega a Pronto em até 90 s e Rodar teste exibe ATENCAO e 33.3', async ({
  page,
}) => {
  await page.goto('/diagnostico');

  const statusBadge = page.getByTestId('engine-status-badge');
  await expect(statusBadge).toHaveText('Pronto', { timeout: 90_000 });

  const runButton = page.getByRole('button', { name: 'Rodar teste' });
  await expect(runButton).toBeEnabled();
  await runButton.click();

  const resultsRegion = page.getByTestId('diagnostic-test-results');
  await expect(resultsRegion).toBeVisible();
  await expect(resultsRegion).toContainText('ATENCAO');
  await expect(resultsRegion).toContainText('33.3');
});

test('T-FE-06: cartão Supabase mostra Conectado quando configurado ou pula com mensagem clara sem variáveis', async ({
  page,
}) => {
  test.skip(
    !hasSupabaseEnvConfigured(),
    'Variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY não configuradas no ambiente atual; pulando T-FE-06.',
  );

  await page.goto('/diagnostico');

  const supabaseCard = page.getByRole('region', { name: 'Supabase' });
  await expect(supabaseCard.getByText('Conectado', { exact: true })).toBeVisible({
    timeout: 20_000,
  });
});
