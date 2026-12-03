// Lógica da GradeDePrazos (sem React), testada no T-UI-04.

import { situacaoDoPrazo, type SituacaoPrazo } from '../features/reports/reportUtils';
import { formatarPeriodoFalado } from '../lib/formatos';
import type { ReportStatus } from '../types/domain';
import { STATUS_PRAZO, type Situacao } from './status';

export interface PrazoGrade {
  slot_id: string;
  period_start: string;
  period_end: string;
  due_date: string;
  report_status: ReportStatus | null;
}

export interface CelulaGrade {
  prazo: PrazoGrade;
  situacao: Situacao;
  /** "Prazo 10 a 16 de nov.: validado" */
  nome: string;
  /** Índice cronológico. */
  indice: number;
  coluna: number;
  linha: number;
}

export interface ColunaMes {
  chave: string; // AAAA-MM
  rotulo: string; // "nov"
  ano: number;
  celulas: CelulaGrade[];
}

const MESES_CURTOS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

/** Situação visual de um prazo; só o primeiro "em aberto" vira "a vez". */
function situacaoNaGrade(s: SituacaoPrazo): Situacao {
  return STATUS_PRAZO[s].situacao;
}

export function montarGrade(prazos: readonly PrazoGrade[], hoje: string): ColunaMes[] {
  const ordenados = [...prazos].sort((a, b) => a.due_date.localeCompare(b.due_date));
  const colunas: ColunaMes[] = [];
  let vezUsada = false;
  ordenados.forEach((prazo, indice) => {
    const chave = prazo.due_date.slice(0, 7);
    let col = colunas[colunas.length - 1];
    if (!col || col.chave !== chave) {
      const [ano, mes] = chave.split('-').map(Number) as [number, number];
      col = { chave, rotulo: MESES_CURTOS[mes - 1] ?? '', ano, celulas: [] };
      colunas.push(col);
    }
    let situacao = situacaoNaGrade(situacaoDoPrazo(prazo, hoje));
    if (situacao === 'vez') {
      if (vezUsada) situacao = 'futuro';
      vezUsada = true;
    }
    const rotulo = situacao === 'vez' ? 'em aberto, é a vez' : rotuloMinusculo(situacao);
    col.celulas.push({
      prazo,
      situacao,
      nome: `Prazo ${formatarPeriodoFalado(prazo.period_start, prazo.period_end)}: ${rotulo}`,
      indice,
      coluna: colunas.length - 1,
      linha: col.celulas.length,
    });
  });
  return colunas;
}

function rotuloMinusculo(s: Situacao): string {
  return {
    validado: 'validado',
    aguardando: 'aguardando revisão',
    ajuste: 'ajuste pedido',
    atrasado: 'atrasado',
    desvio: 'desvio de escopo',
    vez: 'em aberto',
    futuro: 'futuro',
    neutro: 'sem situação',
  }[s];
}

const ORDEM_RESUMO: Situacao[] = [
  'validado',
  'aguardando',
  'ajuste',
  'desvio',
  'atrasado',
  'vez',
  'futuro',
];

const PLURAL: Record<Situacao, [string, string]> = {
  validado: ['validado', 'validados'],
  aguardando: ['aguardando', 'aguardando'],
  ajuste: ['ajuste pedido', 'ajustes pedidos'],
  desvio: ['desvio de escopo', 'desvios de escopo'],
  atrasado: ['atrasado', 'atrasados'],
  vez: ['em aberto', 'em aberto'],
  futuro: ['futuro', 'futuros'],
  neutro: ['sem situação', 'sem situação'],
};

export function contarSituacoes(colunas: ColunaMes[]): Record<Situacao, number> {
  const contagem = Object.fromEntries(ORDEM_RESUMO.map((s) => [s, 0])) as Record<Situacao, number>;
  contagem.neutro = 0;
  for (const c of colunas) for (const cel of c.celulas) contagem[cel.situacao] += 1;
  return contagem;
}

/** "18 validados · 1 aguardando · 1 atrasado · 6 futuros" */
export function resumoDaGrade(colunas: ColunaMes[]): string {
  const contagem = contarSituacoes(colunas);
  return ORDEM_RESUMO.filter((s) => contagem[s] > 0)
    .map((s) => `${contagem[s]} ${PLURAL[s][contagem[s] === 1 ? 0 : 1]}`)
    .join(' · ');
}

/** Próxima célula pelo teclado: ↑/↓ cronológico; ←/→ mês vizinho na mesma linha. */
export function moverFoco(
  colunas: ColunaMes[],
  atual: CelulaGrade,
  tecla: string,
): CelulaGrade | null {
  const todas = colunas.flatMap((c) => c.celulas);
  switch (tecla) {
    case 'ArrowDown':
      return todas[atual.indice + 1] ?? null;
    case 'ArrowUp':
      return todas[atual.indice - 1] ?? null;
    case 'ArrowRight':
    case 'ArrowLeft': {
      const destino = colunas[atual.coluna + (tecla === 'ArrowRight' ? 1 : -1)];
      if (!destino || destino.celulas.length === 0) return null;
      return destino.celulas[Math.min(atual.linha, destino.celulas.length - 1)] ?? null;
    }
    case 'Home':
      return todas[0] ?? null;
    case 'End':
      return todas[todas.length - 1] ?? null;
    default:
      return null;
  }
}

/** Célula que entra na ordem do Tab: a vez; senão o último prazo já começado; senão o primeiro. */
export function celulaInicial(colunas: ColunaMes[], hoje: string): CelulaGrade | null {
  const todas = colunas.flatMap((c) => c.celulas);
  return (
    todas.find((c) => c.situacao === 'vez') ??
    [...todas].reverse().find((c) => c.prazo.period_start <= hoje) ??
    todas[0] ??
    null
  );
}
