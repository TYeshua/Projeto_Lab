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

// ------------------------------------------------------------------ avaliação do app
const medidasArq = resolve(process.cwd(), 'robos-relatorio', 'medidas.jsonl');
if (existsSync(medidasArq)) {
  const ms = readFileSync(medidasArq, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  const pct = (xs, p) => {
    if (!xs.length) return 0;
    const o = [...xs].sort((a, b) => a - b);
    return o[Math.min(o.length - 1, Math.floor((p / 100) * o.length))];
  };
  const sessoes = ms.filter((m) => m.tipo === 'sessao');
  const tarefas = ms.filter((m) => m.tipo === 'tarefa');
  const api = ms.filter((m) => m.tipo === 'api');
  const media = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

  const porTarefa = new Map();
  for (const t of tarefas) {
    const nome = t.tarefa.replace(/ de .+ \(robô\)$/, '');
    const g = porTarefa.get(nome) ?? { n: 0, ok: 0, app: [] };
    g.n++;
    if (t.ok) g.ok++;
    g.app.push(t.msApp);
    porTarefa.set(nome, g);
  }
  const atritos = new Map();
  for (const t of tarefas) for (const a of t.atritos) atritos.set(a, (atritos.get(a) ?? 0) + 1);
  const porEndpoint = new Map();
  for (const c of api) porEndpoint.set(c.endpoint, [...(porEndpoint.get(c.endpoint) ?? []), c.ms]);

  const av = [
    '### Avaliação do app pelos robôs',
    '',
    `Nota média: **${media(sessoes.map((s) => s.nota)).toFixed(1)}/5** em ${sessoes.length} sessões · computador ${media(sessoes.filter((s) => s.dispositivo === 'computador').map((s) => s.nota)).toFixed(1)} · celular ${media(sessoes.filter((s) => s.dispositivo === 'celular').map((s) => s.nota)).toFixed(1)}`,
    '',
    '| Tarefa | Feitas | Conclusão | Espera pelo app (p50 / p95) |',
    '|---|---|---|---|',
    ...[...porTarefa.entries()]
      .sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n)
      .map(
        ([nome, g]) =>
          `| ${nome} | ${g.n} | ${Math.round((g.ok / g.n) * 100)}% | ${(pct(g.app, 50) / 1000).toFixed(1)} s / ${(pct(g.app, 95) / 1000).toFixed(1)} s |`,
      ),
    '',
    atritos.size ? '**Atritos (onde os robôs se perderam):**' : '',
    ...[...atritos.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([a, n]) => `- ${a} (${n}×)`),
    '',
    '| Consulta mais lenta | Chamadas | p50 | p95 |',
    '|---|---|---|---|',
    ...[...porEndpoint.entries()]
      .map(([e, xs]) => ({ e, n: xs.length, p50: pct(xs, 50), p95: pct(xs, 95) }))
      .sort((a, b) => b.p95 - a.p95)
      .slice(0, 8)
      .map((x) => `| ${x.e} | ${x.n} | ${Math.round(x.p50)} ms | ${Math.round(x.p95)} ms |`),
    '',
    '**O que os robôs disseram:**',
    ...sessoes
      .filter((s) => s.nota < 5)
      .slice(0, 10)
      .map((s) => `- ${s.robo} (${s.dispositivo}, ${s.nota}/5): ${s.comentario}`),
    '',
  ].join('\n');
  console.log(av);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${av}\n`);
}
