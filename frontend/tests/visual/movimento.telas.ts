// T-UI-11 · prefers-reduced-motion: com a preferência ligada, nenhuma animação nem transição
// tem duração maior que zero, nas telas, nos menus, nos diálogos e nas folhas do celular.
import { expect, test, type Page } from '@playwright/test';
import { instalarMock } from './mock';
import { abrirTela, TELAS } from './telas';

/** Animações em curso (Web Animations) e transições declaradas com duração > 0. */
async function movimentoRestante(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const achados: string[] = [];
    const duracaoEmMs = (valor: string) =>
      Math.max(
        0,
        ...valor.split(',').map((v) => {
          const t = v.trim();
          return t.endsWith('ms') ? parseFloat(t) : parseFloat(t) * 1000;
        }),
      );
    for (const a of document.getAnimations()) {
      const d = Number(a.effect?.getComputedTiming().duration ?? 0);
      if (d > 0) {
        const alvo = (a.effect as KeyframeEffect | null)?.target;
        achados.push(`animação ${d} ms em ${alvo instanceof Element ? alvo.tagName : '?'}`);
      }
    }
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      for (const pseudo of [null, '::before', '::after', '::backdrop'] as const) {
        const cs = getComputedStyle(el, pseudo);
        const anim = duracaoEmMs(cs.animationDuration || '0s');
        const trans = duracaoEmMs(cs.transitionDuration || '0s');
        if (anim > 0 && cs.animationName !== 'none') {
          achados.push(`animation ${anim} ms em ${el.tagName}${pseudo ?? ''}.${el.className}`);
        }
        if (trans > 0)
          achados.push(`transition ${trans} ms em ${el.tagName}${pseudo ?? ''}.${el.className}`);
      }
    }
    return [...new Set(achados)].slice(0, 10);
  });
}

test.describe('T-UI-11 · prefers-reduced-motion', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });

  for (const tela of TELAS.filter((t) => t.chave)) {
    test(`sem movimento em ${tela.nome}`, async ({ page }) => {
      await abrirTela(page, tela);
      expect(await movimentoRestante(page)).toEqual([]);
    });
  }

  test('sem movimento ao abrir o menu da conta e o diálogo de opinião', async ({ page }) => {
    await instalarMock(page, 'coordenacao-40-bolsistas');
    await page.goto('/revisoes');
    await page.waitForLoadState('networkidle');

    await page.getByRole('button', { name: 'Menu da conta' }).first().click();
    expect(await movimentoRestante(page)).toEqual([]);
    await page.keyboard.press('Escape');

    const opiniao = page.getByRole('button', { name: 'Dar opinião' });
    if (await opiniao.isVisible()) {
      await opiniao.click();
    } else {
      // No celular, "Dar opinião" fica na folha "Mais".
      await page.getByRole('button', { name: 'Mais' }).click();
      expect(await movimentoRestante(page)).toEqual([]);
      await page.getByRole('dialog').getByRole('button', { name: 'Dar opinião' }).click();
    }
    await expect(page.getByRole('dialog', { name: 'Dar opinião' })).toBeVisible();
    expect(await movimentoRestante(page)).toEqual([]);
  });
});
