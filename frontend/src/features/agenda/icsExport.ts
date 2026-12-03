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

function escaparIcs(texto: string): string {
  return texto
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatarUtcIcs(iso: string): string {
  const d = new Date(iso);
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function proximoDiaIso(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/** Monta um arquivo iCalendar (.ics) compatível com Google Calendar, Outlook e Apple Calendar. */
export function montarArquivoIcs(item: AgendaItemRow): string {
  const dtStamp = formatarUtcIcs(new Date().toISOString());
  const uid = `${item.item_type.toLowerCase()}-${item.item_id}@lab-manager`;
  const linhas: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//lab-manager//Agenda//PT-BR',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `SUMMARY:${escaparIcs(item.title)}`,
  ];

  if (item.starts_at) {
    linhas.push(`DTSTART:${formatarUtcIcs(item.starts_at)}`);
    const fim = item.ends_at ?? new Date(Date.parse(item.starts_at) + 60 * 60 * 1000).toISOString();
    linhas.push(`DTEND:${formatarUtcIcs(fim)}`);
  } else {
    const dataCompacta = item.agenda_date.replace(/-/g, '');
    linhas.push(`DTSTART;VALUE=DATE:${dataCompacta}`);
    linhas.push(`DTEND;VALUE=DATE:${proximoDiaIso(item.agenda_date)}`);
  }

  const detalhes: string[] = [];
  if (item.description) detalhes.push(item.description);
  detalhes.push(item.project_code ? `${item.lab_name} · ${item.project_code}` : item.lab_name);
  if (item.people.length > 0) {
    detalhes.push(`Participantes/Encarregados: ${item.people.map((p) => p.full_name).join(', ')}`);
  }
  if (item.meeting_url) {
    detalhes.push(`Link: ${item.meeting_url}`);
  }
  linhas.push(`DESCRIPTION:${escaparIcs(detalhes.join('\n'))}`);
  if (item.location) linhas.push(`LOCATION:${escaparIcs(item.location)}`);
  if (item.meeting_url) linhas.push(`URL:${item.meeting_url}`);

  linhas.push('END:VEVENT', 'END:VCALENDAR');
  return `${linhas.join('\r\n')}\r\n`;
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
