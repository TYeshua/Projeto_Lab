import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  ativarDuasEtapas,
  cadastrar,
  codigoErrado,
  confirmarSegundaEtapa,
  entrar,
  esquecerChaveTotp,
  hasSupabaseEnvConfigured,
  menuDaConta,
  sair,
  SENHA,
  semViolacoesGraves,
} from './helpers';

// Fase 2A — Bloco A contra o Supabase local: perfil completo e verificação em duas etapas.
test.describe.configure({ mode: 'serial' });
test.skip(
  !hasSupabaseEnvConfigured(),
  'Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY: os testes de fluxo precisam do Supabase local (supabase start).',
);

const id = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const pessoa = { nome: 'Bolsista Perfil 2A', email: `perfil.2a.${id}@lab.local` };

test('T-FE-2A-A1..A3: matrícula, foto e currículos no perfil', async ({ page }) => {
  test.setTimeout(180_000);
  await cadastrar(page, pessoa.nome, pessoa.email, 'IC');
  await page.goto('/perfil');

  // A1. Matrícula: recusa formato inválido e salva o válido.
  await page.getByLabel('Matrícula (opcional)').fill('ab');
  await page.getByRole('button', { name: 'Salvar perfil' }).click();
  await expect(page.getByText(/A matrícula deve ter de 3 a 30 caracteres/)).toBeVisible();
  await page.getByLabel('Matrícula (opcional)').fill('2024.0001-AB');
  await page.getByLabel('Universidade ou órgão (opcional)').fill('UFPA');
  await page.getByRole('button', { name: 'Salvar perfil' }).click();
  await expect(page.getByText('Perfil atualizado com sucesso.')).toBeVisible({ timeout: 20_000 });
  await page.reload();
  await expect(page.getByLabel('Matrícula (opcional)')).toHaveValue('2024.0001-AB');

  // A2. Foto: convertida no navegador e enviada ao bucket privado.
  await page
    .locator('#perfil-foto')
    .setInputFiles(resolve(process.cwd(), 'tests/e2e/fixtures/foto.jpg'));
  await expect(page.getByRole('button', { name: 'Trocar foto' })).toBeVisible({ timeout: 30_000 });

  // A3. Currículo: ORCID com dígito verificador errado é recusado; o certo entra normalizado.
  await page.getByLabel('Tipo').selectOption('ORCID');
  await page.getByLabel('Link', { exact: true }).fill('0000-0002-1825-0098');
  await page.getByRole('button', { name: 'Adicionar currículo' }).click();
  await expect(page.getByText(/não confere com o dígito verificador/)).toBeVisible();
  await page.getByLabel('Link', { exact: true }).fill('0000-0002-1825-0097');
  await page.getByRole('button', { name: 'Adicionar currículo' }).click();
  await expect(page.getByRole('link', { name: 'orcid.org/0000-0002-1825-0097' })).toBeVisible({
    timeout: 20_000,
  });

  await semViolacoesGraves(page, '/perfil');
});

test('T-FE-2A-A4: login com e sem 2FA, código errado e código de recuperação', async ({ page }) => {
  test.setTimeout(240_000);
  await entrar(page, pessoa.email);
  await page.goto('/perfil#seguranca');
  const codigos = await ativarDuasEtapas(page, pessoa.email);
  expect(codigos).toHaveLength(10);
  await expect(page.getByText('Ativa', { exact: true })).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // Senha certa não basta: a segunda etapa recusa código errado e aceita o do aplicativo.
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(pessoa.email);
  await page.getByLabel('Senha').fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Verificação em duas etapas' })).toBeVisible({
    timeout: 20_000,
  });
  // Sessão incompleta não abre rota protegida.
  await page.goto('/perfil');
  await expect(page).toHaveURL(/\/entrar\/verificacao/);
  await semViolacoesGraves(page, '/entrar/verificacao');
  await page.getByLabel('Código do aplicativo').fill(codigoErrado(pessoa.email));
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText(/Código incorreto ou vencido/)).toBeVisible({ timeout: 20_000 });
  await confirmarSegundaEtapa(page, pessoa.email);
  await expect(menuDaConta(page)).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/perfil/);
  await sair(page);

  // Sem o celular: o código de recuperação entra uma vez e desliga a verificação.
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(pessoa.email);
  await page.getByLabel('Senha').fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('button', { name: /usar um código de recuperação/ }).click();
  await page.getByLabel('Código de recuperação').fill(codigos[0]!);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText('A verificação em duas etapas foi desligada.')).toBeVisible({
    timeout: 20_000,
  });
  esquecerChaveTotp(pessoa.email);
  await sair(page);

  // Conta sem fator: entra só com a senha.
  await entrar(page, pessoa.email);
  await expect(page).not.toHaveURL(/\/entrar\/verificacao/);
});

test('T-FE-2A-A4b: quem vai coordenar ativa a verificação antes de criar o laboratório', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const coord = { nome: 'Coord 2A', email: `coord.2a.${id}@lab.local` };
  await cadastrar(page, coord.nome, coord.email, 'POSDOC');
  await expect(page).toHaveURL(/\/comecar/);
  await expect(page.getByLabel('Nome do laboratório')).toHaveCount(0);
  await ativarDuasEtapas(page, coord.email);
  await page.getByLabel('Nome do laboratório').fill(`Lab 2A ${id}`);
  await page.getByLabel('Código do primeiro projeto (opcional)').fill('PRO-2A');
  await page.getByLabel('Título do primeiro projeto (opcional)').fill('Projeto do Bloco A');
  await page.getByRole('button', { name: 'Criar laboratório' }).click();
  await expect(page).toHaveURL(/\/lab$/);
  await expect(page.getByRole('link', { name: 'PRO-2A' })).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // Na volta, a coordenação passa pela segunda etapa antes de ver o laboratório.
  await entrar(page, coord.email);
  await page.goto('/lab');
  await expect(page.getByRole('link', { name: 'PRO-2A' })).toBeVisible({ timeout: 20_000 });
});
