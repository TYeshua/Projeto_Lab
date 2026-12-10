import { expect, test, type Page } from '@playwright/test';
import {
  ativarDuasEtapas,
  cadastrar,
  confirmarSegundaEtapa,
  hasSupabaseEnvConfigured,
  menuDaConta,
  sair,
  SENHA,
  semViolacoesGraves,
} from './helpers';

// Fase 2B — H0 contra o Supabase local: aparelho confiável e sessão que dura dias.
test.describe.configure({ mode: 'serial' });
test.skip(
  !hasSupabaseEnvConfigured(),
  'Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY: os testes de fluxo precisam do Supabase local (supabase start).',
);

const id = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const pessoa = { nome: 'Bolsista Aparelho H0', email: `aparelho.h0.${id}@lab.local` };
const verificacao = (page: Page) =>
  page.getByRole('heading', { name: 'Verificação em duas etapas' });

async function senha(page: Page) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(pessoa.email);
  await page.getByLabel('Senha').fill(SENHA);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

/** aal do token guardado pelo supabase-js neste navegador. */
async function aalDoToken(page: Page): Promise<string | undefined> {
  return page.evaluate(() => {
    const chave = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
    const sessao = chave
      ? (JSON.parse(localStorage.getItem(chave) ?? '{}') as { access_token?: string })
      : {};
    const corpo = sessao.access_token?.split('.')[1] ?? '';
    if (!corpo) return undefined;
    return (JSON.parse(atob(corpo.replace(/-/g, '+').replace(/_/g, '/'))) as { aal?: string }).aal;
  });
}

test('T-FE-2B-H0: aparelho confiável, remoção e sessão aal2 que sobrevive a 3 dias', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await cadastrar(page, pessoa.nome, pessoa.email, 'MESTRADO');
  await page.goto('/perfil#seguranca');
  await ativarDuasEtapas(page, pessoa.email);
  await sair(page);

  // Código com a caixa marcada: este aparelho passa a ser confiável.
  await senha(page);
  await confirmarSegundaEtapa(page, pessoa.email, { confiar: true });
  await expect(menuDaConta(page)).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // Novo login com a senha neste aparelho: não pede o código.
  await senha(page);
  await expect(menuDaConta(page)).toBeVisible({ timeout: 20_000 });
  await expect(verificacao(page)).toHaveCount(0);
  await page.goto('/perfil#seguranca');
  const lista = page.getByRole('list', { name: 'Aparelhos confiáveis' });
  await expect(lista.getByText('Este aparelho')).toBeVisible({ timeout: 20_000 });
  await semViolacoesGraves(page, '/perfil (aparelhos confiáveis)');

  // Remover este aparelho, numa sessão que entrou por ele, pede o código na hora.
  await lista.getByRole('button', { name: 'Remover' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remover' }).click();
  await confirmarSegundaEtapa(page, pessoa.email);
  await expect(menuDaConta(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Nenhum aparelho confiável.')).toBeVisible({ timeout: 20_000 });
  expect(await aalDoToken(page)).toBe('aal2');

  // H0.1: sessão com o código, relógio 3 dias à frente, app reaberto: continua aal2.
  await page.clock.install({ time: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000) });
  await page.reload();
  await expect(menuDaConta(page)).toBeVisible({ timeout: 30_000 });
  await expect(verificacao(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/perfil/);
  await expect.poll(() => aalDoToken(page), { timeout: 20_000 }).toBe('aal2');
});
