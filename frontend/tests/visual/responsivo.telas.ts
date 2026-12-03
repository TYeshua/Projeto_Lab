// Fase 1E · Responsividade nos aparelhos (iPhone 16 Pro e iPad 11", em pé e deitados, WebKit),
// só nas 12 telas-chave:
// T-RESP-01 nenhuma rolagem horizontal;
// T-RESP-02 área útil mínima (seção 5.1), medida no topo da página;
// T-RESP-03 nada interativo na faixa da ilha dinâmica nem na do indicador da tela inicial;
// T-RESP-04 a navegação certa para a classe, com todos os destinos da Fase 1D alcançáveis.
import { expect, test, type Page } from '@playwright/test';
import { AREAS_SEGURAS, type AreaSegura } from './mock';
import { abrirTela, areaSeguraDoProjeto, TELAS, type Tela } from './telas';

const CHAVE = TELAS.filter((t) => t.chave);

/** Área útil mínima (fração da altura) por projeto. */
const AREA_MINIMA: Record<string, number> = {
  'iphone16pro-retrato': 0.7,
  'iphone16pro-paisagem': 0.6,
  'ipad11-retrato': 0.8,
  'ipad11-paisagem': 0.8,
};

/** Navegação esperada por projeto (nome acessível do contêiner). */
const NAVEGACAO: Record<string, string> = {
  'iphone16pro-retrato': 'Navegação principal',
  'iphone16pro-paisagem': 'Trilho de navegação',
  'ipad11-retrato': 'Trilho de navegação',
  'ipad11-paisagem': 'Barra lateral',
};

/** Altura ocupada por barras fixas ou grudadas em cima e embaixo (não as laterais). */
async function alturaDasBarras(page: Page): Promise<number> {
  return page.evaluate(() => {
    const altura = window.innerHeight;
    const largura = window.innerWidth;
    let topo = 0;
    let base = 0;
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (el.closest('[data-area-segura-faixa], [aria-live], dialog')) continue;
      const estilo = getComputedStyle(el);
      const pos = estilo.position;
      if (pos !== 'fixed' && pos !== 'sticky') continue;
      // Sticky preso ao topo (ex.: cabeçalho de tabela) não é barra de baixo, e vice-versa.
      const presoEmCima = estilo.top !== 'auto';
      const presoEmBaixo = estilo.bottom !== 'auto';
      const r = el.getBoundingClientRect();
      if (r.width < largura * 0.5 || r.height === 0 || r.bottom <= 0 || r.top >= altura) continue;
      // Barras de cima encostam no topo; as de baixo podem estar empilhadas (barra de ação
      // sobre a barra inferior), então conta do topo da mais alta até o pé da tela.
      if (presoEmCima && r.top <= 1) topo = Math.max(topo, Math.min(r.bottom, altura));
      else if (presoEmBaixo && r.top > altura / 2) base = Math.max(base, altura - r.top);
    }
    return topo + base;
  });
}

/** Elementos interativos visíveis cujo pedaço visível cai numa das faixas proibidas. */
async function cruzamentos(page: Page, area: AreaSegura): Promise<string[]> {
  const m = AREAS_SEGURAS[area];
  return page.evaluate((m) => {
    const L = window.innerWidth;
    const A = window.innerHeight;
    const faixas: { nome: string; x0: number; y0: number; x1: number; y1: number }[] = [];
    if (m.ilha === 'topo') faixas.push({ nome: 'ilha', x0: 0, y0: 0, x1: L, y1: m.topo });
    if (m.ilha === 'esquerda') faixas.push({ nome: 'ilha', x0: 0, y0: 0, x1: m.esquerda, y1: A });
    if (m.ilha === 'direita') faixas.push({ nome: 'ilha', x0: L - m.direita, y0: 0, x1: L, y1: A });
    faixas.push({ nome: 'indicador', x0: 0, y0: A - m.base, x1: L, y1: A });
    const achados: string[] = [];
    const seletor =
      'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"]';
    for (const el of document.querySelectorAll<HTMLElement>(seletor)) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      for (const f of faixas) {
        const x0 = Math.max(r.left, f.x0);
        const y0 = Math.max(r.top, f.y0);
        const x1 = Math.min(r.right, f.x1);
        const y1 = Math.min(r.bottom, f.y1);
        if (x1 - x0 < 1 || y1 - y0 < 1) continue;
        // Só conta se o elemento está de fato visível ali (não coberto por uma barra).
        const topo = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);
        if (topo && (topo === el || el.contains(topo))) {
          const nome = (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim();
          achados.push(`${f.nome}: ${el.tagName} "${nome.slice(0, 40)}"`);
        }
      }
    }
    return [...new Set(achados)];
  }, m);
}

/** Destinos (href) que a pessoa alcança pela navegação e pela folha "Mais". */
async function destinosAlcancaveis(page: Page, conteiner: string): Promise<Set<string>> {
  const hrefs = new Set<string>();
  const nav = page.getByRole(conteiner === 'Barra lateral' ? 'complementary' : 'navigation', {
    name: conteiner,
  });
  const alvo =
    conteiner === 'Trilho de navegação'
      ? page.getByRole('complementary', { name: conteiner })
      : nav;
  for (const h of await alvo
    .locator('a[href]')
    .evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? '')))
    hrefs.add(h);
  const mais = alvo.getByRole('button', { name: 'Mais', exact: true });
  if ((await mais.count()) > 0) {
    await mais.click();
    const folha = page.getByRole('dialog', { name: 'Mais' });
    await expect(folha).toBeVisible();
    for (const h of await folha
      .locator('a[href]')
      .evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? '')))
      hrefs.add(h);
    await page.keyboard.press('Escape');
  }
  return hrefs;
}

async function abrir(page: Page, tela: Tela, projeto: string, area?: AreaSegura) {
  await abrirTela(page, tela, { areaSegura: area ?? areaSeguraDoProjeto(projeto) });
}

test.describe('Fase 1E · responsividade', () => {
  for (const tela of CHAVE) {
    test(`T-RESP-01 sem rolagem horizontal em ${tela.nome}`, async ({ page }, info) => {
      await abrir(page, tela, info.project.name);
      const { pagina, janela } = await page.evaluate(() => ({
        pagina: document.documentElement.scrollWidth,
        janela: document.documentElement.clientWidth,
      }));
      expect(pagina, `rolagem horizontal em ${tela.nome}`).toBeLessThanOrEqual(janela);
    });

    test(`T-RESP-02 área útil em ${tela.nome}`, async ({ page }, info) => {
      await abrir(page, tela, info.project.name);
      const barras = await alturaDasBarras(page);
      const altura = page.viewportSize()?.height ?? 1;
      const util = 1 - barras / altura;
      info.annotations.push({
        type: 'área útil',
        description: `${(util * 100).toFixed(1)}% (barras ${barras.toFixed(0)} px de ${altura})`,
      });
      expect(util, `área útil em ${tela.nome}`).toBeGreaterThanOrEqual(
        AREA_MINIMA[info.project.name] ?? 0.8,
      );
    });

    test(`T-RESP-03 áreas seguras em ${tela.nome}`, async ({ page }, info) => {
      const projeto = info.project.name;
      test.skip(!projeto.startsWith('iphone'), 'Áreas seguras simuladas só no iPhone');
      const lados: AreaSegura[] =
        projeto === 'iphone16pro-retrato'
          ? ['iphone-retrato']
          : ['iphone-paisagem-esquerda', 'iphone-paisagem-direita'];
      for (const area of lados) {
        await abrir(page, tela, projeto, area);
        expect(await cruzamentos(page, area), `${tela.nome} (${area})`).toEqual([]);
      }
    });

    test(`T-RESP-04 navegação em ${tela.nome}`, async ({ page, browser }, info) => {
      test.skip(Boolean(tela.anonimo), 'Tela pública, sem navegação do app');
      const projeto = info.project.name;
      const conteiner = NAVEGACAO[projeto] ?? 'Barra lateral';
      await abrir(page, tela, projeto);
      const papel = conteiner === 'Navegação principal' ? 'navigation' : 'complementary';
      await expect(page.getByRole(papel, { name: conteiner })).toBeVisible();

      // Referência: os destinos da barra lateral da Fase 1D, no desktop, para o mesmo cenário.
      const desktop = await browser.newPage({ viewport: { width: 1366, height: 900 } });
      await abrirTela(desktop, tela);
      const esperados = new Set(
        await desktop
          .getByRole('complementary', { name: 'Barra lateral' })
          .locator('nav a[href]')
          .evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? '')),
      );
      await desktop.close();

      const alcancaveis = await destinosAlcancaveis(page, conteiner);
      const faltando = [...esperados].filter((h) => !alcancaveis.has(h));
      expect(faltando, `destinos fora de alcance em ${tela.nome}`).toEqual([]);
    });
  }
});
