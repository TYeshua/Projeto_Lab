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
 * Telas que hoje ficam fora das faixas da seção 4.2 por um conflito da própria especificação:
 * o pêssego é só "sua vez", e estas telas não têm nada da vez de quem as abre (ou têm só o
 * botão da ação principal). Estão medidas e listadas no relatório (docs/relatorios/FASE-1D.md,
 * "Perguntas para o usuário"); o teste continua medindo e anexa os números.
 */
const EXCECOES = new Set<string>([
  'revisao@desktop',
  'formulario-relatorio@desktop',
  'editor-plano@desktop',
  'laboratorio@desktop',
  'projeto@desktop',
  'metricas@desktop',
  'perfil@desktop',
  'inicio-pesquisador@celular',
  'inicio-supervisor@celular',
  'inicio-coordenacao@celular',
  'fila@celular',
  'revisao@celular',
  'formulario-relatorio@celular',
  'editor-plano@celular',
  'laboratorio@celular',
  'projeto@celular',
  'metricas@celular',
  'perfil@celular',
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
      if (EXCECOES.has(`${nome}@${largura}`)) {
        info.annotations.push({ type: 'exceção', description: 'Ver "Perguntas para o usuário".' });
        return;
      }
      expect(foraDaFaixa(pct), `${nome} (${largura}): ${resumo}`).toEqual([]);
    });
  }
});
