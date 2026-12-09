// Teste de capacidade: quantos usuários ao mesmo tempo o app aguenta antes de ficar lento?
// SÓ no ambiente descartável do CI (Supabase local): a Vercel só permite teste de carga no
// plano Enterprise e o Supabase pede staging, sem nada parecido com DoS.
//
// Usa o roteiro gravado pelos robôs no ensaio (robos-relatorio/roteiro-api.jsonl: as consultas
// de leitura que cada tela faz) e as contas dos bolsistas robôs (cofre local do ensaio). Cada
// "usuário" entra com o token de um bolsista e repete as telas dele, com pausa de 1 a 3 s entre
// uma tela e outra, como gente. A carga sobe em degraus; o degrau em que a resposta p95 passa de
// 2 s ou os erros passam de 1% é o limite neste hardware. O relatório diz também qual consulta
// piora primeiro: é por ela que começa a otimização.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const API = process.env.VITE_SUPABASE_URL;
const ANON = process.env.VITE_SUPABASE_ANON_KEY;
const DEGRAUS = (process.env.CAPACIDADE_DEGRAUS ?? '5,10,25,50,100,200').split(',').map(Number);
const SEGUNDOS = Number(process.env.CAPACIDADE_SEGUNDOS ?? 45);
const P95_LIMITE = 2000;
const ERRO_LIMITE = 0.01;
const SAIDA = resolve(process.cwd(), 'robos-relatorio');

if (!API || !/^http:\/\/(127\.0\.0\.1|localhost)/.test(API)) {
  console.error('O teste de capacidade só roda contra o Supabase local (127.0.0.1).');
  process.exit(2);
}
const cofre = JSON.parse(readFileSync(resolve(process.cwd(), '.robos', 'cofre.json'), 'utf8'));
const roteiroArq = resolve(SAIDA, 'roteiro-api.jsonl');
if (!existsSync(roteiroArq)) {
  console.error('Sem roteiro-api.jsonl: rode o ensaio (montagem + rotina) antes.');
  process.exit(2);
}

// Telas por robô: as consultas de cada tarefa, na ordem em que a tela as fez.
const telasPorRobo = new Map();
for (const l of readFileSync(roteiroArq, 'utf8').split('\n').filter(Boolean)) {
  const { robo, jeito, tarefa, url } = JSON.parse(l);
  if (jeito === 'coordenação') continue; // a coordenação exige a segunda etapa (aal2)
  const telas = telasPorRobo.get(robo) ?? new Map();
  const consultas = telas.get(tarefa) ?? [];
  if (!consultas.includes(url)) consultas.push(url);
  telas.set(tarefa, consultas);
  telasPorRobo.set(robo, telas);
}

// Os nomes no roteiro são os do elenco; o cofre é por slug. Entra com cada bolsista do cofre.
const tokens = [];
for (const [slug, cred] of Object.entries(cofre.atores)) {
  if (slug.startsWith('coord')) continue;
  const r = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cred.email, password: cred.senha }),
  });
  if (r.ok) tokens.push({ slug, token: (await r.json()).access_token });
}
// Cada "usuário" usa o token de um bolsista e SÓ as telas que esse mesmo bolsista gravou: com
// o token de outro, o banco (RLS) esconde os dados e a consulta vira recusa, não carga.
const pares = tokens
  .filter(({ slug }) => telasPorRobo.has(slug))
  .map(({ slug, token }) => ({ token, telas: [...telasPorRobo.get(slug).values()] }));
if (!pares.length) {
  console.error('Sem contas com telas gravadas.');
  process.exit(2);
}
console.log(`${pares.length} bolsistas com telas gravadas.`);

const normalizar = (url) => {
  const u = new URL(url);
  return `GET ${u.pathname.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')}`;
};
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const percentil = (xs, p) => {
  if (!xs.length) return 0;
  const o = [...xs].sort((a, b) => a - b);
  return o[Math.min(o.length - 1, Math.floor((p / 100) * o.length))];
};

async function usuario(i, ate, medidas) {
  const { token, telas } = pares[i % pares.length];
  while (Date.now() < ate) {
    const tela = telas[Math.floor(Math.random() * telas.length)];
    await Promise.all(
      tela.map(async (url) => {
        const t0 = performance.now();
        let status = 0;
        try {
          const r = await fetch(url, {
            headers: { apikey: ANON, Authorization: `Bearer ${token}` },
          });
          status = r.status;
          await r.arrayBuffer();
        } catch {
          status = 0;
        }
        medidas.push({
          endpoint: normalizar(url),
          ms: performance.now() - t0,
          ok: status >= 200 && status < 400,
          // Erro do app: falha de rede, 5xx ou limite (429). Um 4xx é recusa (o roteiro).
          erroDoApp: status === 0 || status === 429 || status >= 500,
        });
      }),
    );
    await esperar(1000 + Math.random() * 2000);
  }
}

const degraus = [];
let limite = null;
for (const n of DEGRAUS) {
  const medidas = [];
  const ate = Date.now() + SEGUNDOS * 1000;
  console.log(`\nDegrau: ${n} usuários por ${SEGUNDOS} s…`);
  // Rampa de 5 s: os usuários chegam aos poucos.
  await Promise.all(
    Array.from({ length: n }, async (_, i) => {
      await esperar((i / n) * 5000);
      await usuario(i, ate, medidas);
    }),
  );
  const ms = medidas.map((m) => m.ms);
  const erros = medidas.filter((m) => m.erroDoApp).length / Math.max(1, medidas.length);
  const recusas = medidas.filter((m) => !m.ok && !m.erroDoApp).length;
  const porEndpoint = new Map();
  for (const m of medidas)
    porEndpoint.set(m.endpoint, [...(porEndpoint.get(m.endpoint) ?? []), m.ms]);
  const pior = [...porEndpoint.entries()]
    .map(([endpoint, xs]) => ({ endpoint, p95: Math.round(percentil(xs, 95)) }))
    .sort((a, b) => b.p95 - a.p95)[0];
  const d = {
    usuarios: n,
    requisicoes: medidas.length,
    porSegundo: Number((medidas.length / SEGUNDOS).toFixed(1)),
    p50: Math.round(percentil(ms, 50)),
    p95: Math.round(percentil(ms, 95)),
    p99: Math.round(percentil(ms, 99)),
    erros: Number((erros * 100).toFixed(2)),
    recusas,
    piorConsulta: pior,
  };
  degraus.push(d);
  console.log(
    `  ${d.porSegundo} req/s · p50 ${d.p50} ms · p95 ${d.p95} ms · erros ${d.erros}% · pior: ${pior?.endpoint} (${pior?.p95} ms)`,
  );
  if (d.p95 > P95_LIMITE || erros > ERRO_LIMITE) {
    limite = n;
    break;
  }
}

const ultimoBom = [...degraus]
  .reverse()
  .find((d) => d.p95 <= P95_LIMITE && d.erros / 100 <= ERRO_LIMITE);
const resultado = {
  quando: new Date().toISOString(),
  ambiente: 'CI local (GitHub Actions, Supabase local)',
  criterio: { p95Ms: P95_LIMITE, errosPct: ERRO_LIMITE * 100 },
  aguentou: ultimoBom?.usuarios ?? 0,
  passouDoLimiteEm: limite,
  degraus,
};
mkdirSync(SAIDA, { recursive: true });
writeFileSync(resolve(SAIDA, 'capacidade.json'), JSON.stringify(resultado, null, 2));

const md = [
  '### Capacidade (CI local)',
  '',
  limite
    ? `Aguentou **${resultado.aguentou}** usuários simultâneos; com **${limite}**, passou do limite (p95 > 2 s ou erros > 1%).`
    : `Aguentou os **${resultado.aguentou}** usuários do último degrau sem passar do limite.`,
  '',
  '| Usuários | req/s | p50 | p95 | p99 | Erros | Consulta que mais piora (p95) |',
  '|---|---|---|---|---|---|---|',
  ...degraus.map(
    (d) =>
      `| ${d.usuarios} | ${d.porSegundo} | ${d.p50} ms | ${d.p95} ms | ${d.p99} ms | ${d.erros}% | ${d.piorConsulta?.endpoint ?? ''} (${d.piorConsulta?.p95 ?? 0} ms) |`,
  ),
  '',
  '_Hardware do runner do GitHub (4 núcleos) rodando banco, API e carga juntos: o número absoluto é deste ambiente; a consulta que piora primeiro é o que vale levar para o app._',
  '',
].join('\n');
console.log(`\n${md}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
