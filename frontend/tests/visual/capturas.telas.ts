// `npm run telas`: gera as capturas de todas as rotas em tests/visual/saida/<projeto>/<tela>.png.
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from '@playwright/test';
import { abrirTela, areaSeguraDoProjeto, PROJETOS_APARELHOS, TELAS } from './telas';

const SAIDA = join(dirname(fileURLToPath(import.meta.url)), 'saida');
const SO_CHAVE = process.env.TELAS_SO_CHAVE === '1';

for (const tela of TELAS) {
  if (SO_CHAVE && !tela.chave) continue;
  test(`captura ${tela.nome} (${tela.cenario})`, async ({ page }, info) => {
    // Aparelhos da Fase 1E: só as 12 telas-chave, com a área segura simulada visível.
    test.skip(PROJETOS_APARELHOS.includes(info.project.name) && !tela.chave, 'Só telas-chave');
    await abrirTela(page, tela, { areaSegura: areaSeguraDoProjeto(info.project.name) });
    const pasta = join(SAIDA, info.project.name);
    mkdirSync(pasta, { recursive: true });
    await page.screenshot({ path: join(pasta, `${tela.nome}.png`), animations: 'disabled' });
    await page.screenshot({
      path: join(pasta, 'pagina-inteira', `${tela.nome}.png`),
      fullPage: true,
      animations: 'disabled',
    });
  });
}
