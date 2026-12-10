// Tarefas (Fase 2A, Bloco C): tipos e regras puras do quadro, da lista, do resumo e de
// Minhas tarefas. Concluir tarefa organiza o trabalho; não é entrega (só relatório validado
// entra no realizado do motor).

export type SituacaoTarefa = 'NAO_INICIADA' | 'EM_ANDAMENTO' | 'CONCLUIDA';
export type PrioridadeTarefa = 'URGENTE' | 'IMPORTANTE' | 'MEDIA' | 'BAIXA';
export type CorRotulo = 'PETROLEO' | 'AZUL' | 'AMARELO' | 'VERMELHO' | 'MAGENTA' | 'CINZA';

export const SITUACOES: readonly SituacaoTarefa[] = ['NAO_INICIADA', 'EM_ANDAMENTO', 'CONCLUIDA'];
export const ROTULO_SITUACAO: Record<SituacaoTarefa, string> = {
  NAO_INICIADA: 'Não iniciada',
  EM_ANDAMENTO: 'Em andamento',
  CONCLUIDA: 'Concluída',
};
export const PRIORIDADES: readonly PrioridadeTarefa[] = ['URGENTE', 'IMPORTANTE', 'MEDIA', 'BAIXA'];
export const ROTULO_PRIORIDADE: Record<PrioridadeTarefa, string> = {
  URGENTE: 'Urgente',
  IMPORTANTE: 'Importante',
  MEDIA: 'Média',
  BAIXA: 'Baixa',
};
export const CORES_ROTULO: readonly CorRotulo[] = [
  'PETROLEO',
  'AZUL',
  'AMARELO',
  'VERMELHO',
  'MAGENTA',
  'CINZA',
];
export const NOME_COR: Record<CorRotulo, string> = {
  PETROLEO: 'Petróleo',
  AZUL: 'Azul',
  AMARELO: 'Amarelo',
  VERMELHO: 'Vermelho',
  MAGENTA: 'Magenta',
  CINZA: 'Cinza',
};

export interface Coluna {
  id: string;
  project_id: string;
  plan_id: string | null;
  name: string;
  position: number;
}

export interface Rotulo {
  id: string;
  lab_id: string;
  name: string;
  color: CorRotulo;
}

export interface Pessoa {
  id: string;
  full_name: string;
}

export interface Tarefa {
  id: string;
  /** Fase 2B (H3): nulo na atividade do laboratório (sem projeto). */
  project_id: string | null;
  plan_id: string | null;
  bucket_id: string;
  activity_id: string | null;
  title: string;
  notes: string | null;
  status: SituacaoTarefa;
  priority: PrioridadeTarefa;
  start_date: string | null;
  due_date: string | null;
  position: number;
  created_by: string;
  created_at: string;
  completed_at: string | null;
  responsaveis: Pessoa[];
  rotulos: string[];
  itens: { total: number; feitos: number };
  anexos: number;
  /** Caminho da primeira imagem anexada: a prévia do cartão. */
  imagem: string | null;
  comentarios: number;
}

// ------------------------------------------------------------ prazos

export type GrupoDePrazo =
  'ATRASADAS' | 'HOJE' | 'AMANHA' | 'ESTA_SEMANA' | 'PROXIMA_SEMANA' | 'FUTURO' | 'SEM_DATA';

export const GRUPOS_DE_PRAZO: readonly GrupoDePrazo[] = [
  'ATRASADAS',
  'HOJE',
  'AMANHA',
  'ESTA_SEMANA',
  'PROXIMA_SEMANA',
  'FUTURO',
  'SEM_DATA',
];
export const ROTULO_GRUPO_DE_PRAZO: Record<GrupoDePrazo, string> = {
  ATRASADAS: 'Atrasadas',
  HOJE: 'Hoje',
  AMANHA: 'Amanhã',
  ESTA_SEMANA: 'Esta semana',
  PROXIMA_SEMANA: 'Próxima semana',
  FUTURO: 'Mais adiante',
  SEM_DATA: 'Sem prazo',
};

const DIA_MS = 86_400_000;
function paraDia(iso: string): number {
  return Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
}
export function somarDiasIso(iso: string, dias: number): string {
  return new Date(paraDia(iso) + dias * DIA_MS).toISOString().slice(0, 10);
}
/** Domingo que fecha a semana (semana de segunda a domingo, como no calendário brasileiro). */
function fimDaSemana(iso: string): string {
  const diaDaSemana = new Date(paraDia(iso)).getUTCDay(); // 0 = domingo
  return somarDiasIso(iso, diaDaSemana === 0 ? 0 : 7 - diaDaSemana);
}

/** Em qual coluna de prazo a tarefa cai. Concluída não fica "atrasada". */
export function grupoDePrazo(t: Pick<Tarefa, 'due_date' | 'status'>, hoje: string): GrupoDePrazo {
  if (!t.due_date) return 'SEM_DATA';
  if (t.due_date < hoje) return t.status === 'CONCLUIDA' ? 'FUTURO' : 'ATRASADAS';
  if (t.due_date === hoje) return 'HOJE';
  if (t.due_date === somarDiasIso(hoje, 1)) return 'AMANHA';
  const domingo = fimDaSemana(hoje);
  if (t.due_date <= domingo) return 'ESTA_SEMANA';
  if (t.due_date <= somarDiasIso(domingo, 7)) return 'PROXIMA_SEMANA';
  return 'FUTURO';
}

/** Prazo que uma tarefa ganha ao ser solta numa coluna de prazo (arrastar = editar). */
export function prazoDoGrupo(grupo: GrupoDePrazo, hoje: string): string | null | undefined {
  switch (grupo) {
    case 'HOJE':
      return hoje;
    case 'AMANHA':
      return somarDiasIso(hoje, 1);
    case 'ESTA_SEMANA':
      return fimDaSemana(hoje);
    case 'PROXIMA_SEMANA':
      return somarDiasIso(fimDaSemana(hoje), 7);
    case 'SEM_DATA':
      return null;
    default:
      // Atrasadas e "mais adiante" não definem uma data: o prazo não muda.
      return undefined;
  }
}

export function atrasada(t: Pick<Tarefa, 'due_date' | 'status'>, hoje: string): boolean {
  return t.status !== 'CONCLUIDA' && t.due_date !== null && t.due_date < hoje;
}

// ------------------------------------------------------------ ordem

/** Posição entre duas vizinhas (null = ponta). Números fracionários, sem renumerar o resto. */
export function posicaoEntre(antes: number | null, depois: number | null): number {
  if (antes === null && depois === null) return 1;
  if (antes === null) return (depois as number) - 1;
  if (depois === null) return antes + 1;
  return (antes + depois) / 2;
}

export function ordenarTarefas<T extends Pick<Tarefa, 'position' | 'created_at'>>(lista: T[]): T[] {
  return [...lista].sort(
    (a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at),
  );
}

// ------------------------------------------------------------ agrupamento do quadro

export type Agrupamento = 'coluna' | 'situacao' | 'prazo';

export interface Grupo {
  id: string;
  titulo: string;
  tarefas: Tarefa[];
}

export function agrupar(
  tarefas: Tarefa[],
  modo: Agrupamento,
  colunas: Coluna[],
  hoje: string,
): Grupo[] {
  if (modo === 'situacao') {
    return SITUACOES.map((s) => ({
      id: s,
      titulo: ROTULO_SITUACAO[s],
      tarefas: ordenarTarefas(tarefas.filter((t) => t.status === s)),
    }));
  }
  if (modo === 'prazo') {
    return GRUPOS_DE_PRAZO.map((g) => ({
      id: g,
      titulo: ROTULO_GRUPO_DE_PRAZO[g],
      tarefas: [...tarefas.filter((t) => grupoDePrazo(t, hoje) === g)].sort((a, b) =>
        (a.due_date ?? '').localeCompare(b.due_date ?? ''),
      ),
    }));
  }
  return [...colunas]
    .sort((a, b) => a.position - b.position)
    .map((c) => ({
      id: c.id,
      titulo: c.name,
      tarefas: ordenarTarefas(tarefas.filter((t) => t.bucket_id === c.id)),
    }));
}

/**
 * O que muda numa tarefa solta no grupo de destino, em cada agrupamento.
 * Mover entre colunas reposiciona no fim; nos outros agrupamentos, a posição fica.
 */
export function mudancaAoMover(
  tarefa: Tarefa,
  modo: Agrupamento,
  destino: string,
  grupos: Grupo[],
  hoje: string,
): Partial<Pick<Tarefa, 'bucket_id' | 'position' | 'status' | 'due_date' | 'start_date'>> | null {
  if (modo === 'coluna') {
    if (destino === tarefa.bucket_id) return null;
    const alvo = grupos.find((g) => g.id === destino);
    const ultima = alvo?.tarefas.at(-1)?.position ?? null;
    return { bucket_id: destino, position: posicaoEntre(ultima, null) };
  }
  if (modo === 'situacao') {
    return destino === tarefa.status ? null : { status: destino as SituacaoTarefa };
  }
  const prazo = prazoDoGrupo(destino as GrupoDePrazo, hoje);
  if (prazo === undefined || prazo === tarefa.due_date) return null;
  // O prazo não pode ficar antes do início: o início acompanha.
  if (prazo !== null && tarefa.start_date && tarefa.start_date > prazo) {
    return { due_date: prazo, start_date: prazo };
  }
  return { due_date: prazo };
}

// ------------------------------------------------------------ filtros (na URL)

export interface Filtros {
  busca: string;
  responsavel: string | null;
  rotulo: string | null;
  prioridade: PrioridadeTarefa | null;
  soAtrasadas: boolean;
  esconderConcluidas: boolean;
}

export function lerFiltros(busca: URLSearchParams): Filtros {
  const prioridade = busca.get('prioridade');
  return {
    busca: busca.get('q') ?? '',
    responsavel: busca.get('pessoa'),
    rotulo: busca.get('rotulo'),
    prioridade: PRIORIDADES.includes(prioridade as PrioridadeTarefa)
      ? (prioridade as PrioridadeTarefa)
      : null,
    soAtrasadas: busca.get('atrasadas') === '1',
    esconderConcluidas: busca.get('concluidas') === '0',
  };
}

export function filtrar(tarefas: Tarefa[], f: Filtros, hoje: string): Tarefa[] {
  const termo = f.busca.trim().toLocaleLowerCase('pt-BR');
  return tarefas.filter(
    (t) =>
      (!termo ||
        t.title.toLocaleLowerCase('pt-BR').includes(termo) ||
        (t.notes ?? '').toLocaleLowerCase('pt-BR').includes(termo)) &&
      (!f.responsavel ||
        (f.responsavel === 'ninguem'
          ? t.responsaveis.length === 0
          : t.responsaveis.some((p) => p.id === f.responsavel))) &&
      (!f.rotulo || t.rotulos.includes(f.rotulo)) &&
      (!f.prioridade || t.priority === f.prioridade) &&
      (!f.soAtrasadas || atrasada(t, hoje)) &&
      (!f.esconderConcluidas || t.status !== 'CONCLUIDA'),
  );
}

export function quantosFiltros(f: Filtros): number {
  return [
    f.busca.trim() !== '',
    f.responsavel,
    f.rotulo,
    f.prioridade,
    f.soAtrasadas,
    f.esconderConcluidas,
  ].filter(Boolean).length;
}

// ------------------------------------------------------------ resumo

export interface LinhaDoResumo {
  id: string;
  nome: string;
  abertas: number;
  atrasadas: number;
  concluidas: number;
}

/** Contagem por situação e por responsável. "Sem responsável" vira uma linha própria. */
export function resumir(tarefas: Tarefa[], hoje: string) {
  const porSituacao = Object.fromEntries(
    SITUACOES.map((s) => [s, tarefas.filter((t) => t.status === s).length]),
  ) as Record<SituacaoTarefa, number>;
  const linhas = new Map<string, LinhaDoResumo>();
  const linha = (id: string, nome: string) => {
    if (!linhas.has(id)) linhas.set(id, { id, nome, abertas: 0, atrasadas: 0, concluidas: 0 });
    return linhas.get(id)!;
  };
  for (const t of tarefas) {
    const pessoas = t.responsaveis.length > 0 ? t.responsaveis : [{ id: 'ninguem', full_name: '' }];
    for (const p of pessoas) {
      const l = linha(p.id, p.id === 'ninguem' ? 'Sem responsável' : p.full_name);
      if (t.status === 'CONCLUIDA') l.concluidas += 1;
      else {
        l.abertas += 1;
        if (atrasada(t, hoje)) l.atrasadas += 1;
      }
    }
  }
  const pessoas = [...linhas.values()].sort(
    (a, b) =>
      Number(a.id === 'ninguem') - Number(b.id === 'ninguem') ||
      b.abertas - a.abertas ||
      a.nome.localeCompare(b.nome, 'pt-BR'),
  );
  const maiorCarga = Math.max(1, ...pessoas.map((p) => p.abertas));
  return {
    total: tarefas.length,
    porSituacao,
    atrasadas: tarefas.filter((t) => atrasada(t, hoje)).length,
    pessoas,
    maiorCarga,
  };
}

// ------------------------------------------------------------ planilha

function celula(valor: string): string {
  // Fórmula injetada numa planilha (=, +, -, @) vira texto.
  const seguro = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
  return /[";\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

/** CSV (separador ;, como o Excel em português espera), com BOM para os acentos. */
export function tarefasEmCsv(tarefas: Tarefa[], colunas: Coluna[], rotulos: Rotulo[]): string {
  const nomeColuna = new Map(colunas.map((c) => [c.id, c.name]));
  const nomeRotulo = new Map(rotulos.map((r) => [r.id, r.name]));
  const cabecalho = [
    'Título',
    'Coluna',
    'Situação',
    'Prioridade',
    'Responsáveis',
    'Início',
    'Prazo',
    'Rótulos',
    'Lista (feitos/total)',
    'Concluída em',
  ];
  const linhas = tarefas.map((t) =>
    [
      t.title,
      nomeColuna.get(t.bucket_id) ?? '',
      ROTULO_SITUACAO[t.status],
      ROTULO_PRIORIDADE[t.priority],
      t.responsaveis.map((p) => p.full_name).join(', '),
      t.start_date ?? '',
      t.due_date ?? '',
      t.rotulos.map((id) => nomeRotulo.get(id) ?? '').join(', '),
      t.itens.total ? `${t.itens.feitos}/${t.itens.total}` : '',
      t.completed_at ? t.completed_at.slice(0, 10) : '',
    ]
      .map(celula)
      .join(';'),
  );
  return `${String.fromCharCode(0xfeff)}${[cabecalho.join(';'), ...linhas].join('\r\n')}\r\n`;
}
