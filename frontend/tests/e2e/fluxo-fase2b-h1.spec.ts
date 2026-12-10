import { expect, test } from '@playwright/test';
import {
  ativarDuasEtapas,
  cadastrar,
  hasSupabaseEnvConfigured,
  menuDaConta,
  sair,
  semViolacoesGraves,
} from './helpers';

// Fase 2B — H1 contra o Supabase local: a coordenação cria um plano para quem ainda não tem conta;
// a pessoa entra pelo convite pessoal e já fica responsável pelo plano.
test.describe.configure({ mode: 'serial' });
test.skip(
  !hasSupabaseEnvConfigured(),
  'Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY: os testes de fluxo precisam do Supabase local (supabase start).',
);

const id = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const coord = { nome: 'Coord H1', email: `coord.h1.${id}@lab.local` };
const nova = { nome: 'Bolsista Convidada H1', email: `bolsista.h1.${id}@lab.local` };

test('T-FE-2B-H1: plano criado pela coordenação com convite pessoal', async ({ page }) => {
  test.setTimeout(240_000);
  await cadastrar(page, coord.nome, coord.email, 'POSDOC');
  await ativarDuasEtapas(page, coord.email);
  await page.getByLabel('Nome do laboratório').fill(`Lab H1 ${id}`);
  await page.getByLabel('Código do primeiro projeto (opcional)').fill('PRO-H1');
  await page.getByLabel('Título do primeiro projeto (opcional)').fill('Projeto do H1');
  await page.getByRole('button', { name: 'Criar laboratório' }).click();
  await page.getByRole('link', { name: 'PRO-H1' }).click();

  // Mais ações → Criar plano para alguém (sem conta)
  await page.getByRole('button', { name: /Mais ações/ }).click();
  await page.getByRole('menuitem', { name: 'Criar plano para alguém' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Criar plano para alguém' });
  await dialogo.getByLabel('Título do plano').fill('Plano preparado pela coordenação');
  await dialogo.getByLabel('Alguém que ainda não tem conta').check();
  await dialogo.getByLabel('E-mail da pessoa (opcional)').fill(nova.email);
  await dialogo.getByRole('button', { name: 'Criar e escrever o plano' }).click();
  await expect(page).toHaveURL(/\/planos\/.+\/editar/, { timeout: 20_000 });
  await expect(page.getByText('Editando como coordenação')).toBeVisible();

  // Página do plano: o link do convite pessoal
  await page.getByRole('button', { name: 'Pré-visualizar' }).click();
  await expect(page.getByText('Aguardando o bolsista')).toBeVisible({ timeout: 20_000 });
  const link = (await page.getByText(/\/convite\/[A-Za-z0-9]{12}$/).textContent())?.trim() ?? '';
  expect(link).toMatch(/\/convite\/[A-Za-z0-9]{12}$/);
  await semViolacoesGraves(page, '/planos (coordenação)');
  await sair(page);

  // A pessoa abre o link, cria a conta e já é responsável pelo plano
  await page.goto(new URL(link).pathname);
  await expect(page).toHaveURL(/\/cadastro/);
  await cadastrar(page, nova.nome, nova.email, 'IC');
  await expect(page.getByText(/já é responsável pelo plano/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole('link', { name: 'Ver o meu plano' }).click();
  await expect(page.getByRole('heading', { name: 'Plano preparado pela coordenação' })).toBeVisible(
    {
      timeout: 20_000,
    },
  );
  await expect(menuDaConta(page)).toBeVisible();
});
