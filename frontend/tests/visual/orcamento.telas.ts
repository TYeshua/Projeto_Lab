// T-UI-13 · Orçamento da seção 9 em /entrar, no build de produção: JS e CSS iniciais (gzip),
// fontes da primeira visita (só a Plex Sans latin pré-carregada), LCP e CLS com celular
// simulado e rede 4G lenta, e nenhuma violação de CSP.
import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';

const KB = 1024;
const LIMITES = { js: 180 * KB, css: 20 * KB, fontes: 120 * KB, lcpMs: 2500, cls: 0.05 };

test.describe('T-UI-13 · orçamento de /entrar', () => {
  // eslint-disable-next-line no-empty-pattern
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'celular-claro', 'Medido uma vez, no celular simulado');
  });

  test('JS, CSS, fontes, LCP, CLS e CSP', async ({ page, context }, info) => {
    // Sem sessão e sem Supabase: /entrar não precisa de dados.
    await page.route('https://telas.supabase.co/**', (r) => r.abort());
    await page.route('https://cdn.jsdelivr.net/**', (r) => r.abort());

    // Rede 4G lenta (a mesma referência do Lighthouse): 150 ms, 1,6 Mbit/s, 750 kbit/s.
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });

    await page.addInitScript(() => {
      const w = window as unknown as { __lcp: number; __cls: number; __csp: string[] };
      w.__lcp = 0;
      w.__cls = 0;
      w.__csp = [];
      new PerformanceObserver((lista) => {
        for (const e of lista.getEntries()) w.__lcp = e.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((lista) => {
        for (const e of lista.getEntries() as (PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
        })[]) {
          if (!e.hadRecentInput) w.__cls += e.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
      document.addEventListener('securitypolicyviolation', (e) =>
        w.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
      );
    });

    const bytes = { js: 0, css: 0, fontes: 0 };
    const fontes: string[] = [];
    page.on('response', async (resp) => {
      const url = resp.url();
      if (!url.startsWith('http://127.0.0.1')) return;
      const corpo = await resp.body().catch(() => null);
      if (!corpo) return;
      // O worker do Pyodide começa a carregar na entrada a pedido (o motor fica pronto antes
      // do login); como o próprio Pyodide, que vem da CDN, ele fica fora do orçamento do app.
      if (url.endsWith('.js') && !/pyodide\.worker/.test(url)) bytes.js += gzipSync(corpo).length;
      else if (url.endsWith('.css')) bytes.css += gzipSync(corpo).length;
      else if (/\.woff2?$/.test(url)) {
        bytes.fontes += corpo.length;
        fontes.push(url.split('/').pop() ?? url);
      }
    });

    await page.goto('/entrar');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    // O LCP só fecha com interação ou troca de aba; um clique neutro encerra a medição.
    await page.mouse.click(1, 1);
    const { lcp, cls, csp } = await page.evaluate(() => {
      const w = window as unknown as { __lcp: number; __cls: number; __csp: string[] };
      return { lcp: w.__lcp, cls: w.__cls, csp: w.__csp };
    });
    const preload = await page
      .locator('link[rel="preload"][as="font"]')
      .evaluateAll((ls) => ls.map((l) => (l as HTMLLinkElement).href.split('/').pop() ?? ''));

    const resumo = [
      `JS ${(bytes.js / KB).toFixed(1)} kB gzip (≤ 180)`,
      `CSS ${(bytes.css / KB).toFixed(1)} kB gzip (≤ 20)`,
      `fontes ${(bytes.fontes / KB).toFixed(1)} kB (≤ 120): ${fontes.join(', ')}`,
      `pré-carregadas: ${preload.join(', ')}`,
      `LCP ${Math.round(lcp)} ms (≤ 2500)`,
      `CLS ${cls.toFixed(3)} (≤ 0,05)`,
    ];
    info.annotations.push({ type: 'orçamento', description: resumo.join(' · ') });
    console.log(resumo.join('\n'));

    expect(bytes.js, resumo[0]).toBeLessThanOrEqual(LIMITES.js);
    expect(bytes.css, resumo[1]).toBeLessThanOrEqual(LIMITES.css);
    expect(bytes.fontes, resumo[2]).toBeLessThanOrEqual(LIMITES.fontes);
    expect(preload, resumo[3]).toHaveLength(1);
    expect(preload[0], resumo[3]).toMatch(/plex-sans.*latin/i);
    expect(lcp, resumo[4]).toBeGreaterThan(0);
    expect(lcp, resumo[4]).toBeLessThanOrEqual(LIMITES.lcpMs);
    expect(cls, resumo[5]).toBeLessThanOrEqual(LIMITES.cls);
    expect(csp, 'violações de CSP').toEqual([]);
  });
});
