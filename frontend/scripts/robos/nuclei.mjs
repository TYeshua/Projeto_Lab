// Resume a saída do Nuclei (robos-relatorio/nuclei.jsonl) no resumo do GitHub Actions e sai
// com erro se houver achado alto ou crítico.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const arquivo = resolve(process.cwd(), 'robos-relatorio', 'nuclei.jsonl');
const achados = existsSync(arquivo)
  ? readFileSync(arquivo, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l))
  : [];

const sev = (a) => a.info?.severity ?? 'unknown';
const linhas = [
  '### Nuclei',
  '',
  achados.length ? '| Gravidade | Modelo | Onde |' : 'Nenhum achado.',
  ...(achados.length ? ['|---|---|---|'] : []),
  ...achados.map(
    (a) => `| ${sev(a)} | ${a.info?.name ?? a['template-id']} | ${a['matched-at'] ?? a.host} |`,
  ),
  '',
];
const resumo = linhas.join('\n');
console.log(resumo);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumo}\n`);

const graves = achados.filter((a) => ['high', 'critical'].includes(sev(a)));
if (graves.length) {
  console.error(`${graves.length} achado(s) alto(s) ou crítico(s).`);
  process.exit(1);
}
