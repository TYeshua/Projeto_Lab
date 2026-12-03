// T-UI-10 · Navegação por teclado no shell: barra lateral, recolher e expandir, menu da
// conta, seletor de laboratório, barra inferior e folha "Mais".
import { expect, test, type Page } from '@playwright/test';
import { instalarMock } from './mock';

async function nomeDoFoco(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return '';
    return (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
  });
}

/** Aperta Tab até achar um foco cujo nome casa com `alvo` (ou desiste em `limite`). */
async function tabAte(page: Page, alvo: RegExp, limite = 40): Promise<string[]> {
  const vistos: string[] = [];
  for (let i = 0; i < limite; i++) {
    await page.keyboard.press('Tab');
    const nome = await nomeDoFoco(page);
    vistos.push(nome);
    if (alvo.test(nome)) return vistos;
  }
  throw new Error(`Não chegou a ${alvo} com Tab. Focos: ${vistos.join(' | ')}`);
}

test.describe('T-UI-10 · shell no desktop', () => {
  // O Playwright exige desestruturar o primeiro argumento (fixtures), mesmo vazio.
  // eslint-disable-next-line no-empty-pattern
  test.beforeEach(({}, info) => {
    test.skip(!info.project.name.startsWith('desktop'), 'Só no desktop');
  });

  test('barra lateral pelo teclado, com o item ativo marcado', async ({ page }) => {
    await instalarMock(page, 'coordenacao-40-bolsistas');
    await page.goto('/revisoes');
    await page.waitForLoadState('networkidle');
    const vistos = await tabAte(page, /Menu da conta/);
    for (const esperado of [
      /Pular para o conteúdo/,
      /^Início$/,
      /Fila de revisão/,
      /Visão geral/,
      /Projetos e membros/,
      /Métricas do piloto/,
      /Dar opinião/,
    ]) {
      expect(
        vistos.some((v) => esperado.test(v)),
        `${esperado} na ordem do Tab`,
      ).toBe(true);
    }
    const ativo = page.locator('aside nav a[aria-current="page"]');
    await expect(ativo).toHaveCount(1);
    await expect(ativo).toContainText('Fila de revisão');
  });

  test('recolher e expandir a barra; a escolha fica guardada', async ({ page }) => {
    await instalarMock(page, 'pesquisador-ic');
    await page.goto('/');
    const recolher = page.getByRole('button', { name: 'Recolher a barra lateral' });
    await recolher.focus();
    await page.keyboard.press('Enter');
    const expandir = page.getByRole('button', { name: 'Expandir a barra lateral' });
    await expect(expandir).toBeVisible();
    await expect(page.locator('aside')).toHaveCSS('width', '64px');
    // Ícones sozinhos mantêm o nome acessível.
    await expect(page.locator('aside').getByRole('link', { name: 'Meus planos' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Expandir a barra lateral' })).toBeVisible();
    await page.getByRole('button', { name: 'Expandir a barra lateral' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('aside')).toHaveCSS('width', '248px');
  });

  test('menu da conta: abre pelo teclado, setas percorrem, Esc fecha e devolve o foco', async ({
    page,
  }) => {
    await instalarMock(page, 'pesquisador-ic');
    await page.goto('/');
    const botao = page.locator('aside').getByRole('button', { name: 'Menu da conta' });
    await botao.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu', { name: 'Menu da conta' });
    await expect(menu).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Meu perfil' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitemradio', { name: 'Claro' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitem', { name: 'Sair' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(botao).toBeFocused();
  });

  test('tema escolhido no menu da conta vale na hora', async ({ page }) => {
    await instalarMock(page, 'pesquisador-ic');
    await page.goto('/');
    await page.locator('aside').getByRole('button', { name: 'Menu da conta' }).click();
    await page.getByRole('menuitemradio', { name: 'Escuro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'escuro');
    await page.locator('aside').getByRole('button', { name: 'Menu da conta' }).click();
    await page.getByRole('menuitemradio', { name: 'Do sistema' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-tema', /.+/);
  });

  test('seletor de laboratório troca o laboratório em foco', async ({ page }) => {
    await instalarMock(page, 'coordenacao-40-bolsistas');
    await page.goto('/');
    const seletor = page.getByLabel('Laboratório em foco');
    await expect(seletor).toBeVisible();
    const opcoes = await seletor.locator('option').allTextContents();
    expect(opcoes).toHaveLength(2);
    await seletor.focus();
    await seletor.selectOption({ label: 'Laboratório de Simulação de Poços' });
    await expect(page).toHaveURL(/\/lab\/[0-9a-f-]+$/);
    await expect(page.locator('aside').getByRole('link', { name: 'Visão geral' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

test.describe('T-UI-10 · shell no celular', () => {
  // O Playwright exige desestruturar o primeiro argumento (fixtures), mesmo vazio.
  // eslint-disable-next-line no-empty-pattern
  test.beforeEach(({}, info) => {
    test.skip(!info.project.name.startsWith('celular'), 'Só no celular');
  });

  test('barra inferior por papel e folha "Mais" pelo teclado', async ({ page }) => {
    await instalarMock(page, 'coordenacao-40-bolsistas');
    await page.goto('/');
    const barra = page.getByRole('navigation', { name: 'Navegação principal' });
    await expect(barra.getByRole('link')).toHaveText([/Início/, /Fila/, /Laboratório/]);
    const mais = barra.getByRole('button', { name: 'Mais' });
    await mais.focus();
    await page.keyboard.press('Enter');
    const folha = page.getByRole('dialog', { name: 'Mais' });
    await expect(folha).toBeVisible();
    await expect(folha.getByRole('link', { name: 'Métricas do piloto' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(folha).toBeHidden();
    await expect(mais).toBeFocused();
  });

  test('menu da conta e seletor de laboratório abrem como folha', async ({ page }) => {
    await instalarMock(page, 'coordenacao-40-bolsistas');
    await page.goto('/');
    await page.getByRole('button', { name: 'Menu da conta' }).click();
    const conta = page.getByRole('dialog');
    await expect(conta.getByRole('button', { name: 'Sair' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Laboratório em foco/ }).click();
    const labs = page.getByRole('dialog', { name: 'Laboratório em foco' });
    await expect(labs.getByRole('button')).toHaveCount(3); // 2 laboratórios + Fechar
  });

  test('a barra inferior não cobre o elemento com foco', async ({ page }) => {
    await instalarMock(page, 'coordenacao-40-bolsistas');
    await page.goto('/revisoes');
    await page.waitForLoadState('networkidle');
    const alturaJanela = page.viewportSize()?.height ?? 844;
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      const caixa = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        // O link "Pular para o conteúdo" aparece de propósito por cima das barras.
        if (!el || el.matches('a[href="#conteudo"]')) return null;
        if (el.closest('nav[aria-label="Navegação principal"], header')) return null;
        const r = el.getBoundingClientRect();
        return { topo: r.top, base: r.bottom };
      });
      if (!caixa) continue;
      // 64 px da barra inferior + 56 px da superior.
      expect(caixa.base, 'foco escondido pela barra inferior').toBeLessThanOrEqual(
        alturaJanela - 64,
      );
      expect(caixa.topo, 'foco escondido pela barra superior').toBeGreaterThanOrEqual(56);
    }
  });
});
