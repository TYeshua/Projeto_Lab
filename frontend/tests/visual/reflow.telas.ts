// T-UI-09 · Reflow e foco: nenhuma rota rola na horizontal em 320 px, e o elemento focado com
// Tab nunca fica escondido pelas barras fixas (superior e inferior no celular, barra de ação).
import { expect, test, type Page } from '@playwright/test';
import { abrirTela, TELAS } from './telas';

/** Quantos Tabs percorrer por tela: cobre cabeçalho, conteúdo inicial e barras. */
const TABS_POR_TELA = 30;

async function focoEscondido(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    // Dentro de diálogo aberto, o próprio diálogo está por cima de tudo.
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    const x = Math.min(Math.max(r.left + r.width / 2, 0), window.innerWidth - 1);
    // Elementos altos (painel de aba) são conferidos pelo topo, que é onde o foco aparece.
    const y = Math.min(Math.max(r.top + Math.min(r.height / 2, 22), 0), window.innerHeight - 1);
    // Fora da janela: o navegador rola até o foco; se não rolou, está escondido.
    if (r.bottom < 0 || r.top > window.innerHeight) {
      return `fora da janela: ${el.tagName} "${(el.textContent ?? '').trim().slice(0, 40)}"`;
    }
    const topo = document.elementFromPoint(x, y);
    if (!topo || el === topo || el.contains(topo) || topo.contains(el)) return null;
    const nome = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40);
    const cobre = `${topo.tagName}.${String(topo.className).slice(0, 60)}`;
    return `${el.tagName} "${nome}" coberto por ${cobre}`;
  });
}

test.describe('T-UI-09 · reflow em 320 px', () => {
  // eslint-disable-next-line no-empty-pattern
  test.beforeEach(({}, info) => {
    test.skip(!info.project.name.startsWith('celular'), 'Só na largura do celular');
  });

  for (const tela of TELAS) {
    test(`sem rolagem horizontal em ${tela.nome}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await abrirTela(page, tela);
      const { pagina, janela } = await page.evaluate(() => ({
        pagina: document.documentElement.scrollWidth,
        janela: document.documentElement.clientWidth,
      }));
      expect(pagina, `rolagem horizontal em ${tela.nome}`).toBeLessThanOrEqual(janela);
    });
  }
});

test.describe('T-UI-09 · foco visível com as barras fixas', () => {
  for (const tela of TELAS.filter((t) => t.chave)) {
    test(`foco nunca coberto em ${tela.nome}`, async ({ page }) => {
      await abrirTela(page, tela);
      const problemas: string[] = [];
      for (let i = 0; i < TABS_POR_TELA; i++) {
        await page.keyboard.press('Tab');
        const p = await focoEscondido(page);
        if (p) problemas.push(p);
      }
      expect([...new Set(problemas)]).toEqual([]);
    });
  }
});
