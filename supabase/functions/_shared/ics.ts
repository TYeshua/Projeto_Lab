// Gerador iCalendar (RFC 5545) do lab-manager, usado pelo servidor (Edge Function agenda-ics)
// e pelo navegador (frontend/src/features/agenda/icsExport.ts). Um só módulo, sem dependências:
// o bloco VEVENT do feed assinado e o do arquivo baixado no app são iguais por construção.
//
// Privacidade: no evento entram só o título, o horário, o local, o link da chamada e o
// laboratório. Nada de descrição livre, participantes ou dados de plano e relatório.

export interface ItemIcs {
  item_id: string;
  item_type: string;
  agenda_date: string;
  starts_at: string | null;
  ends_at: string | null;
  title: string;
  lab_name: string;
  project_code?: string | null;
  location?: string | null;
  meeting_url?: string | null;
  updated_at?: string | null;
  cancelled?: boolean | null;
}

/** Escapa texto de propriedade: barra invertida, ponto e vírgula, vírgula e quebras de linha. */
export function escaparTexto(texto: string): string {
  return texto
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

const codificador = new TextEncoder();

/**
 * Dobra a linha em partes de no máximo 75 octetos (a continuação começa com um espaço, que
 * conta no limite). Nunca corta um caractere UTF-8 no meio.
 */
export function dobrarLinha(linha: string): string {
  if (codificador.encode(linha).length <= 75) return linha;
  const partes: string[] = [];
  let atual = '';
  let octetos = 0;
  let limite = 75;
  for (const ch of linha) {
    const tamanho = codificador.encode(ch).length;
    if (octetos + tamanho > limite) {
      partes.push(atual);
      atual = '';
      octetos = 0;
      limite = 74; // a linha de continuação começa com um espaço
    }
    atual += ch;
    octetos += tamanho;
  }
  partes.push(atual);
  return partes.join('\r\n ');
}

/** "2026-12-06T13:00:00.000Z" → "20261206T130000Z". */
export function formatarUtc(instante: string | Date): string {
  const d = typeof instante === 'string' ? new Date(instante) : instante;
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function diaSeguinte(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

const BASE_SEQUENCIA = Date.UTC(2026, 0, 1);

/** SEQUENCE: minutos desde 01/01/2026 até a última mudança do item (sobe quando muda). */
export function sequencia(atualizadoEm: string | null | undefined): number {
  if (!atualizadoEm) return 0;
  const ms = Date.parse(atualizadoEm);
  if (Number.isNaN(ms)) return 0;
  return Math.max(0, Math.floor((ms - BASE_SEQUENCIA) / 60_000));
}

/** Linhas do VEVENT (sem dobra), na ordem fixa usada pelos dois lados. */
export function linhasDoEvento(item: ItemIcs, agora: Date): string[] {
  const linhas = [
    'BEGIN:VEVENT',
    `UID:${item.item_type.toLowerCase()}-${item.item_id}@lab-manager`,
    `DTSTAMP:${formatarUtc(agora)}`,
    `SEQUENCE:${sequencia(item.updated_at)}`,
    `SUMMARY:${escaparTexto(item.title)}`,
  ];
  if (item.starts_at) {
    linhas.push(`DTSTART:${formatarUtc(item.starts_at)}`);
    const fim = item.ends_at ?? new Date(Date.parse(item.starts_at) + 60 * 60 * 1000).toISOString();
    linhas.push(`DTEND:${formatarUtc(fim)}`);
  } else {
    linhas.push(`DTSTART;VALUE=DATE:${item.agenda_date.replace(/-/g, '')}`);
    linhas.push(`DTEND;VALUE=DATE:${diaSeguinte(item.agenda_date)}`);
  }
  const detalhes = [item.title];
  if (item.location) detalhes.push(`Local: ${item.location}`);
  if (item.meeting_url) detalhes.push(`Chamada: ${item.meeting_url}`);
  detalhes.push(item.project_code ? `${item.lab_name} · ${item.project_code}` : item.lab_name);
  linhas.push(`DESCRIPTION:${escaparTexto(detalhes.join('\n'))}`);
  if (item.location) linhas.push(`LOCATION:${escaparTexto(item.location)}`);
  if (item.meeting_url) linhas.push(`URL:${item.meeting_url}`);
  linhas.push(`STATUS:${item.cancelled ? 'CANCELLED' : 'CONFIRMED'}`);
  linhas.push('END:VEVENT');
  return linhas;
}

/** O bloco VEVENT pronto (dobrado, CRLF). É o que os dois lados precisam produzir igual. */
export function blocoDoEvento(item: ItemIcs, agora: Date): string {
  return linhasDoEvento(item, agora).map(dobrarLinha).join('\r\n');
}

/** O arquivo .ics inteiro, com um ou mais eventos. */
export function montarCalendario(
  itens: ItemIcs[],
  agora: Date,
  nomeDoCalendario?: string,
): string {
  const cabecalho = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//lab-manager//Agenda//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  if (nomeDoCalendario) cabecalho.push(`X-WR-CALNAME:${escaparTexto(nomeDoCalendario)}`);
  const linhas = [
    ...cabecalho.map(dobrarLinha),
    ...itens.map((i) => blocoDoEvento(i, agora)),
    'END:VCALENDAR',
  ];
  return `${linhas.join('\r\n')}\r\n`;
}
