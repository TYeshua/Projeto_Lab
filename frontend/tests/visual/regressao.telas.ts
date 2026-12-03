// T-UI-12 · Regressão visual (12 telas-chave × 2 larguras × 2 temas, maxDiffPixelRatio 0,01)
// e proporção 60/30/10 das telas de trabalho no tema claro (seção 10.3).
//
// A linha de base fica em tests/visual/linha-de-base e é gerada no CI (Linux), para não
// depender das fontes do sistema: o CI roda com --update-snapshots=missing e publica as
// imagens novas como artefato "linha-de-base".
import { expect, test } from '@playwright/test';
import { foraDaFaixa, medir, TELAS_DE_TRABALHO } from '../../scripts/design/proporcao.mjs';
import { abrirTela, TELAS } from './telas';

/**
 * Faixas da decisão 2.1 da Fase 1E: completas nas telas "da vez" (início do pesquisador e do
 * supervisor, fila e revisão); nas demais, pêssego só como teto. Estas capturas ainda ficam
 * fora, cada uma por um motivo do próprio desenho (relatório da Fase 1E, seção "Proporção"):
 */
const EXCECOES = new Map<string, string>([
  ['revisao@desktop', 'gelo 54,2%: o painel de decisão "da vez" ocupa a coluna da direita'],
  ['inicio-pesquisador@celular', 'pêssego 21%: o painel "Relatório da vez" ocupa a tela de 390 px'],
  ['inicio-supervisor@celular', 'pêssego 14%: a linha do próximo da fila tem 3 linhas no celular'],
  [
    'inicio-coordenacao@celular',
    'pêssego 12,5%: a linha do próximo da fila tem 3 linhas no celular',
  ],
  ['fila@celular', 'pêssego 12,4%: a linha do próximo da fila tem 3 linhas no celular'],
  ['revisao@celular', 'pêssego 1,4%: no celular a decisão fica na folha "Decidir"'],
  ['perfil@celular', 'gelo 73%: tela de formulário, sem faixa de dados'],
  ['metricas@celular', 'status 13,5%: o aviso amarelo de "cálculo sem o motor" no banco de telas'],
]);

test.describe('T-UI-12 · regressão visual', () => {
  for (const tela of TELAS.filter((t) => t.chave)) {
    test(`imagem de ${tela.nome}`, async ({ page }) => {
      await abrirTela(page, tela);
      await expect(page).toHaveScreenshot(`${tela.nome}.png`);
    });
  }
});

test.describe('T-UI-12 · proporção de cores', () => {
  // eslint-disable-next-line no-empty-pattern
  test.beforeEach(({}, info) => {
    test.skip(!info.project.name.endsWith('claro'), 'A medição é no tema claro');
  });

  for (const nome of TELAS_DE_TRABALHO) {
    const tela = TELAS.find((t) => t.nome === nome);
    if (!tela) continue;
    test(`proporção em ${nome}`, async ({ page }, info) => {
      await abrirTela(page, tela);
      const pct = medir(await page.screenshot({ animations: 'disabled' }));
      const largura = info.project.name.startsWith('desktop') ? 'desktop' : 'celular';
      const resumo = Object.entries(pct)
        .map(([f, v]) => `${f} ${v.toFixed(1)}%`)
        .join(' · ');
      info.annotations.push({ type: 'proporção', description: resumo });
      const excecao = EXCECOES.get(`${nome}@${largura}`);
      if (excecao) {
        info.annotations.push({ type: 'exceção', description: excecao });
        return;
      }
      expect(foraDaFaixa(pct, nome), `${nome} (${largura}): ${resumo}`).toEqual([]);
    });
  }
});
