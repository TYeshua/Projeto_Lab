import { expect, test } from '@playwright/test';
import { entrar, hasSupabaseEnvConfigured, semViolacoesGraves } from './helpers';

// Fase 2B — H7 contra o Supabase local (seed do H4): a pesquisadora escolhe "Floresta e areia"
// em Meu perfil → Aparência, vê na hora (pré-visualização), salva, recarrega (vem do perfil) e
// volta ao padrão.
test.describe.configure({ mode: 'serial' });
test.skip(
  !hasSupabaseEnvConfigured(),
  'Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY: os testes de fluxo precisam do Supabase local (supabase start).',
);

const pesquisadora = 'pesq2.h4@lab.local';

test('T-FE-2B-H7: paleta pessoal com pré-visualização, salva no perfil e de volta ao padrão', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await entrar(page, pesquisadora, 'lab-local-123');
  await page.goto('/perfil');
  const html = page.locator('html');
  await expect(html).not.toHaveAttribute('data-paleta');

  await page.getByRole('radio', { name: 'Floresta e areia' }).check();
  // Pré-visualização: vale na hora, antes de salvar.
  await expect(html).toHaveAttribute('data-paleta', '');
  await page.getByRole('button', { name: 'Salvar paleta' }).click();
  await expect(page.getByText('Aparência salva.')).toBeVisible({ timeout: 20_000 });
  await semViolacoesGraves(page, '/perfil (paleta Floresta)');

  // Recarregada, a paleta volta (cópia local e perfil).
  await page.reload();
  await expect(html).toHaveAttribute('data-paleta', '', { timeout: 20_000 });
  await expect(page.getByRole('radio', { name: 'Floresta e areia' })).toBeChecked({
    timeout: 20_000,
  });

  await page.getByRole('button', { name: 'Voltar ao padrão' }).click();
  await expect(html).not.toHaveAttribute('data-paleta');
  await page.getByRole('button', { name: 'Salvar paleta' }).click();
  await expect(page.getByText('Aparência salva.')).toBeVisible({ timeout: 20_000 });
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Petróleo e pêssego (padrão)' })).toBeChecked({
    timeout: 20_000,
  });
  await expect(html).not.toHaveAttribute('data-paleta');
});
