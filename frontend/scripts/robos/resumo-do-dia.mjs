// O diário da rodada no resumo do GitHub Actions: números do dia e a linha do tempo.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const arquivo = resolve(process.cwd(), 'robos-relatorio', 'diario.jsonl');
const entradas = existsSync(arquivo)
  ? readFileSync(arquivo, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l))
  : [];

const hora = (iso) =>
  new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Belem', timeStyle: 'short' });
const conta = (re) =>
  entradas.filter((e) => e.ok && re.test(`${e.acao} ${e.detalhe ?? ''}`)).length;
const falhas = entradas.filter((e) => !e.ok);

const linhas = [
  '### Diário dos robôs',
  '',
  `Relatórios enviados: **${conta(/enviou o relatório|corrigiu e reenviou/)}** · validados: **${entradas
    .filter((e) => e.ok && e.acao === 'fila de revisão')
    .reduce(
      (s, e) => s + Number(/(\d+) validado/.exec(e.detalhe ?? '')?.[1] ?? 0),
      0,
    )}** · tarefas mexidas: **${conta(/criou "|concluiu/)}** · tropeços: **${falhas.length}**`,
  '',
  '| Hora | Laboratório | Robô | Ação | Detalhe |',
  '|---|---|---|---|---|',
  ...entradas.map(
    (e) =>
      `| ${hora(e.quando)} | ${e.lab} | ${e.robo} | ${e.ok ? '' : '✗ '}${e.acao} | ${(e.detalhe ?? '').replace(/\|/g, '/')} |`,
  ),
  '',
];
const md = linhas.join('\n');
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
