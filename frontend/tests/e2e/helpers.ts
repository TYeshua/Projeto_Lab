import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const SENHA = 'senha-teste-123';

export function hasSupabaseEnvConfigured(): boolean {
  if (process.env.VITE_SUPABASE_URL?.trim() && process.env.VITE_SUPABASE_ANON_KEY?.trim())
    return true;
  for (const nome of ['.env', '.env.local']) {
    const caminho = resolve(process.cwd(), nome);
    if (!existsSync(caminho)) continue;
    const conteudo = readFileSync(caminho, 'utf8');
    if (
      /^VITE_SUPABASE_URL\s*=\s*\S+/m.test(conteudo) &&
      /^VITE_SUPABASE_ANON_KEY\s*=\s*\S+/m.test(conteudo)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Fase 1D: "Sair" fica no menu da conta (barra lateral no desktop). O botão do menu é o
 * sinal de que a sessão abriu.
 */
export function menuDaConta(page: Page) {
  return page.getByRole('button', { name: 'Menu da conta' }).first();
}

export async function cadastrar(
  page: Page,
  nome: string,
  email: string,
  nivel: 'IC' | 'MESTRADO' | 'DOUTORADO' | 'POSDOC' | 'OUTRO' = 'MESTRADO',
) {
  if (!page.url().includes('/cadastro')) await page.goto('/cadastro');
  await page.getByLabel('Nome completo').fill(nome);
  await page.getByLabel('Seu nível atual').selectOption(nivel);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByLabel('Repita a senha').fill(SENHA);
  await page.getByLabel(/Li e aceito os/).check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(menuDaConta(page)).toBeVisible({
    timeout: 20_000,
  });
}

export async function entrar(page: Page, email: string, senha: string = SENHA) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(menuDaConta(page)).toBeVisible({
    timeout: 20_000,
  });
}

export async function sair(page: Page) {
  await menuDaConta(page).click();
  // Desktop: menu suspenso; celular: folha que sobe de baixo.
  await page
    .getByRole('menuitem', { name: 'Sair' })
    .or(page.getByRole('dialog').getByRole('button', { name: 'Sair' }))
    .click();
  await expect(page).toHaveURL(/\/entrar/);
}

export async function semViolacoesGraves(page: Page, contexto: string) {
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const graves = resultado.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    graves.map(
      (v) =>
        `${v.id}: ${v.help} (${v.nodes.length} elemento(s)) → ${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(' '))
          .join(' | ')}`,
    ),
    `Violações de acessibilidade em ${contexto}`,
  ).toEqual([]);
}

export async function esperarSalvo(page: Page) {
  await expect(page.getByText(/salvo às/i)).toBeVisible({ timeout: 20_000 });
}
