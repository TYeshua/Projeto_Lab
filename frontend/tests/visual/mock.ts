// Banco de telas simuladas: sessão falsa do Supabase + respostas de /auth, /rest e /storage
// a partir das fixtures de tests/visual/fixtures/*.json. Nenhuma chamada sai da máquina.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page, Route } from '@playwright/test';

const AQUI = dirname(fileURLToPath(import.meta.url));

/** URL do Supabase usada no build de telas (o CSP de preview aceita *.supabase.co). */
export const SUPABASE_TELAS_URL = 'https://telas.supabase.co';
const STORAGE_KEY = 'sb-telas-auth-token';

/** "Agora" das capturas: quarta-feira, 02/12/2026, 10:30 em Belém. */
export const AGORA = new Date('2026-12-02T10:30:00-03:00');

export const CENARIOS = [
  'pesquisador-ic',
  'pesquisador-com-atraso',
  'coordenacao-40-bolsistas',
  'orientador-posdoc',
  'pessoa-em-dois-labs',
  'admin',
  'vazio',
  'paleta-floresta',
] as const;
export type Cenario = (typeof CENARIOS)[number];

type Linha = Record<string, unknown>;
interface RpcPorArg {
  __porArg: string;
  valores: Record<string, unknown>;
  padrao: unknown;
}
export interface DadosCenario {
  descricao: string;
  usuario: { id: string; email: string; nome: string };
  tabelas: Record<string, Linha[]>;
  rpc: Record<string, unknown>;
  rotas: Record<string, string>;
}

const cache = new Map<string, DadosCenario>();
export function carregarCenario(nome: Cenario): DadosCenario {
  let dados = cache.get(nome);
  if (!dados) {
    dados = JSON.parse(
      readFileSync(join(AQUI, 'fixtures', `${nome}.json`), 'utf8'),
    ) as DadosCenario;
    cache.set(nome, dados);
  }
  return dados;
}

function base64url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

function sessaoFalsa(usuario: DadosCenario['usuario']) {
  const exp = Math.floor(AGORA.getTime() / 1000) + 60 * 60 * 24 * 365;
  const token = `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url({
    sub: usuario.id,
    role: 'authenticated',
    aud: 'authenticated',
    email: usuario.email,
    exp,
  })}.assinatura-de-teste`;
  const user = {
    id: usuario.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: usuario.email,
    email_confirmed_at: '2026-11-04T17:22:00Z',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { full_name: usuario.nome },
    created_at: '2026-11-04T17:20:00Z',
    updated_at: '2026-11-04T17:22:00Z',
  };
  return {
    access_token: token,
    token_type: 'bearer',
    expires_in: 60 * 60 * 24 * 365,
    expires_at: exp,
    refresh_token: 'refresh-de-teste',
    user,
  };
}

// ---------------------------------------------------------------------------
// Filtros PostgREST (o suficiente para as consultas do app)
// ---------------------------------------------------------------------------

function valorCampo(linha: Linha, campo: string): unknown {
  return linha[campo];
}

function testar(linha: Linha, campo: string, expr: string): boolean {
  const ponto = expr.indexOf('.');
  const op = expr.slice(0, ponto);
  const bruto = expr.slice(ponto + 1);
  const v = valorCampo(linha, campo);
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

/** report_slots é derivada dos prazos de my_report_slots para não duplicar dados. */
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
  if (nome === 'health') {
    return { ok: true, server_time: AGORA.toISOString(), version: 'telas-simuladas' };
  }
  if (nome === 'my_creatable_scopes' && bruto === undefined) {
    return { labs: [], projects: [] };
  }
  if (
    (nome === 'my_agenda_items' ||
      nome === 'list_my_demands' ||
      nome === 'list_my_announcements' ||
      nome === 'list_project_researchers' ||
      nome === 'list_lab_people') &&
    bruto === undefined
  ) {
    return [];
  }
  if (bruto && typeof bruto === 'object' && '__porArg' in (bruto as object)) {
    const r = bruto as RpcPorArg;
    const chave = String(args[r.__porArg] ?? '');
    return chave in r.valores ? r.valores[chave] : r.padrao;
  }
  if (bruto === undefined) return null;
  return bruto;
}

/** Imagem de evidência: um gráfico de pressão de fundo, como a captura que um bolsista enviaria. */
const IMAGEM_EVIDENCIA = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
<rect width="640" height="480" fill="#ffffff"/>
<g stroke="#c8c8c8" stroke-width="1">${Array.from({ length: 9 }, (_, i) => `<line x1="60" x2="610" y1="${40 + i * 50}" y2="${40 + i * 50}"/>`).join('')}</g>
<polyline fill="none" stroke="#1f5fa8" stroke-width="3" points="60,440 120,402 180,371 240,333 300,301 360,262 420,228 480,190 540,151 610,118"/>
<polyline fill="none" stroke="#d1495b" stroke-width="3" stroke-dasharray="8 6" points="60,440 120,398 180,360 240,326 300,286 360,255 420,212 480,183 540,140 610,104"/>
<text x="330" y="472" font-family="Arial" font-size="14" text-anchor="middle" fill="#333">Pressão (psi)</text>
<text x="20" y="250" font-family="Arial" font-size="14" fill="#333" transform="rotate(-90 20 250)">Profundidade (m)</text>
</svg>`;

export interface OpcoesMock {
  /** Sem sessão: telas públicas (entrar, cadastro, termos). */
  anonimo?: boolean;
  /** Simula as áreas seguras do iPhone 16 Pro (Fase 1E, seção 8). */
  areaSegura?: AreaSegura;
}

export type AreaSegura = 'iphone-retrato' | 'iphone-paisagem-esquerda' | 'iphone-paisagem-direita';

interface MedidasDaAreaSegura {
  topo: number;
  base: number;
  esquerda: number;
  direita: number;
  ilha: 'topo' | 'esquerda' | 'direita';
}

/** Áreas seguras do iPhone 16 Pro em CSS px e o lado da ilha dinâmica. */
export const AREAS_SEGURAS: Record<AreaSegura, MedidasDaAreaSegura> = {
  'iphone-retrato': { topo: 62, base: 34, esquerda: 0, direita: 0, ilha: 'topo' },
  // Deitado, o iOS informa a mesma margem dos dois lados; a ilha fica só de um.
  'iphone-paisagem-esquerda': { topo: 0, base: 20, esquerda: 62, direita: 62, ilha: 'esquerda' },
  'iphone-paisagem-direita': { topo: 0, base: 20, esquerda: 62, direita: 62, ilha: 'direita' },
};

/**
 * Sobrescreve as variáveis --sa-* e desenha, por cima de tudo e sem receber toque, a ilha
 * dinâmica e o indicador da tela inicial (marcados com data-area-segura-faixa).
 */
async function simularAreaSegura(page: Page, area: AreaSegura) {
  await page.addInitScript((a: MedidasDaAreaSegura) => {
    const aplicar = () => {
      const estilo = document.createElement('style');
      estilo.textContent = [
        `:root:root{--sa-topo:${a.topo}px;--sa-base:${a.base}px;`,
        `--sa-esquerda:${a.esquerda}px;--sa-direita:${a.direita}px}`,
        '[data-area-segura-faixa]{position:fixed;z-index:2147483647;pointer-events:none;',
        'background:#000;border-radius:20px}',
      ].join('');
      document.head.appendChild(estilo);
      const faixa = (nome: string, css: string) => {
        const d = document.createElement('div');
        d.dataset.areaSeguraFaixa = nome;
        d.setAttribute('aria-hidden', 'true');
        d.style.cssText = css;
        document.body.appendChild(d);
      };
      if (a.ilha === 'topo')
        faixa('ilha', 'top:11px;left:calc(50% - 63px);width:126px;height:37px');
      if (a.ilha === 'esquerda')
        faixa('ilha', 'left:11px;top:calc(50% - 63px);width:37px;height:126px');
      if (a.ilha === 'direita')
        faixa('ilha', 'right:11px;top:calc(50% - 63px);width:37px;height:126px');
      faixa(
        'indicador',
        'bottom:8px;left:calc(50% - 67px);width:134px;height:5px;border-radius:3px',
      );
    };
    if (document.body) aplicar();
    else document.addEventListener('DOMContentLoaded', aplicar);
  }, AREAS_SEGURAS[area]);
}

/**
 * Instala a sessão e as rotas simuladas. Chame antes do primeiro `page.goto`.
 * O Pyodide (cdn.jsdelivr.net) fica bloqueado para testar o caminho sem motor.
 */
export async function instalarMock(page: Page, cenario: Cenario, opcoes: OpcoesMock = {}) {
  const dados = carregarCenario(cenario);
  const sessao = sessaoFalsa(dados.usuario);

  await page.clock.setFixedTime(AGORA);
  await page.addInitScript(
    ({ chave, valor, anonimo }) => {
      try {
        if (anonimo) window.localStorage.removeItem(chave);
        else window.localStorage.setItem(chave, valor);
      } catch {
        // localStorage indisponível: a tela abre sem sessão.
      }
    },
    { chave: STORAGE_KEY, valor: JSON.stringify(sessao), anonimo: Boolean(opcoes.anonimo) },
  );

  if (opcoes.areaSegura) await simularAreaSegura(page, opcoes.areaSegura);

  if (!process.env.TELAS_COM_MOTOR)
    await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());

  await page.route(`${SUPABASE_TELAS_URL}/auth/v1/**`, async (route: Route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/user')) {
      return route.fulfill({ json: sessao.user });
    }
    if (url.pathname.endsWith('/token')) {
      return route.fulfill({ json: sessao });
    }
    if (url.pathname.endsWith('/logout')) {
      return route.fulfill({ status: 204, body: '' });
    }
    // IA-2: assistentes autorizados (Meu perfil → Assistentes de IA).
    if (url.pathname.endsWith('/user/oauth/grants')) {
      return route.fulfill({
        json: [
          {
            client: {
              id: 'cliente-claude',
              name: 'Claude',
              uri: 'https://claude.ai',
              logo_uri: '',
            },
            scopes: ['openid', 'email', 'profile'],
            granted_at: '2026-11-20T13:00:00Z',
          },
        ],
      });
    }
    return route.fulfill({ json: {} });
  });

  // Fase 2B (H4): o tempo real das mensagens fica sem servidor (o canal nunca liga), e a tela
  // mostra o modo "consulta a cada 20 s". Nada sai da máquina.
  await page.routeWebSocket(/\/realtime\/v1\//, () => undefined);

  await page.route(`${SUPABASE_TELAS_URL}/storage/v1/**`, async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === 'POST' && url.pathname.includes('/object/sign/')) {
      const caminho = url.pathname.split('/object/sign/')[1];
      return route.fulfill({
        json: { signedURL: `/object/sign/${caminho}?token=telas` },
      });
    }
    if (req.method() === 'GET' && url.pathname.includes('/object/sign/')) {
      return route.fulfill({ contentType: 'image/svg+xml', body: IMAGEM_EVIDENCIA });
    }
    return route.fulfill({ json: {} });
  });

  await page.route(`${SUPABASE_TELAS_URL}/rest/v1/**`, async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const caminho = url.pathname.replace('/rest/v1/', '');
    const metodo = req.method();
    const accept = req.headers()['accept'] ?? '';
    const objeto = accept.includes('application/vnd.pgrst.object+json');

    if (caminho.startsWith('rpc/')) {
      const nome = caminho.slice(4);
      let args: Record<string, unknown>;
      try {
        args = (req.postDataJSON() as Record<string, unknown>) ?? {};
      } catch {
        args = Object.fromEntries(url.searchParams.entries());
      }
      return route.fulfill({ json: resolverRpc(dados, nome, args) ?? null });
    }

    if (metodo === 'POST' || metodo === 'PATCH' || metodo === 'DELETE') {
      return route.fulfill({ status: 204, body: '' });
    }

    const tabela =
      caminho === 'report_slots' ? tabelaReportSlots(dados) : (dados.tabelas[caminho] ?? []);
    const linhas = aplicarFiltros(tabela, url.searchParams);

    if (metodo === 'HEAD') {
      const total = aplicarFiltros(tabela, url.searchParams).length;
      return route.fulfill({
        status: 200,
        headers: { 'content-range': `0-${Math.max(0, total - 1)}/${total}` },
        body: '',
      });
    }
    const headers: Record<string, string> = {
      'content-range': `0-${Math.max(0, linhas.length - 1)}/${linhas.length}`,
    };
    if (objeto) {
      if (linhas.length !== 1) {
        return route.fulfill({
          status: 406,
          json: {
            code: 'PGRST116',
            message: 'JSON object requested, multiple (or no) rows returned',
            details: `The result contains ${linhas.length} rows`,
            hint: null,
          },
        });
      }
      return route.fulfill({ json: linhas[0], headers });
    }
    return route.fulfill({ json: linhas, headers });
  });
}
