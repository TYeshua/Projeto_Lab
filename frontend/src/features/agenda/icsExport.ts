import { montarCalendario } from '../../../../supabase/functions/_shared/ics.ts';
import type {
  AgendaEventKind,
  AgendaItemRow,
  AnnouncementSeverity,
  DemandPriority,
  DemandStatus,
} from '../../types/domain';

export const EVENT_KIND_LABEL: Record<AgendaEventKind, string> = {
  MEETING: 'Reunião',
  PRESENTATION: 'Apresentação',
  SEMINAR: 'Seminário / Banca',
  DEADLINE: 'Marco / Entrega',
  OTHER: 'Compromisso',
};

export const DEMAND_STATUS_LABEL: Record<DemandStatus, string> = {
  OPEN: 'Aberta',
  IN_PROGRESS: 'Em andamento',
  DONE: 'Concluída',
  CANCELLED: 'Cancelada',
};

export const DEMAND_PRIORITY_LABEL: Record<DemandPriority, string> = {
  NORMAL: 'Normal',
  HIGH: 'Alta',
  URGENT: 'Urgente',
};

export const ANNOUNCEMENT_SEVERITY_LABEL: Record<AnnouncementSeverity, string> = {
  INFO: 'Informativo',
  IMPORTANT: 'Importante',
  URGENT: 'Urgente',
};

const MESES_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

export function rotuloMesAno(ano: number, mesZeroBased: number): string {
  const nome = MESES_PT[mesZeroBased] ?? '';
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${ano}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isoData(ano: number, mesZeroBased: number, dia: number): string {
  return `${ano}-${pad2(mesZeroBased + 1)}-${pad2(dia)}`;
}

export function intervaloDoMes(ano: number, mesZeroBased: number): { de: string; ate: string } {
  const ultimoDia = new Date(Date.UTC(ano, mesZeroBased + 1, 0)).getUTCDate();
  return {
    de: isoData(ano, mesZeroBased, 1),
    ate: isoData(ano, mesZeroBased, ultimoDia),
  };
}

export interface DiaDoCalendario {
  iso: string;
  dia: number;
  noMes: boolean;
}

/** Gera exatamente 35 ou 42 células (Dom a Sáb) cobrindo o mês inteiro. */
export function diasDoCalendario(ano: number, mesZeroBased: number): DiaDoCalendario[] {
  const primeiro = new Date(Date.UTC(ano, mesZeroBased, 1));
  const ultimoDia = new Date(Date.UTC(ano, mesZeroBased + 1, 0)).getUTCDate();
  const diaSemanaInicio = primeiro.getUTCDay(); // 0 = domingo
  const celulas: DiaDoCalendario[] = [];

  for (let i = diaSemanaInicio - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(ano, mesZeroBased, -i));
    celulas.push({
      iso: d.toISOString().slice(0, 10),
      dia: d.getUTCDate(),
      noMes: false,
    });
  }
  for (let dia = 1; dia <= ultimoDia; dia++) {
    celulas.push({
      iso: isoData(ano, mesZeroBased, dia),
      dia,
      noMes: true,
    });
  }
  const resto = celulas.length % 7;
  if (resto > 0) {
    const faltam = 7 - resto;
    for (let i = 1; i <= faltam; i++) {
      const d = new Date(Date.UTC(ano, mesZeroBased + 1, i));
      celulas.push({
        iso: d.toISOString().slice(0, 10),
        dia: d.getUTCDate(),
        noMes: false,
      });
    }
  }
  return celulas;
}

export function formatarHorarioNoFuso(iso: string | null, fuso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: fuso || 'America/Belem',
  }).format(d);
}

/**
 * Monta um arquivo iCalendar (.ics) de um item. Usa o MESMO gerador do feed assinado (Edge
 * Function agenda-ics): o bloco VEVENT do arquivo baixado e o do feed são iguais (paridade).
 * No evento entram só título, horário, local, link da chamada e laboratório.
 */
export function montarArquivoIcs(item: AgendaItemRow, agora: Date = new Date()): string {
  return montarCalendario([item], agora);
}

export function baixarArquivoIcs(item: AgendaItemRow): void {
  const conteudo = montarArquivoIcs(item);
  const blob = new Blob([conteudo], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = item.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  link.href = url;
  link.download = `${slug || 'compromisso'}-${item.agenda_date}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
