// Proporção 60/30/10 (seção 10.3 da Fase 1D) na linha de comando: lê as capturas das telas
// de trabalho no tema claro e imprime a tabela; sai com erro se alguma tela sair das faixas.
//
// Uso: node scripts/design/proporcao_cores.mjs [pasta-das-capturas] [--json saida.json]
// Padrão: tests/visual/saida (gerada por `npm run telas`), projetos desktop-claro e celular-claro.
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { foraDaFaixa, medir, TELAS_DE_TRABALHO } from './proporcao.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const iJson = args.indexOf('--json');
const saidaJson = iJson >= 0 ? args[iJson + 1] : null;
const pasta =
  args.find((a, i) => !a.startsWith('--') && i !== iJson + 1) ?? join(RAIZ, 'tests/visual/saida');

const linhas = [];
let falhas = 0;
for (const projeto of ['desktop-claro', 'celular-claro']) {
  for (const tela of TELAS_DE_TRABALHO) {
    const caminho = join(pasta, projeto, `${tela}.png`);
    if (!existsSync(caminho)) continue;
    const pct = medir(caminho);
    const fora = foraDaFaixa(pct, tela);
    if (fora.length) falhas++;
    linhas.push({ projeto, tela, ...pct, fora });
  }
}

const n = (v) => v.toFixed(1).padStart(5);
console.log('| Tela | Largura | Gelo | Petróleo | Pêssego | Status/imagens | Situação |');
console.log('|---|---|---:|---:|---:|---:|---|');
for (const l of linhas) {
  const marca = (f) => (l.fora.includes(f) ? ' ✗' : '');
  console.log(
    `| ${l.tela} | ${l.projeto.startsWith('desktop') ? '1366' : '390'} | ${n(l.gelo)}%${marca('gelo')} | ${n(l.petroleo)}%${marca('petroleo')} | ${n(l.pessego)}%${marca('pessego')} | ${n(l.status)}%${marca('status')} | ${l.fora.length ? 'fora da faixa' : 'ok'} |`,
  );
}
if (saidaJson) writeFileSync(saidaJson, JSON.stringify(linhas, null, 2));
if (linhas.length === 0) {
  console.error(`Nenhuma captura em ${pasta}. Rode \`npm run telas\` antes.`);
  process.exit(1);
}
console.log(`\n${linhas.length - falhas} de ${linhas.length} capturas dentro das faixas.`);
process.exit(falhas ? 1 : 0);
