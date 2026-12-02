import type { ReportSlotRow, ReportStatus, ReviewAction } from '../../types/domain';

export type SituacaoPrazo =
  'futuro' | 'aberto' | 'atrasado' | 'enviado' | 'ajuste' | 'desvio' | 'validado';

export interface SituacaoMeta {
  label: string;
  icon: string;
  classes: string;
}

export const SITUACAO_META: Record<SituacaoPrazo, SituacaoMeta> = {
  futuro: {
    label: 'Ainda não começou',
    icon: '○',
    classes: 'bg-slate-100 text-slate-700',
  },
  aberto: {
    label: 'Em aberto',
    icon: '◌',
    classes: 'bg-accent-soft text-accent-dark',
  },
  atrasado: {
    label: 'Atrasado',
    icon: '×',
    classes: 'bg-[#C2410C] text-white',
  },
  enviado: {
    label: 'Aguardando revisão',
    icon: '•',
    classes: 'bg-accent-soft text-accent-dark',
  },
  ajuste: {
    label: 'Ajuste pedido',
    icon: '!',
    classes: 'bg-[#FCD34D] text-[#78350F]',
  },
  desvio: {
    label: 'Desvio de escopo',
    icon: '▲',
    classes: 'bg-late-soft text-late-ink',
  },
  validado: {
    label: 'Validado',
    icon: '✓',
    classes: 'bg-[#1E3A8A] text-white',
  },
};

export const REVIEW_ACTION_LABEL: Record<ReviewAction, string> = {
  VALIDATE: 'Validado',
  REQUEST_ADJUSTMENT: 'Ajuste pedido',
  FLAG_SCOPE: 'Desvio de escopo sinalizado',
};

export function hojeIsoLocal(agora: Date = new Date(), timeZone?: string): string {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(agora);
      const ano = parts.find((p) => p.type === 'year')?.value;
      const mes = parts.find((p) => p.type === 'month')?.value;
      const dia = parts.find((p) => p.type === 'day')?.value;
      if (ano && mes && dia) return `${ano}-${mes}-${dia}`;
    } catch {
      // Fallback para o fuso do navegador se o fuso informado não for reconhecido.
    }
  }
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export interface SlotParaSituacao {
  period_start: string;
  due_date: string;
  report_status: ReportStatus | null;
}

/**
 * Classifica um prazo em uma das 7 situações visuais da Fase 1B.
 * Fronteira: quando due_date === hoje e não há relatório, o prazo ainda está "aberto".
 */
export function situacaoDoPrazo(
  slot: SlotParaSituacao,
  hoje: string = hojeIsoLocal(),
): SituacaoPrazo {
  if (slot.report_status === 'VALIDATED') return 'validado';
  if (slot.report_status === 'SCOPE_ALERT') return 'desvio';
  if (slot.report_status === 'NEEDS_ADJUSTMENT') return 'ajuste';
  if (slot.report_status === 'SUBMITTED') return 'enviado';

  if (slot.period_start > hoje) return 'futuro';
  if (slot.due_date < hoje) return 'atrasado';
  return 'aberto';
}

export interface AtividadeCronogramaBasica {
  id: string;
  start_month: number;
  end_month: number;
}

function parseAnoMes(iso: string): { ano: number; mes: number } | null {
  const partes = iso.split('-');
  if (partes.length < 2) return null;
  const ano = Number(partes[0]);
  const mes = Number(partes[1]);
  if (!Number.isInteger(ano) || !Number.isInteger(mes)) return null;
  return { ano, mes };
}

/**
 * Devolve as atividades do cronograma cujo intervalo de meses [start_month, end_month]
 * intercepta o período [periodStart, periodEnd] contado a partir de inicioPlano.
 */
export function atividadesDoPeriodo<T extends AtividadeCronogramaBasica>(
  atividades: readonly T[],
  inicioPlano: string,
  periodStart: string,
  periodEnd: string,
): T[] {
  const base = parseAnoMes(inicioPlano);
  const ini = parseAnoMes(periodStart);
  const fim = parseAnoMes(periodEnd);
  if (!base || !ini || !fim) return [];

  const mesInicio = (ini.ano - base.ano) * 12 + (ini.mes - base.mes) + 1;
  const mesFim = (fim.ano - base.ano) * 12 + (fim.mes - base.mes) + 1;

  return atividades.filter((a) => a.start_month <= mesFim && a.end_month >= mesInicio);
}

/**
 * Escolhe o prazo em destaque para o cartão "Relatório da vez" do pesquisador:
 * primeiro um relatório devolvido para ajuste ou o prazo sem envio mais antigo já iniciado;
 * se todos os iniciados estiverem enviados/validados, devolve o próximo prazo futuro.
 */
export function escolherPrazoDaVez(
  slots: readonly ReportSlotRow[],
  hoje: string = hojeIsoLocal(),
): ReportSlotRow | null {
  const ordenados = [...slots].sort((a, b) => a.period_start.localeCompare(b.period_start));

  const pendente = ordenados.find((s) => {
    const sit = situacaoDoPrazo(s, hoje);
    return sit === 'atrasado' || sit === 'aberto' || sit === 'ajuste';
  });
  if (pendente) return pendente;

  const proximo = ordenados.find((s) => situacaoDoPrazo(s, hoje) === 'futuro');
  return proximo ?? null;
}

export function formatarDataBr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const somenteData = iso.slice(0, 10);
  const partes = somenteData.split('-');
  if (partes.length !== 3) return iso;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

export function diasDesde(isoTimestamp: string, agora: Date = new Date()): number {
  const enviado = new Date(isoTimestamp);
  if (Number.isNaN(enviado.getTime())) return 0;
  const diffMs = agora.getTime() - enviado.getTime();
  return Math.max(0, Math.floor(diffMs / 86_400_000));
}

export function enviadoComAtraso(
  submittedAt: string | null | undefined,
  dueDate: string | null | undefined,
  timeZone?: string,
): boolean {
  if (!submittedAt || !dueDate) return false;
  // submitted_at vem em UTC: compara a data no fuso do laboratório (ou do navegador por padrão).
  const enviado = new Date(submittedAt);
  if (Number.isNaN(enviado.getTime())) return false;
  return hojeIsoLocal(enviado, timeZone) > dueDate.slice(0, 10);
}

export function formatarTamanhoKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return kb >= 100 ? `${Math.round(kb)} KB` : `${kb.toFixed(1).replace('.', ',')} KB`;
}
