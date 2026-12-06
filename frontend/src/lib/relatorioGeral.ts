// Relatório geral do plano (Fase 2A, Bloco D): tipos da RPC plan_general_report e as contas da
// folha de resumo que não vêm prontas do banco. O planejado e o realizado vêm do motor Python
// (status_pesquisador, regras de aderência do motor), não de uma conta própria do front.
import type { ScholarshipAgency, ScholarshipModality, ScholarshipStatus } from './bolsas';

export interface AtividadeDoRelatorio {
  id: string;
  parent_id: string | null;
  title: string;
  level: 'MACRO' | 'ETAPA' | 'SUBETAPA' | 'MICRO';
  start_month: number;
  end_month: number;
  start_date: string | null;
  end_date: string | null;
  is_milestone: boolean;
  position: number;
  progresso_validado: number;
}

export interface RelatorioValidado {
  id: string;
  period_start: string;
  period_end: string;
  submitted_at: string;
  did_text: string;
  blocked_text: string | null;
  next_text: string | null;
  versao: number | null;
  atividades: { title: string; fora_do_plano: boolean; progresso: number | null }[];
  evidencias: {
    type: 'IMAGE' | 'EXTERNAL_LINK';
    storage_path: string | null;
    url: string | null;
    caption: string | null;
  }[];
  revisoes: {
    action: 'VALIDATE' | 'REQUEST_ADJUSTMENT' | 'FLAG_SCOPE';
    comment: string | null;
    created_at: string;
    reviewer: string;
  }[];
}

export interface DadosDoRelatorioGeral {
  gerado_em: string;
  ate: string;
  fuso: string;
  plano: {
    id: string;
    title: string;
    status: string;
    start_date: string | null;
    end_date: string | null;
    general_objective: string | null;
    grant_modality: ScholarshipModality | null;
    report_frequency: string | null;
    versao_atual: number | null;
    projeto: { code: string; title: string; lab: string };
    pesquisador: { full_name: string; academic_level: string | null };
  };
  orientadores: string[];
  contagem: {
    prazos_vencidos: number;
    validados: number;
    pendentes: number;
    em_ajuste: number;
    sem_envio: number;
  };
  atividades: AtividadeDoRelatorio[];
  bolsa: {
    agency: ScholarshipAgency;
    agency_detail: string | null;
    modality: ScholarshipModality;
    start_date: string;
    end_date: string;
    status: ScholarshipStatus;
    monthly_amount_cents: number | null;
  } | null;
  silencio_dias: number;
  pct_fora: number;
  relatorios: RelatorioValidado[];
}

/** Atividades sem filhas: as que recebem relatório e entram nas contagens. */
function folhasDe(atividades: AtividadeDoRelatorio[]): AtividadeDoRelatorio[] {
  const pais = new Set(atividades.map((a) => a.parent_id).filter(Boolean));
  return atividades.filter((a) => !pais.has(a.id));
}

/** Fim da atividade: a data, ou o fim do mês final da vigência quando só há meses. */
function fimDa(a: AtividadeDoRelatorio, inicioVigencia: string | null): string | null {
  if (a.end_date) return a.end_date;
  if (!inicioVigencia) return null;
  const ano = Number(inicioVigencia.slice(0, 4));
  const mes = Number(inicioVigencia.slice(5, 7)) - 1;
  return new Date(Date.UTC(ano, mes + a.end_month, 0)).toISOString().slice(0, 10);
}

export interface ResumoDasAtividades {
  total: number;
  concluidas: number;
  atrasadas: AtividadeDoRelatorio[];
  marcos: number;
  marcosCumpridos: AtividadeDoRelatorio[];
}

/**
 * Concluída: folha com 100% validado. Atrasada: folha que já devia ter terminado até a data
 * do relatório e não chegou a 100%. Marco cumprido: marco com 100% validado.
 */
export function resumirAtividades(dados: DadosDoRelatorioGeral): ResumoDasAtividades {
  const folhas = folhasDe(dados.atividades);
  const inicio = dados.plano.start_date;
  return {
    total: folhas.length,
    concluidas: folhas.filter((a) => a.progresso_validado >= 100).length,
    atrasadas: folhas.filter((a) => {
      const fim = fimDa(a, inicio);
      return fim !== null && fim < dados.ate && a.progresso_validado < 100;
    }),
    marcos: dados.atividades.filter((a) => a.is_milestone).length,
    marcosCumpridos: dados.atividades.filter((a) => a.is_milestone && a.progresso_validado >= 100),
  };
}

/** Meses de calendário da vigência (mesma conta do motor e do banco). */
export function mesesDaVigencia(inicio: string | null, fim: string | null): number | null {
  if (!inicio || !fim || fim < inicio) return null;
  return (
    (Number(fim.slice(0, 4)) - Number(inicio.slice(0, 4))) * 12 +
    Number(fim.slice(5, 7)) -
    Number(inicio.slice(5, 7)) +
    1
  );
}

/** Entrada de status_pesquisador do motor a partir dos dados do relatório. */
export function entradaDoMotor(dados: DadosDoRelatorioGeral) {
  const total = mesesDaVigencia(dados.plano.start_date, dados.plano.end_date);
  if (!dados.plano.start_date || total === null || dados.atividades.length === 0) return null;
  const fim =
    dados.plano.end_date && dados.ate > dados.plano.end_date ? dados.plano.end_date : dados.ate;
  return {
    inicio: dados.plano.start_date,
    hoje: fim,
    total_meses: total,
    atividades: dados.atividades.map((a) => ({
      id: a.id,
      parent_id: a.parent_id,
      start_month: a.start_month,
      end_month: Math.min(a.end_month, total),
      progresso_validado: a.progresso_validado,
    })),
    silencio: Math.max(0, dados.silencio_dias),
    pct_fora: dados.pct_fora,
  };
}

/** Desvio em pontos percentuais, com sinal: "+4,0 p.p." ou "−12,5 p.p.". */
export function formatarPontos(gap: number): string {
  const sinal = gap > 0 ? '+' : gap < 0 ? '−' : '';
  return `${sinal}${Math.abs(gap).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} p.p.`;
}

/** Cronograma na ordem da árvore (pai antes das filhas), com a profundidade de cada linha. */
export function emOrdemDeArvore(
  atividades: AtividadeDoRelatorio[],
): { atividade: AtividadeDoRelatorio; profundidade: number }[] {
  const ids = new Set(atividades.map((a) => a.id));
  const filhas = new Map<string | null, AtividadeDoRelatorio[]>();
  for (const a of atividades) {
    const pai = a.parent_id && ids.has(a.parent_id) ? a.parent_id : null;
    filhas.set(pai, [...(filhas.get(pai) ?? []), a]);
  }
  for (const lista of filhas.values()) lista.sort((x, y) => x.position - y.position);
  const saida: { atividade: AtividadeDoRelatorio; profundidade: number }[] = [];
  const visitar = (pai: string | null, profundidade: number) => {
    for (const a of filhas.get(pai) ?? []) {
      saida.push({ atividade: a, profundidade });
      visitar(a.id, profundidade + 1);
    }
  };
  visitar(null, 0);
  return saida;
}

/** "2026-09-01" → "01/09/2026" (data pura, sem fuso). */
export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return '—';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}
