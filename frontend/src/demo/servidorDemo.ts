/**
 * Servidor simulado da demonstração: responde, dentro do navegador, às chamadas que o cliente
 * do Supabase faria a /auth, /rest e /storage, a partir das fixtures sintéticas do banco de
 * telas (tests/visual/fixtures). É a mesma lógica de tests/visual/mock.ts. Leituras vêm dos
 * dados; gravações respondem sucesso e não guardam nada.
 */
import type { PerfilDemo } from './modoDemo';

type Linha = Record<string, unknown>;
interface RpcPorArg {
  __porArg: string;
  valores: Record<string, unknown>;
  padrao: unknown;
}
interface DadosCenario {
  descricao: string;
  usuario: { id: string; email: string; nome: string };
  tabelas: Record<string, Linha[]>;
  rpc: Record<string, unknown>;
}

// Cada perfil vira um pacote separado, baixado só quando é escolhido.
const FIXTURES = import.meta.glob<DadosCenario>('../../tests/visual/fixtures/*.json', {
  import: 'default',
});

const cache = new Map<PerfilDemo, Promise<DadosCenario>>();
function carregar(perfil: PerfilDemo): Promise<DadosCenario> {
  let dados = cache.get(perfil);
  if (!dados) {
    const carregador = FIXTURES[`../../tests/visual/fixtures/${perfil}.json`];
    if (!carregador) throw new Error(`Perfil de demonstração desconhecido: ${perfil}`);
    dados = carregador();
    cache.set(perfil, dados);
  }
  return dados;
}

function base64url(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Sessão sintética do perfil, no formato que o cliente do Supabase guarda. */
export async function sessaoDemo(perfil: PerfilDemo) {
  const { usuario } = await carregar(perfil);
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
  const access_token = `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url({
    sub: usuario.id,
    role: 'authenticated',
    aud: 'authenticated',
    email: usuario.email,
    exp,
  })}.demonstracao`;
  return {
    access_token,
    token_type: 'bearer',
    expires_in: 60 * 60 * 24 * 30,
    expires_at: exp,
    refresh_token: 'demonstracao',
    user: {
      id: usuario.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: usuario.email,
      email_confirmed_at: '2026-11-04T17:22:00Z',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { full_name: usuario.nome },
      created_at: '2026-11-04T17:20:00Z',
      updated_at: '2026-11-04T17:22:00Z',
    },
  };
}

// ---------------------------------------------------------------- filtros PostgREST

function testar(linha: Linha, campo: string, expr: string): boolean {
  const ponto = expr.indexOf('.');
  const op = expr.slice(0, ponto);
  const bruto = expr.slice(ponto + 1);
  const v = linha[campo];
  const s = v === null || v === undefined ? null : String(v);
  switch (op) {
    case 'eq':
      return s === bruto;
    case 'neq':
      return s !== bruto;
    case 'gte':
      return s !== null && s >= bruto;
    case 'gt':
      return s !== null && s > bruto;
    case 'lte':
      return s !== null && s <= bruto;
    case 'lt':
      return s !== null && s < bruto;
    case 'is':
      return bruto === 'null' ? s === null : String(v) === bruto;
    case 'in': {
      const lista = bruto
        .replace(/^\(|\)$/g, '')
        .split(',')
        .map((x) => x.replace(/^"|"$/g, ''));
      return s !== null && lista.includes(s);
    }
    default:
      return true;
  }
}

function aplicarFiltros(linhas: Linha[], params: URLSearchParams): Linha[] {
  let resultado = linhas;
  for (const [chave, valor] of params.entries()) {
    if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(chave)) continue;
    if (chave === 'or') {
      const partes = valor.replace(/^\(|\)$/g, '').split(',');
      resultado = resultado.filter((l) =>
        partes.some((p) => {
          const [campo, ...resto] = p.split('.');
          return testar(l, campo ?? '', resto.join('.'));
        }),
      );
      continue;
    }
    resultado = resultado.filter((l) => testar(l, chave, valor));
  }
  const ordem = params.get('order');
  if (ordem) {
    const [campo = '', direcao] = (ordem.split(',')[0] ?? '').split('.');
    resultado = [...resultado].sort((a, b) => {
      const x = String(a[campo] ?? '');
      const y = String(b[campo] ?? '');
      return direcao === 'desc' ? y.localeCompare(x) : x.localeCompare(y);
    });
  }
  const limite = params.get('limit');
  if (limite) resultado = resultado.slice(0, Number(limite));
  return resultado;
}

/** report_slots é derivada dos prazos de my_report_slots. */
function tabelaReportSlots(dados: DadosCenario): Linha[] {
  const rpc = dados.rpc.my_report_slots as RpcPorArg | undefined;
  if (!rpc) return [];
  const linhas: Linha[] = [];
  for (const [planId, prazos] of Object.entries(rpc.valores)) {
    for (const p of prazos as Linha[]) {
      linhas.push({
        id: p.slot_id,
        plan_id: planId,
        period_start: p.period_start,
        period_end: p.period_end,
        due_date: p.due_date,
      });
    }
  }
  return linhas;
}

function resolverRpc(dados: DadosCenario, nome: string, args: Record<string, unknown>): unknown {
  const bruto = dados.rpc[nome];
  if (nome === 'review_queue_page') {
    const pagina = (bruto ?? { total: 0, items: [] }) as { items: Linha[] };
    let itens = pagina.items;
    if (args.p_project)
      itens = itens.filter((i) => (i.plan as Linha)?.project_id === args.p_project);
    if (args.p_level)
      itens = itens.filter((i) => (i.researcher as Linha)?.academic_level === args.p_level);
    if (args.p_only_late) itens = itens.filter((i) => i.is_late === true);
    if (args.p_only_resubmitted) itens = itens.filter((i) => Boolean(i.resubmitted_at));
    if (typeof args.p_search === 'string' && args.p_search) {
      const q = args.p_search.toLowerCase();
      itens = itens.filter((i) =>
        String((i.researcher as Linha)?.full_name ?? '')
          .toLowerCase()
          .includes(q),
      );
    }
    const offset = Number(args.p_offset ?? 0);
    const limit = Number(args.p_limit ?? 50);
    return { total: itens.length, items: itens.slice(offset, offset + limit) };
  }
  if (nome === 'health') return 'ok';
  if (bruto && typeof bruto === 'object' && '__porArg' in (bruto as object)) {
    const r = bruto as RpcPorArg;
    const chave = String(args[r.__porArg] ?? '');
    return chave in r.valores ? r.valores[chave] : r.padrao;
  }
  if (bruto === undefined) return null;
  return bruto;
}

/** Imagem de evidência sintética: um gráfico de pressão de fundo. */
export const IMAGEM_EVIDENCIA_DEMO = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><rect width="640" height="480" fill="#ffffff"/><g stroke="#c8c8c8" stroke-width="1">${Array.from(
    { length: 9 },
    (_, i) => `<line x1="60" x2="610" y1="${40 + i * 50}" y2="${40 + i * 50}"/>`,
  ).join(
    '',
  )}</g><polyline fill="none" stroke="#1f5fa8" stroke-width="3" points="60,440 120,402 180,371 240,333 300,301 360,262 420,228 480,190 540,151 610,118"/><polyline fill="none" stroke="#d1495b" stroke-width="3" stroke-dasharray="8 6" points="60,440 120,398 180,360 240,326 300,286 360,255 420,212 480,183 540,140 610,104"/><text x="330" y="472" font-family="Arial" font-size="14" text-anchor="middle" fill="#333">Pressão (psi)</text></svg>`,
)}`;

// ---------------------------------------------------------------- respostas

function json(corpo: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(corpo === undefined ? null : JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function cabecalho(init: RequestInit | undefined, nome: string): string {
  const h = init?.headers;
  if (!h) return '';
  if (h instanceof Headers) return h.get(nome) ?? '';
  if (Array.isArray(h)) return h.find(([k]) => k.toLowerCase() === nome)?.[1] ?? '';
  const registro = h as Record<string, string>;
  const chave = Object.keys(registro).find((k) => k.toLowerCase() === nome);
  return chave ? (registro[chave] ?? '') : '';
}

/** O fetch do cliente do Supabase na demonstração. */
export async function responder(
  perfil: PerfilDemo,
  entrada: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const dados = await carregar(perfil);
  const url = new URL(
    typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url,
  );
  const metodo = (init?.method ?? 'GET').toUpperCase();
  const caminho = url.pathname;

  if (caminho.startsWith('/auth/v1/')) {
    const sessao = await sessaoDemo(perfil);
    if (caminho.endsWith('/user')) return json(sessao.user);
    if (caminho.endsWith('/token')) return json(sessao);
    if (caminho.endsWith('/logout')) return new Response(null, { status: 204 });
    return json({});
  }

  if (caminho.startsWith('/storage/v1/')) {
    if (caminho.includes('/object/sign/')) return json({ signedURL: '/demonstracao' });
    return json({ Key: 'demonstracao' });
  }

  const tabelaOuRpc = caminho.replace('/rest/v1/', '');
  if (tabelaOuRpc.startsWith('rpc/')) {
    let args: Record<string, unknown>;
    if (typeof init?.body === 'string' && init.body) {
      try {
        args = JSON.parse(init.body) as Record<string, unknown>;
      } catch {
        args = {};
      }
    } else {
      args = Object.fromEntries(url.searchParams.entries());
    }
    return json(resolverRpc(dados, tabelaOuRpc.slice(4), args) ?? null);
  }

  // Gravações: respondem sucesso, sem guardar nada.
  if (metodo === 'POST' || metodo === 'PATCH' || metodo === 'DELETE' || metodo === 'PUT') {
    return new Response(null, { status: 204 });
  }

  const tabela =
    tabelaOuRpc === 'report_slots' ? tabelaReportSlots(dados) : (dados.tabelas[tabelaOuRpc] ?? []);
  const linhas = aplicarFiltros(tabela, url.searchParams);
  const faixa = { 'content-range': `0-${Math.max(0, linhas.length - 1)}/${linhas.length}` };

  if (metodo === 'HEAD') return new Response(null, { status: 200, headers: faixa });
  if (cabecalho(init, 'accept').includes('application/vnd.pgrst.object+json')) {
    if (linhas.length !== 1) {
      return json(
        {
          code: 'PGRST116',
          message: 'JSON object requested, multiple (or no) rows returned',
          details: `The result contains ${linhas.length} rows`,
          hint: null,
        },
        406,
      );
    }
    return json(linhas[0], 200, faixa);
  }
  return json(linhas, 200, faixa);
}
