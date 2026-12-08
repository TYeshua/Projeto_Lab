// Monta a página do diário dos robôs (frontend/.robos/diario.html) a partir das linhas do
// diário: as da sua máquina (.robos/diario.jsonl) e as baixadas do GitHub Actions
// (.robos/github/*.jsonl, com `npm run robos:diario -- --baixar`).
//
//   npm run robos:diario              monta e abre a página
//   npm run robos:diario -- --baixar  antes, baixa o diário das últimas rodadas do GitHub
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PASTA = resolve(process.cwd(), '.robos');
const GITHUB = resolve(PASTA, 'github');

if (process.argv.includes('--baixar')) {
  mkdirSync(GITHUB, { recursive: true });
  const runs = JSON.parse(
    execFileSync('gh', [
      'run',
      'list',
      '--workflow',
      'simulacao.yml',
      '--limit',
      '14',
      '--json',
      'databaseId',
    ]).toString(),
  );
  for (const { databaseId } of runs) {
    const destino = resolve(GITHUB, String(databaseId));
    if (existsSync(destino)) continue;
    try {
      execFileSync('gh', [
        'run',
        'download',
        String(databaseId),
        '-n',
        'diario-dos-robos',
        '-D',
        destino,
      ]);
    } catch {
      // rodada sem diário (pulada ou em andamento)
    }
  }
}

function lerLinhas(arquivo) {
  return readFileSync(arquivo, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}
const entradas = [];
if (existsSync(resolve(PASTA, 'diario.jsonl')))
  entradas.push(...lerLinhas(resolve(PASTA, 'diario.jsonl')));
if (existsSync(GITHUB)) {
  for (const run of readdirSync(GITHUB)) {
    const a = resolve(GITHUB, run, 'diario.jsonl');
    if (existsSync(a))
      entradas.push(...lerLinhas(a).map((e) => ({ ...e, rodada: `${e.rodada} (GitHub)` })));
  }
}
entradas.sort((a, b) => b.quando.localeCompare(a.quando));

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
const hora = (iso) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Belem',
    dateStyle: 'short',
    timeStyle: 'short',
  });
const robos = [...new Set(entradas.map((e) => e.robo))].sort();
const labs = [...new Set(entradas.map((e) => e.lab))].sort();
const falhas = entradas.filter((e) => !e.ok).length;

const linhas = entradas
  .map(
    (e) => `<tr data-robo="${esc(e.robo)}" data-lab="${esc(e.lab)}" class="${e.ok ? '' : 'falha'}">
  <td class="quando">${hora(e.quando)}</td><td>${esc(e.lab)}</td><td>${esc(e.robo)}</td>
  <td>${e.ok ? '' : '✗ '}${esc(e.acao)}</td><td class="detalhe">${esc(e.detalhe)}</td><td class="rodada">${esc(e.rodada)}</td></tr>`,
  )
  .join('\n');

const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Diário dos robôs</title>
<style>
:root{--fundo:#f4f8f9;--superficie:#fff;--tinta:#16313a;--suave:#53656d;--linha:#d5e0e3;--petroleo:#1f4f5e;--atrasado:#a3261c;--atrasado-tint:#fbe9e7}
@media (prefers-color-scheme:dark){:root{--fundo:#0f1c21;--superficie:#152730;--tinta:#e8f1f3;--suave:#a6babf;--linha:#29404a;--petroleo:#8cc4d2;--atrasado:#ffa191;--atrasado-tint:#481b17}}
body{margin:0;background:var(--fundo);color:var(--tinta);font:15px/1.45 system-ui,sans-serif}
header{background:var(--petroleo);color:#fff;padding:20px 16px}
@media (prefers-color-scheme:dark){header{color:#0f1c21}}
h1{margin:0;font-size:24px}main{padding:16px;max-width:1200px;margin:auto}
.numeros{display:flex;gap:24px;flex-wrap:wrap;margin:4px 0 16px;color:var(--suave)}
.numeros b{color:var(--tinta);font-size:20px;display:block}
select{font:inherit;padding:6px;border-radius:6px;border:1px solid var(--linha);background:var(--superficie);color:var(--tinta);margin-right:8px}
table{width:100%;border-collapse:collapse;background:var(--superficie);border:1px solid var(--linha);border-radius:10px;overflow:hidden}
td{padding:8px 10px;border-top:1px solid var(--linha);vertical-align:top}
.quando,.rodada{white-space:nowrap;color:var(--suave);font-variant-numeric:tabular-nums}
.detalhe{color:var(--suave)}tr.falha td{background:var(--atrasado-tint)}tr.falha td:nth-child(4){color:var(--atrasado);font-weight:600}
@media (max-width:700px){.rodada,td:nth-child(2){display:none}}
</style></head><body>
<header><h1>Diário dos robôs</h1><div>${entradas.length} ações registradas</div></header>
<main>
<div class="numeros"><span><b>${robos.length}</b>robôs</span><span><b>${labs.length}</b>laboratórios</span><span><b>${falhas}</b>tropeços</span></div>
<p><select id="lab"><option value="">Todos os laboratórios</option>${labs.map((l) => `<option>${esc(l)}</option>`).join('')}</select>
<select id="robo"><option value="">Todos os robôs</option>${robos.map((r) => `<option>${esc(r)}</option>`).join('')}</select>
<label><input type="checkbox" id="so-falhas"> só os tropeços</label></p>
<table><tbody>${linhas}</tbody></table></main>
<script>
const f=()=>{const l=document.getElementById('lab').value,r=document.getElementById('robo').value,s=document.getElementById('so-falhas').checked;
for(const tr of document.querySelectorAll('tbody tr')){tr.hidden=(l&&tr.dataset.lab!==l)||(r&&tr.dataset.robo!==r)||(s&&!tr.classList.contains('falha'))}};
for(const id of ['lab','robo','so-falhas'])document.getElementById(id).addEventListener('change',f);
</script></body></html>`;

mkdirSync(PASTA, { recursive: true });
const destino = resolve(PASTA, 'diario.html');
writeFileSync(destino, html);
console.log(`Diário: ${destino}`);
if (!process.env.CI && !process.argv.includes('--nao-abrir')) {
  const abrir =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', destino]] : ['xdg-open', [destino]];
  spawn(abrir[0], abrir[1], { detached: true, stdio: 'ignore' }).unref();
}
