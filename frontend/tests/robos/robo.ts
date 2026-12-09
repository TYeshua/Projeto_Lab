// O "test" dos robôs: cada teste ganha um Humano (com a semente anotada no relatório) e um
// vigia, que anota tudo o que uma pessoa veria dar errado (erro no console, página que
// quebra, resposta 5xx do app ou da API, aviso "Não foi possível…" na tela) e reprova o
// teste no fim se houver algo.
import { test as base, expect, type Page } from '@playwright/test';
import { criarAcaso, Humano, sementeDaExecucao } from './humano';

/** Mensagens de console que não são defeito do app. */
const CONSOLE_ACEITO = [
  // Respostas 4xx esperadas (ex.: o robô curioso abre uma rota sem permissão) já aparecem
  // como tela de aviso; o 5xx é pego pelo ouvinte de respostas.
  /Failed to load resource: the server responded with a status of 4\d\d/,
  // O motor Python vem da CDN; sem rede para ela, o app segue sem a verificação automática.
  /pyodide|cdn\.jsdelivr\.net/i,
];

export class Vigia {
  readonly problemas: string[] = [];

  constructor(private readonly page: Page) {
    page.on('pageerror', (e) => this.problemas.push(`erro na página: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const texto = m.text();
      if (!CONSOLE_ACEITO.some((r) => r.test(texto))) this.problemas.push(`console: ${texto}`);
    });
    page.on('response', (r) => {
      if (r.status() >= 500)
        this.problemas.push(`HTTP ${r.status()} em ${r.request().method()} ${r.url()}`);
    });
  }

  /** Confere a tela agora: nenhum aviso de falha ao carregar. */
  async conferirTela(onde: string) {
    const falhas = await this.page
      .getByText(/^Não foi possível (carregar|abrir)/)
      .allInnerTexts()
      .catch(() => []);
    for (const f of falhas) this.problemas.push(`${onde}: tela mostra "${f}"`);
  }
}

export const test = base.extend<{ humano: Humano; vigia: Vigia }>({
  vigia: [
    async ({ page }, fornecer, info) => {
      const vigia = new Vigia(page);
      await fornecer(vigia);
      if (vigia.problemas.length) {
        await info.attach('problemas.json', {
          body: JSON.stringify(vigia.problemas, null, 2),
          contentType: 'application/json',
        });
      }
      expect(vigia.problemas, 'O que uma pessoa teria visto dar errado').toEqual([]);
    },
    { auto: true },
  ],
  humano: async ({ page }, fornecer, info) => {
    // Semente por teste: a da execução mais o título (testes diferentes sorteiam diferente).
    let h = sementeDaExecucao();
    for (const c of info.title) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    info.annotations.push({ type: 'semente', description: String(h) });
    await fornecer(new Humano(page, criarAcaso(h), Boolean(info.project.use.hasTouch)));
  },
});

export { expect };

/** Um passo da jornada, com nome no relatório e a tela conferida no fim. */
export async function passo(vigia: Vigia, nome: string, corpo: () => Promise<void>) {
  await test.step(nome, async () => {
    await corpo();
    await vigia.conferirTela(nome);
  });
}
