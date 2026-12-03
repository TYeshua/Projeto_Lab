// T-UI-08 · axe em todas as rotas da matriz simulada, nos temas claro e escuro e nas duas
// larguras: nenhuma violação "serious" ou "critical" (WCAG 2.0, 2.1 e 2.2 A/AA).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { abrirTela, TELAS } from './telas';

// Telas refeitas na etapa 7 (supervisão e coordenação); até lá ficam pendentes.
const PENDENTES_ETAPA_7 = new Set(['revisar-plano', 'projeto', 'metricas', 'admin', 'diagnostico']);

for (const tela of TELAS) {
  test(`axe ${tela.nome} (${tela.cenario})`, async ({ page }) => {
    test.fixme(PENDENTES_ETAPA_7.has(tela.nome), 'Tela refeita na etapa 7');
    await abrirTela(page, tela);
    const resultado = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const graves = resultado.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map(
        (v) =>
          `${v.id}: ${v.help} → ${v.nodes
            .slice(0, 3)
            .map((n) => n.target.join(' '))
            .join(' | ')}`,
      );
    expect(graves, `Violações graves em ${tela.nome}`).toEqual([]);
  });
}
