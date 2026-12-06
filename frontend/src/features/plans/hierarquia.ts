// Cronograma com hierarquia (Fase 2A, Bloco B). Regras puras usadas pelo Gantt, pela grade e
// pela lista do celular. A conta de meses tem paridade com o banco (schedule_month_of e o
// gatilho enforce_schedule_activity_rules).
import type { ActivityDraft, DependencyDraft, ScheduleLevel } from './planTypes';

export const NIVEIS: readonly ScheduleLevel[] = ['MACRO', 'ETAPA', 'SUBETAPA', 'MICRO'] as const;

export const ROTULO_NIVEL: Record<ScheduleLevel, string> = {
  MACRO: 'Macro',
  ETAPA: 'Etapa',
  SUBETAPA: 'Subetapa',
  MICRO: 'Micro',
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DIA_MS = 86_400_000;

export function ehData(valor: string | null | undefined): valor is string {
  return Boolean(valor && ISO.test(valor));
}

/** Dias entre duas datas ISO (fim − início). */
export function diasEntre(inicio: string, fim: string): number {
  return Math.round((Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / DIA_MS);
}

export function somarDias(iso: string, dias: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
}

/** Mês da vigência (1 = mês do início) de uma data; nunca abaixo de 1. */
export function mesDaData(inicioPlano: string, dia: string): number {
  const meses =
    (Number(dia.slice(0, 4)) - Number(inicioPlano.slice(0, 4))) * 12 +
    Number(dia.slice(5, 7)) -
    Number(inicioPlano.slice(5, 7)) +
    1;
  return Math.max(1, meses);
}

/**
 * Datas de um intervalo de meses da vigência (paridade com schedule_dates_of_months): do início
 * do mês inicial (sem passar do início da vigência) ao fim do mês final (no último mês da
 * vigência, sem passar do fim dela). Um mês além da vigência fica como está, para a validação.
 */
export function datasDosMeses(
  inicioPlano: string,
  mesInicio: number,
  mesFim: number,
  fimPlano?: string,
): { start_date: string; end_date: string } {
  const ano = Number(inicioPlano.slice(0, 4));
  const mes = Number(inicioPlano.slice(5, 7)) - 1;
  const primeiro = new Date(Date.UTC(ano, mes + mesInicio - 1, 1)).toISOString().slice(0, 10);
  const ultimo = new Date(Date.UTC(ano, mes + mesFim, 0)).toISOString().slice(0, 10);
  const total =
    ehData(fimPlano) && fimPlano >= inicioPlano ? mesDaData(inicioPlano, fimPlano) : null;
  return {
    start_date: primeiro < inicioPlano ? inicioPlano : primeiro,
    end_date:
      total !== null && mesFim <= total && ehData(fimPlano) && ultimo > fimPlano
        ? fimPlano
        : ultimo,
  };
}

/**
 * Deixa datas e meses coerentes, como o banco faz: com datas, os meses vêm delas; sem datas
 * (e com o início da vigência), as datas vêm dos meses. Marco termina no dia em que começa.
 */
export function normalizarAtividade(
  a: ActivityDraft,
  inicioPlano: string,
  fimPlano?: string,
): ActivityDraft {
  let resultado = a;
  if (resultado.is_milestone && ehData(resultado.start_date)) {
    resultado = { ...resultado, end_date: resultado.start_date };
  }
  if (!ehData(inicioPlano)) return resultado;
  if (ehData(resultado.start_date) && ehData(resultado.end_date)) {
    const start_month = mesDaData(inicioPlano, resultado.start_date);
    const end_month = Math.max(start_month, mesDaData(inicioPlano, resultado.end_date));
    if (start_month === resultado.start_month && end_month === resultado.end_month)
      return resultado;
    return { ...resultado, start_month, end_month };
  }
  const datas = datasDosMeses(inicioPlano, resultado.start_month, resultado.end_month, fimPlano);
  return {
    ...resultado,
    ...datas,
    end_date: resultado.is_milestone ? datas.start_date : datas.end_date,
  };
}

export function normalizarCronograma(
  atividades: ActivityDraft[],
  inicioPlano: string,
  fimPlano?: string,
): ActivityDraft[] {
  return atividades.map((a) => normalizarAtividade(a, inicioPlano, fimPlano));
}

export interface NoDaArvore {
  atividade: ActivityDraft;
  profundidade: number;
  temFilhas: boolean;
  /** Índice entre as irmãs (ordem por position). */
  indice: number;
  irmas: number;
}

function porPosicao(a: ActivityDraft, b: ActivityDraft): number {
  return a.position - b.position || a.id.localeCompare(b.id);
}

/** Filhas de cada pai, já ordenadas; atividades com pai inexistente sobem para a raiz. */
export function filhasPorPai(atividades: ActivityDraft[]): Map<string | null, ActivityDraft[]> {
  const ids = new Set(atividades.map((a) => a.id));
  const mapa = new Map<string | null, ActivityDraft[]>();
  for (const a of atividades) {
    const pai = a.parent_id && ids.has(a.parent_id) && a.parent_id !== a.id ? a.parent_id : null;
    mapa.set(pai, [...(mapa.get(pai) ?? []), a]);
  }
  for (const lista of mapa.values()) lista.sort(porPosicao);
  return mapa;
}

/**
 * Árvore achatada em ordem de leitura (pai, depois as filhas). `recolhidas` esconde as
 * descendentes dessas atividades. Ciclos (dados inválidos) não travam: cada atividade aparece
 * uma vez.
 */
export function arvore(
  atividades: ActivityDraft[],
  recolhidas: Set<string> = new Set(),
): NoDaArvore[] {
  const filhas = filhasPorPai(atividades);
  const saida: NoDaArvore[] = [];
  const vistas = new Set<string>();
  const visitar = (pai: string | null, profundidade: number) => {
    const lista = filhas.get(pai) ?? [];
    lista.forEach((a, indice) => {
      if (vistas.has(a.id)) return;
      vistas.add(a.id);
      const temFilhas = (filhas.get(a.id) ?? []).length > 0;
      saida.push({ atividade: a, profundidade, temFilhas, indice, irmas: lista.length });
      if (temFilhas && !recolhidas.has(a.id)) visitar(a.id, profundidade + 1);
    });
  };
  visitar(null, 0);
  // Atividades presas num ciclo não são alcançadas da raiz: entram no fim, no primeiro nível.
  for (const a of [...atividades].sort(porPosicao)) {
    if (!vistas.has(a.id) && !recolhidas.has(a.parent_id ?? '')) {
      vistas.add(a.id);
      saida.push({ atividade: a, profundidade: 0, temFilhas: false, indice: 0, irmas: 1 });
    }
  }
  return saida;
}

function profundidadeDe(atividades: ActivityDraft[], id: string): number {
  const porId = new Map(atividades.map((a) => [a.id, a]));
  let atual = porId.get(id)?.parent_id ?? null;
  let n = 0;
  while (atual && n <= NIVEIS.length) {
    n += 1;
    atual = porId.get(atual)?.parent_id ?? null;
  }
  return n;
}

function descendentes(atividades: ActivityDraft[], id: string): Set<string> {
  const filhas = filhasPorPai(atividades);
  const resultado = new Set<string>();
  const pilha = [id];
  while (pilha.length) {
    const atual = pilha.pop()!;
    for (const f of filhas.get(atual) ?? []) {
      if (!resultado.has(f.id)) {
        resultado.add(f.id);
        pilha.push(f.id);
      }
    }
  }
  return resultado;
}

/** Recalcula o nível de cada atividade pela profundidade (Macro, Etapa, Subetapa, Micro). */
export function niveisPelaProfundidade(atividades: ActivityDraft[]): ActivityDraft[] {
  return atividades.map((a) => {
    const nivel = NIVEIS[Math.min(profundidadeDe(atividades, a.id), NIVEIS.length - 1)]!;
    return a.level === nivel ? a : { ...a, level: nivel };
  });
}

/** Altura da subárvore (0 para quem não tem filhas). */
function altura(atividades: ActivityDraft[], id: string): number {
  const filhas = filhasPorPai(atividades);
  const medir = (atual: string, guarda: number): number =>
    guarda > NIVEIS.length
      ? 0
      : Math.max(0, ...(filhas.get(atual) ?? []).map((f) => 1 + medir(f.id, guarda + 1)));
  return medir(id, 0);
}

export function podeIndentar(atividades: ActivityDraft[], id: string): boolean {
  const no = arvore(atividades).find((n) => n.atividade.id === id);
  if (!no || no.indice === 0) return false;
  return no.profundidade + 1 + altura(atividades, id) <= NIVEIS.length - 1;
}

export function podeDesindentar(atividades: ActivityDraft[], id: string): boolean {
  return Boolean(atividades.find((a) => a.id === id)?.parent_id);
}

/** Indentar: a atividade passa a ficar dentro da irmã de cima (e vai para o fim das filhas). */
export function indentar(atividades: ActivityDraft[], id: string): ActivityDraft[] {
  if (!podeIndentar(atividades, id)) return atividades;
  const alvo = atividades.find((a) => a.id === id)!;
  const irmas = filhasPorPai(atividades).get(alvo.parent_id ?? null) ?? [];
  const novoPai = irmas[irmas.findIndex((a) => a.id === id) - 1]!;
  const ultima = (filhasPorPai(atividades).get(novoPai.id) ?? []).at(-1);
  const movida = atividades.map((a) =>
    a.id === id ? { ...a, parent_id: novoPai.id, position: (ultima?.position ?? 0) + 1 } : a,
  );
  return niveisPelaProfundidade(movida);
}

/** Desindentar: a atividade sobe um nível e fica logo depois do antigo pai. */
export function desindentar(atividades: ActivityDraft[], id: string): ActivityDraft[] {
  const alvo = atividades.find((a) => a.id === id);
  const pai = alvo?.parent_id ? atividades.find((a) => a.id === alvo.parent_id) : undefined;
  if (!alvo || !pai) return atividades;
  const avo = pai.parent_id ?? null;
  const movida = atividades.map((a) => {
    if (a.id === id) return { ...a, parent_id: avo, position: pai.position + 1 };
    // Abre espaço depois do antigo pai.
    if ((a.parent_id ?? null) === avo && a.position > pai.position) {
      return { ...a, position: a.position + 1 };
    }
    return a;
  });
  return niveisPelaProfundidade(movida);
}

/** Sobe (−1) ou desce (+1) a atividade entre as irmãs, levando as filhas junto. */
export function moverEntreIrmas(
  atividades: ActivityDraft[],
  id: string,
  direcao: -1 | 1,
): ActivityDraft[] {
  const alvo = atividades.find((a) => a.id === id);
  if (!alvo) return atividades;
  const irmas = filhasPorPai(atividades).get(alvo.parent_id ?? null) ?? [];
  const i = irmas.findIndex((a) => a.id === id);
  const outra = irmas[i + direcao];
  if (!outra) return atividades;
  return atividades.map((a) => {
    if (a.id === alvo.id) return { ...a, position: outra.position };
    if (a.id === outra.id) return { ...a, position: alvo.position };
    return a;
  });
}

/** Exclui a atividade, as descendentes e as dependências ligadas a elas. */
export function excluirComFilhas(
  atividades: ActivityDraft[],
  dependencias: DependencyDraft[],
  id: string,
): { atividades: ActivityDraft[]; dependencias: DependencyDraft[] } {
  const saem = descendentes(atividades, id);
  saem.add(id);
  return {
    atividades: atividades.filter((a) => !saem.has(a.id)),
    dependencias: dependencias.filter(
      (d) => !saem.has(d.predecessor_id) && !saem.has(d.successor_id),
    ),
  };
}

/** Os pais crescem para cobrir uma filha que passou do período deles (nunca encolhem). */
export function ajustarPais(atividades: ActivityDraft[], id: string): ActivityDraft[] {
  let lista = atividades;
  let filha = lista.find((a) => a.id === id);
  let guarda = 0;
  while (filha?.parent_id && guarda <= NIVEIS.length) {
    guarda += 1;
    const pai = lista.find((a) => a.id === filha!.parent_id);
    if (!pai || !ehData(filha.start_date) || !ehData(filha.end_date)) break;
    if (!ehData(pai.start_date) || !ehData(pai.end_date)) break;
    const inicio = filha.start_date < pai.start_date ? filha.start_date : pai.start_date;
    const fim = filha.end_date > pai.end_date ? filha.end_date : pai.end_date;
    if (inicio === pai.start_date && fim === pai.end_date) break;
    const novoPai = { ...pai, start_date: inicio, end_date: fim, is_milestone: false };
    lista = lista.map((a) => (a.id === pai.id ? novoPai : a));
    filha = novoPai;
  }
  return lista;
}

/** Ligaria uma dependência que fecha um ciclo? */
export function criariaCiclo(
  dependencias: DependencyDraft[],
  predecessora: string,
  sucessora: string,
): boolean {
  if (predecessora === sucessora) return true;
  const saidas = new Map<string, string[]>();
  for (const d of dependencias) {
    saidas.set(d.predecessor_id, [...(saidas.get(d.predecessor_id) ?? []), d.successor_id]);
  }
  const pilha = [sucessora];
  const vistos = new Set<string>();
  while (pilha.length) {
    const atual = pilha.pop()!;
    if (atual === predecessora) return true;
    if (vistos.has(atual)) continue;
    vistos.add(atual);
    pilha.push(...(saidas.get(atual) ?? []));
  }
  return false;
}

function duracao(a: ActivityDraft): number {
  if (ehData(a.start_date) && ehData(a.end_date)) {
    return Math.max(1, diasEntre(a.start_date, a.end_date) + 1);
  }
  return Math.max(1, (a.end_month - a.start_month + 1) * 30);
}

/**
 * Avanço por atividade: das folhas, o progresso validado; dos pais, a média das filhas
 * ponderada pela duração (a mesma conta de refresh_schedule_progress no banco).
 */
export function avancoAgregado(
  atividades: ActivityDraft[],
  validado: Map<string, number> | undefined,
): Map<string, number> {
  const filhas = filhasPorPai(atividades);
  const resultado = new Map<string, number>();
  const calcular = (a: ActivityDraft, guarda: number): number => {
    const memo = resultado.get(a.id);
    if (memo !== undefined) return memo;
    const lista = guarda > NIVEIS.length ? [] : (filhas.get(a.id) ?? []);
    let valor: number;
    if (lista.length === 0) {
      valor = validado?.get(a.id) ?? 0;
    } else {
      const pesos = lista.map((f) => duracao(f));
      const soma = pesos.reduce((x, y) => x + y, 0);
      valor = lista.reduce((acc, f, i) => acc + calcular(f, guarda + 1) * pesos[i]!, 0) / soma;
    }
    resultado.set(a.id, valor);
    return valor;
  };
  for (const a of atividades) calcular(a, 0);
  return new Map([...resultado].map(([id, v]) => [id, Math.round(v)]));
}

/** Atividades sem filhas: as que recebem relatório. */
export function folhas(atividades: ActivityDraft[]): ActivityDraft[] {
  const pais = new Set(atividades.map((a) => a.parent_id).filter(Boolean));
  return atividades.filter((a) => !pais.has(a.id));
}
