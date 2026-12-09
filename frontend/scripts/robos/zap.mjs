// Comanda o OWASP ZAP depois que os robôs de QA navegaram através dele.
//
//   node scripts/robos/zap.mjs relatorio   espera a varredura passiva e gera o relatório
//   node scripts/robos/zap.mjs ativo       varredura ativa nos alvos (SÓ no CI local) + relatório
//
// ZAP_API     endereço da API do ZAP (padrão http://127.0.0.1:8090)
// ZAP_ALVOS   prefixos de URL que contam (vírgula); o resto (Google, CDN) fica fora
// ZAP_MINUTOS teto da varredura ativa (padrão 20)
//
// Sai com erro se houver alerta de risco Alto que não esteja em tests/robos/zap-aceitos.json.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const API = process.env.ZAP_API ?? 'http://127.0.0.1:8090';
const ALVOS = (process.env.ZAP_ALVOS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const MINUTOS = Number(process.env.ZAP_MINUTOS ?? 20);
const SAIDA = resolve(process.cwd(), 'robos-relatorio');
const modo = process.argv[2] ?? 'relatorio';

if (!ALVOS.length) {
  console.error('Defina ZAP_ALVOS (prefixos de URL do app e da API).');
  process.exit(2);
}
if (modo === 'ativo' && ALVOS.some((a) => !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(a))) {
  // Trava de segurança: a varredura ativa ataca de verdade. Só no ambiente descartável.
  console.error('Varredura ativa só contra 127.0.0.1/localhost (o CI local).');
  process.exit(2);
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
async function zap(caminho, params = {}) {
  const url = new URL(caminho, API);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const r = await fetch(url);
  if (!r.ok) throw new Error(`ZAP ${caminho}: ${r.status} ${await r.text()}`);
  return caminho.startsWith('/OTHER/') ? r.text() : r.json();
}
const doAlvo = (url) => ALVOS.some((a) => url.startsWith(a));

async function esperarPassiva() {
  for (let i = 0; i < 120; i++) {
    const { recordsToScan } = await zap('/JSON/pscan/view/recordsToScan/');
    if (Number(recordsToScan) === 0) return;
    await esperar(1000);
  }
}

async function varreduraAtiva() {
  await zap('/JSON/ascan/action/setOptionMaxScanDurationInMins/', { Integer: MINUTOS });
  await zap('/JSON/ascan/action/setOptionMaxRuleDurationInMins/', { Integer: 3 });
  await zap('/JSON/ascan/action/setOptionThreadPerHost/', { Integer: 4 });
  // Sair da sessão no meio da varredura só atrapalha o resto dela.
  await zap('/JSON/ascan/action/excludeFromScan/', { regex: '.*/auth/v1/logout.*' });
  const { sites } = await zap('/JSON/core/view/sites/');
  const alvos = sites.filter(doAlvo);
  console.log('Varredura ativa em:', alvos.join(', ') || '(nada visto pelos robôs)');
  for (const site of alvos) {
    const { scan } = await zap('/JSON/ascan/action/scan/', { url: site, recurse: true });
    for (;;) {
      const { status } = await zap('/JSON/ascan/view/status/', { scanId: scan });
      process.stdout.write(`\r  ${site}: ${status}%   `);
      if (Number(status) >= 100) break;
      await esperar(5000);
    }
    process.stdout.write('\n');
  }
}

async function relatorio() {
  await esperarPassiva();
  const { alerts } = await zap('/JSON/core/view/alerts/', { start: 0, count: 10000 });
  const doApp = alerts.filter((a) => doAlvo(a.url));
  const aceitosArq = resolve(process.cwd(), 'tests/robos/zap-aceitos.json');
  const aceitos = existsSync(aceitosArq) ? JSON.parse(readFileSync(aceitosArq, 'utf8')) : [];
  const aceito = (a) =>
    aceitos.some(
      (x) => String(x.pluginId) === String(a.pluginId) && (!x.url || new RegExp(x.url).test(a.url)),
    );

  // Agrupa por tipo de alerta: um "CSP fraca" em 40 URLs é um achado, não 40.
  const grupos = new Map();
  for (const a of doApp) {
    const chave = `${a.pluginId}|${a.risk}`;
    const g = grupos.get(chave) ?? {
      pluginId: a.pluginId,
      nome: a.alert ?? a.name,
      risco: a.risk,
      confianca: a.confidence,
      cwe: a.cweid,
      solucao: a.solution,
      aceito: aceito(a),
      urls: new Set(),
    };
    // Sem a query string: ela pode carregar um token (ex.: o link do feed da agenda).
    g.urls.add(a.url.split('?')[0]);
    grupos.set(chave, g);
  }
  const ordem = { High: 0, Medium: 1, Low: 2, Informational: 3 };
  const lista = [...grupos.values()].sort((x, y) => ordem[x.risco] - ordem[y.risco]);

  mkdirSync(SAIDA, { recursive: true });
  writeFileSync(
    resolve(SAIDA, 'zap.json'),
    JSON.stringify(
      lista.map((g) => ({ ...g, urls: [...g.urls] })),
      null,
      2,
    ),
  );
  // O relatório HTML traz trechos das requisições (com tokens). Na homologação (alvo https)
  // fica só o resumo por tipo de alerta, porque os artefatos de um repositório público são públicos.
  if (!ALVOS.some((a) => a.startsWith('https://'))) {
    writeFileSync(resolve(SAIDA, 'zap.html'), await zap('/OTHER/core/other/htmlreport/'));
  }

  const conta = (r) => lista.filter((g) => g.risco === r).length;
  const linhas = [
    `### OWASP ZAP (${modo === 'ativo' ? 'varredura ativa' : 'só passiva'})`,
    '',
    `Alto: **${conta('High')}** · Médio: **${conta('Medium')}** · Baixo: ${conta('Low')} · Informativo: ${conta('Informational')}`,
    '',
    '| Risco | Alerta | URLs | Situação |',
    '|---|---|---|---|',
    ...lista
      .filter((g) => g.risco === 'High' || g.risco === 'Medium')
      .map(
        (g) =>
          `| ${g.risco} | ${g.nome} (plugin ${g.pluginId}, CWE ${g.cwe}) | ${g.urls.size} | ${g.aceito ? 'aceito (ver zap-aceitos.json)' : 'a corrigir'} |`,
      ),
    '',
  ];
  const resumo = linhas.join('\n');
  console.log(resumo);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumo}\n`);

  const altos = lista.filter((g) => g.risco === 'High' && !g.aceito);
  if (altos.length) {
    console.error(`\n${altos.length} alerta(s) de risco Alto sem aceite.`);
    process.exit(1);
  }
}

if (modo === 'ativo') await varreduraAtiva();
await relatorio();
