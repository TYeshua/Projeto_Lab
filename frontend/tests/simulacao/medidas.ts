// A avaliação do app pelos robôs. Cada robô mede o que uma pessoa sentiria:
//  - usabilidade: tarefa concluída ou não, cliques, teclas, se precisou rolar ou de um caminho
//    alternativo para achar o que procurava, e quanto esperou pelo APP (o tempo que o próprio
//    robô gastou lendo, pensando e digitando é descontado);
//  - desempenho: LCP, CLS e a pior resposta a uma interação (INP) da tela, e o tempo de cada
//    chamada à API (Supabase);
//  - erros: JavaScript, respostas 5xx e avisos de falha na tela.
// No fim da sessão o robô dá uma nota de 1 a 5 e um comentário, montados só das medições.
// Tudo vai para medidas.jsonl (ao lado do diário), sem e-mail, senha ou id de pessoa.
import { appendFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import type { Humano } from '../robos/humano';
import { PASTA } from './cofre';

const DESTINO = process.env.CI
  ? resolve(process.cwd(), 'robos-relatorio', 'medidas.jsonl')
  : resolve(PASTA, 'medidas.jsonl');
const RODADA = process.env.ROBO_RODADA ?? 'rotina';
const API = /\/(rest|auth|functions|storage)\/v1\//;

/** Espera pelo app acima disso, numa tarefa, já incomoda (ms). */
const ESPERA_INCOMODA = 4000;
const ESPERA_INCOMODA_PESADA = 9000;
const CHAMADA_LENTA = 1500;
const GRAVAR_ROTEIRO = process.env.ROBO_GRAVAR_ROTEIRO === '1' && !process.env.ROBO_BASE_URL;
const ROTEIRO = resolve(process.cwd(), 'robos-relatorio', 'roteiro-api.jsonl');
function gravarRoteiro(linha: Record<string, string>) {
  mkdirSync(resolve(ROTEIRO, '..'), { recursive: true });
  appendFileSync(
    ROTEIRO,
    `${JSON.stringify(linha)}
`,
  );
}

export interface Perfil {
  robo: string;
  slug?: string;
  lab: string;
  jeito: string;
  dispositivo: 'celular' | 'computador';
}

export interface MedidaDaTarefa {
  tarefa: string;
  ok: boolean;
  erro?: string;
  ms: number;
  /** Espera causada pelo app (total menos o tempo do próprio robô). */
  msApp: number;
  cliques: number;
  teclas: number;
  rolouParaAchar: number;
  atritos: string[];
  chamadas: number;
  chamadaMaisLenta?: { endpoint: string; ms: number };
  erros: string[];
  /** rotaCls e rotaInp: a tela em que o deslocamento e o clique lento aconteceram. */
  tela?: {
    rota: string;
    lcp: number | null;
    cls: number;
    inp: number;
    rotaCls?: string;
    rotaInp?: string;
  };
}

let versao = 'desconhecida';
let mesSimulado: number | null = null;
/** No ano comprimido: o mês simulado (1 a 12) entra em cada medida, para ver a evolução. */
export function definirMesSimulado(mes: number | null) {
  mesSimulado = mes;
}
export async function lerVersao(base: string) {
  try {
    const r = await fetch(new URL('/version.json', base));
    versao = ((await r.json()) as { versao?: string }).versao ?? versao;
  } catch {
    // sem version.json (ensaio local antigo): segue sem a versão
  }
}

function gravar(linha: Record<string, unknown>) {
  mkdirSync(resolve(DESTINO, '..'), { recursive: true });
  appendFileSync(
    DESTINO,
    `${JSON.stringify({ quando: new Date().toISOString(), rodada: RODADA, versao, mesSimulado, ...linha })}\n`,
  );
}

/** "/rest/v1/work_plans/abc…" → "GET /rest/v1/work_plans/:id" (sem query nem ids). */
export function endpoint(metodo: string, url: string) {
  const { pathname } = new URL(url);
  return `${metodo} ${pathname
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
    .replace(/\/\d+(?=\/|$)/g, '/:n')}`;
}

const rotaDaTela = (url: string) =>
  new URL(url, 'http://x').pathname
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
    .replace(/\/[A-Za-z0-9]{12}(?=\/|$)/g, '/:codigo');

interface Lm {
  lcp: number | null;
  cls: number;
  inp: number;
  porRota: Record<string, number>;
  rotaInp: string;
}

/**
 * Mede LCP, CLS e a pior interação (INP aproximado) de cada documento. Deslocamentos e a pior
 * interação são anotados com a tela (pathname) em que aconteceram: numa tarefa que passa por
 * duas telas, o "pulo" fica com a tela certa.
 */
function observarTela() {
  const w = window as unknown as { __lm: Lm };
  w.__lm = { lcp: null, cls: 0, inp: 0, porRota: {}, rotaInp: '' };
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.__lm.lcp = e.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (e.hadRecentInput) continue;
        w.__lm.cls += e.value;
        const r = location.pathname;
        w.__lm.porRota[r] = (w.__lm.porRota[r] ?? 0) + e.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        if (e.duration > w.__lm.inp) {
          w.__lm.inp = e.duration;
          w.__lm.rotaInp = location.pathname;
        }
      }
    }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
  } catch {
    // navegador sem algum dos tipos: mede o que der
  }
}

export class Medidor {
  private readonly tarefas: MedidaDaTarefa[] = [];
  private chamadas: { endpoint: string; ms: number; status: number }[] = [];
  private erros: string[] = [];
  private documentoNovo = false;
  private t0 = 0;
  private tarefaAtual = '';
  private readonly inicios = new WeakMap<object, number>();

  constructor(
    readonly perfil: Perfil,
    private readonly page: Page,
    private readonly humano: Humano,
    contexto: BrowserContext,
  ) {
    void contexto.addInitScript(observarTela);
    contexto.on('request', (r) => {
      if (API.test(r.url())) this.inicios.set(r, Date.now());
    });
    const fim = async (r: import('@playwright/test').Request) => {
      const inicio = this.inicios.get(r);
      if (inicio === undefined) return;
      const resposta = await r.response().catch(() => null);
      // Ensaio no CI: grava as consultas de leitura de cada tela, para o teste de capacidade
      // repetir depois (só no banco descartável; nunca na homologação).
      if (GRAVAR_ROTEIRO && r.method() === 'GET' && resposta?.status() === 200) {
        gravarRoteiro({
          robo: this.perfil.slug ?? this.perfil.robo,
          jeito: this.perfil.jeito,
          tarefa: this.tarefaAtual,
          url: r.url(),
        });
      }
      this.chamadas.push({
        endpoint: endpoint(r.method(), r.url()),
        ms: Date.now() - inicio,
        status: resposta?.status() ?? 0,
      });
    };
    contexto.on('requestfinished', (r) => void fim(r));
    contexto.on('requestfailed', (r) => void fim(r));
    page.on('pageerror', (e) => this.erros.push(`erro de JavaScript: ${e.message.slice(0, 120)}`));
    page.on('response', (r) => {
      if (r.status() >= 500)
        this.erros.push(`HTTP ${r.status()} em ${endpoint(r.request().method(), r.url())}`);
    });
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) this.documentoNovo = true;
    });
  }

  async iniciar(tarefa = '') {
    this.tarefaAtual = tarefa;
    this.humano.colherSinais();
    this.chamadas = [];
    this.erros = [];
    this.documentoNovo = false;
    this.t0 = Date.now();
    await this.page
      .evaluate(() => {
        const w = window as unknown as { __lm?: Lm };
        if (w.__lm) {
          w.__lm.cls = 0;
          w.__lm.inp = 0;
          w.__lm.porRota = {};
          w.__lm.rotaInp = '';
        }
      })
      .catch(() => undefined);
  }

  async terminar(tarefa: string, ok: boolean, erro?: string) {
    const ms = Date.now() - this.t0;
    const sinais = this.humano.colherSinais();
    const tela = await this.page
      .evaluate(() => (window as unknown as { __lm?: Lm }).__lm)
      .catch(() => undefined);
    const falhaNaTela = await this.page
      .getByText(/^Não foi possível/)
      .allInnerTexts()
      .catch(() => []);
    const lenta = [...this.chamadas].sort((a, b) => b.ms - a.ms)[0];
    const medida: MedidaDaTarefa = {
      tarefa,
      ok,
      erro,
      ms,
      msApp: Math.max(0, ms - sinais.tempoDoRoboMs),
      cliques: sinais.cliques,
      teclas: sinais.teclas,
      rolouParaAchar: sinais.rolouParaAchar,
      atritos: sinais.atritos,
      chamadas: this.chamadas.length,
      chamadaMaisLenta: lenta ? { endpoint: lenta.endpoint, ms: lenta.ms } : undefined,
      erros: [...this.erros, ...falhaNaTela.map((t) => `tela mostrou "${t}"`)],
      tela: tela
        ? {
            rota: rotaDaTela(this.page.url()),
            lcp: this.documentoNovo ? tela.lcp : null,
            cls: Number(tela.cls.toFixed(3)),
            inp: Math.round(tela.inp),
            rotaCls: Object.entries(tela.porRota ?? {}).sort((a, b) => b[1] - a[1])[0]
              ? rotaDaTela(Object.entries(tela.porRota).sort((a, b) => b[1] - a[1])[0]![0])
              : undefined,
            rotaInp: tela.rotaInp ? rotaDaTela(tela.rotaInp) : undefined,
          }
        : undefined,
    };
    this.tarefas.push(medida);
    gravar({ tipo: 'tarefa', ...this.perfil, ...medida });
    for (const c of this.chamadas) gravar({ tipo: 'api', ...this.perfil, tarefa, ...c });
  }

  /**
   * A nota (1 a 5) e o comentário do robô sobre a sessão, só a partir do que foi medido.
   * Começa em 5 e perde pontos por: tarefa que não deu, caminho alternativo, item escondido,
   * espera pelo app, chamada lenta, tela que pula (CLS) ou demora a responder (INP), erro.
   */
  avaliar(): { nota: number; comentario: string } | null {
    if (this.tarefas.length === 0) return null;
    let nota = 5;
    const queixas: string[] = [];
    const falhas = this.tarefas.filter((t) => !t.ok);
    if (falhas.length) {
      nota -= Math.min(3, falhas.length * 1.5);
      queixas.push(`Não consegui ${falhas.map((f) => `"${f.tarefa}"`).join(' nem ')}.`);
    }
    const atritos = this.tarefas.flatMap((t) => t.atritos);
    for (const a of new Set(atritos)) {
      nota -= /não achou/.test(a) ? 0.5 : 0.25;
      queixas.push(`${a.charAt(0).toUpperCase()}${a.slice(1)}.`);
    }
    const rolagens = this.tarefas.reduce((s, t) => s + t.rolouParaAchar, 0);
    if (rolagens >= 4) {
      nota -= 0.25;
      queixas.push(`Precisei rolar a tela ${rolagens} vezes para achar botões.`);
    }
    const esperas = this.tarefas.filter(
      (t) =>
        t.msApp > (/plano|revis|fila/.test(t.tarefa) ? ESPERA_INCOMODA_PESADA : ESPERA_INCOMODA),
    );
    for (const t of esperas.slice(0, 2)) {
      nota -= 0.5;
      queixas.push(`Esperei ${(t.msApp / 1000).toFixed(1)} s pelo app em "${t.tarefa}".`);
    }
    const lenta = this.tarefas
      .map((t) => t.chamadaMaisLenta)
      .filter((c): c is { endpoint: string; ms: number } => Boolean(c))
      .sort((a, b) => b.ms - a.ms)[0];
    if (lenta && lenta.ms > CHAMADA_LENTA) {
      nota -= 0.5;
      queixas.push(`Uma consulta demorou ${(lenta.ms / 1000).toFixed(1)} s (${lenta.endpoint}).`);
    }
    const telas = this.tarefas.map((t) => t.tela).filter(Boolean) as NonNullable<
      MedidaDaTarefa['tela']
    >[];
    const pula = telas.find((t) => t.cls > 0.1);
    if (pula) {
      nota -= 0.5;
      queixas.push(`A tela ${pula.rotaCls ?? pula.rota} mudou de lugar enquanto eu lia.`);
    }
    const travada = telas.find((t) => t.inp > 200);
    if (travada) {
      nota -= 0.5;
      queixas.push(
        `Um clique em ${travada.rotaInp ?? travada.rota} demorou ${travada.inp} ms para responder.`,
      );
    }
    const carga = telas.find((t) => (t.lcp ?? 0) > 2500);
    if (carga) {
      nota -= 0.5;
      queixas.push(
        `A tela ${carga.rota} levou ${((carga.lcp ?? 0) / 1000).toFixed(1)} s para aparecer.`,
      );
    }
    const erros = this.tarefas.flatMap((t) => t.erros);
    if (erros.length) {
      nota -= 1;
      queixas.push(`Vi erro: ${erros[0]}.`);
    }
    nota = Math.max(1, Math.min(5, Math.round(nota * 2) / 2));
    const feitas = this.tarefas.filter((t) => t.ok).length;
    const comentario = queixas.length
      ? queixas.slice(0, 4).join(' ')
      : `Tudo fluiu: fiz ${feitas} tarefa(s) sem esperar o app nem procurar nada.`;
    gravar({
      tipo: 'sessao',
      ...this.perfil,
      nota,
      comentario,
      tarefas: this.tarefas.length,
      concluidas: feitas,
      atritos: atritos.length,
      msApp: this.tarefas.reduce((s, t) => s + t.msApp, 0),
    });
    return { nota, comentario };
  }
}
