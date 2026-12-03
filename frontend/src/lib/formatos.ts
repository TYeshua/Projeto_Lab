// Formatos únicos de datas, números, durações e fusos (Fase 1D, seção 4.6).
// Datas: "12 nov." no ano corrente e "12 nov. 2026" em outro ano; períodos "10–16 nov.".
// Tudo é calculado no fuso do laboratório quando ele é informado.

import { BRAZIL_TIMEZONES } from './academicLevel';

const MESES = [
  'jan.',
  'fev.',
  'mar.',
  'abr.',
  'mai.',
  'jun.',
  'jul.',
  'ago.',
  'set.',
  'out.',
  'nov.',
  'dez.',
];
const MESES_EXTENSO = [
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

const FUSO_PADRAO = 'America/Belem';
/** Sinal de menos tipográfico (U+2212), usado em "UTC−3". */
const MENOS = '−';

interface Partes {
  ano: number;
  mes: number; // 1..12
  dia: number;
  hora: number;
  minuto: number;
}

const formatadores = new Map<string, Intl.DateTimeFormat>();
function formatadorPartes(timeZone: string): Intl.DateTimeFormat {
  let f = formatadores.get(timeZone);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
    } catch {
      f = formatadorPartes(FUSO_PADRAO);
    }
    formatadores.set(timeZone, f);
  }
  return f;
}

/** "AAAA-MM-DD" sem horário é uma data de calendário; com horário, um instante. */
function ehSoData(valor: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(valor);
}

function partes(valor: string | Date, timeZone: string = FUSO_PADRAO): Partes | null {
  if (typeof valor === 'string' && ehSoData(valor)) {
    const [ano, mes, dia] = valor.split('-').map(Number) as [number, number, number];
    return { ano, mes, dia, hora: 0, minuto: 0 };
  }
  const data = typeof valor === 'string' ? new Date(valor) : valor;
  if (Number.isNaN(data.getTime())) return null;
  const p = formatadorPartes(timeZone).formatToParts(data);
  const v = (tipo: string) => Number(p.find((x) => x.type === tipo)?.value ?? 0);
  return { ano: v('year'), mes: v('month'), dia: v('day'), hora: v('hour'), minuto: v('minute') };
}

const dois = (n: number) => String(n).padStart(2, '0');

/** Data de hoje (AAAA-MM-DD) no fuso informado. */
export function hojeNoFuso(agora: Date = new Date(), timeZone: string = FUSO_PADRAO): string {
  const p = partes(agora, timeZone);
  if (!p) return agora.toISOString().slice(0, 10);
  return `${p.ano}-${dois(p.mes)}-${dois(p.dia)}`;
}

/** Data ISO (AAAA-MM-DD) de um instante no fuso informado. */
export function dataIsoNoFuso(valor: string | Date, timeZone: string = FUSO_PADRAO): string {
  const p = partes(valor, timeZone);
  if (!p) return '';
  return `${p.ano}-${dois(p.mes)}-${dois(p.dia)}`;
}

export interface OpcoesData {
  timeZone?: string;
  agora?: Date;
}

/** "12 nov." no ano corrente; "12 nov. 2026" em outro ano. */
export function formatarData(
  valor: string | Date | null | undefined,
  { timeZone = FUSO_PADRAO, agora = new Date() }: OpcoesData = {},
): string {
  if (!valor) return '—';
  const p = partes(valor, timeZone);
  if (!p) return '—';
  const anoAtual = partes(agora, timeZone)?.ano;
  const base = `${p.dia} ${MESES[p.mes - 1]}`;
  return p.ano === anoAtual ? base : `${base} ${p.ano}`;
}

/** "12 nov., 14:32" (ano incluído quando não é o corrente). */
export function formatarDataHora(
  valor: string | Date | null | undefined,
  opcoes: OpcoesData = {},
): string {
  if (!valor) return '—';
  const p = partes(valor, opcoes.timeZone);
  if (!p) return '—';
  return `${formatarData(valor, opcoes)}, ${formatarHora(valor, opcoes.timeZone)}`;
}

/** "14:32" no fuso informado. */
export function formatarHora(valor: string | Date, timeZone: string = FUSO_PADRAO): string {
  const p = partes(valor, timeZone);
  if (!p) return '—';
  return `${dois(p.hora)}:${dois(p.minuto)}`;
}

/** Data completa por extenso, para `title` e leitores de tela: "12 de novembro de 2026". */
export function formatarDataExtensa(
  valor: string | Date | null | undefined,
  timeZone: string = FUSO_PADRAO,
): string {
  if (!valor) return '';
  const p = partes(valor, timeZone);
  if (!p) return '';
  return `${p.dia} de ${MESES_EXTENSO[p.mes - 1]} de ${p.ano}`;
}

/**
 * Período compacto: "10–16 nov.", "28 nov.–4 dez." e, fora do ano corrente,
 * "29 dez. 2026–4 jan. 2027".
 */
export function formatarPeriodo(
  inicio: string,
  fim: string,
  { agora = new Date() }: { agora?: Date } = {},
): string {
  const a = partes(inicio);
  const b = partes(fim);
  if (!a || !b) return '—';
  const anoAtual = partes(agora)?.ano;
  const mostrarAno = a.ano !== anoAtual || b.ano !== anoAtual;
  if (a.ano === b.ano && a.mes === b.mes) {
    return `${a.dia}–${b.dia} ${MESES[b.mes - 1]}${mostrarAno ? ` ${b.ano}` : ''}`;
  }
  if (a.ano === b.ano) {
    return `${a.dia} ${MESES[a.mes - 1]}–${b.dia} ${MESES[b.mes - 1]}${mostrarAno ? ` ${b.ano}` : ''}`;
  }
  return `${a.dia} ${MESES[a.mes - 1]} ${a.ano}–${b.dia} ${MESES[b.mes - 1]} ${b.ano}`;
}

/** Período para nomes acessíveis: "10 a 16 de nov.", "28 de nov. a 4 de dez.". */
export function formatarPeriodoFalado(inicio: string, fim: string): string {
  const a = partes(inicio);
  const b = partes(fim);
  if (!a || !b) return '';
  if (a.ano === b.ano && a.mes === b.mes) return `${a.dia} a ${b.dia} de ${MESES[b.mes - 1]}`;
  return `${a.dia} de ${MESES[a.mes - 1]} a ${b.dia} de ${MESES[b.mes - 1]}`;
}

/**
 * Data relativa: "agora", "há 5 min", "há 2 h", "ontem", "há 3 dias", "em 2 dias".
 * Use sempre dentro de <time datetime> com a data completa no title (componente DataRelativa).
 */
export function formatarRelativo(valor: string | Date, agora: Date = new Date()): string {
  const data = typeof valor === 'string' ? new Date(valor) : valor;
  if (Number.isNaN(data.getTime())) return '—';
  const diffMs = agora.getTime() - data.getTime();
  const futuro = diffMs < 0;
  const abs = Math.abs(diffMs);
  const min = Math.floor(abs / 60_000);
  const horas = Math.floor(abs / 3_600_000);
  const dias = Math.floor(abs / 86_400_000);
  if (min < 1) return 'agora';
  if (min < 60) return futuro ? `em ${min} min` : `há ${min} min`;
  if (horas < 24) return futuro ? `em ${horas} h` : `há ${horas} h`;
  if (dias === 1) return futuro ? 'amanhã' : 'ontem';
  return futuro ? `em ${dias} dias` : `há ${dias} dias`;
}

/** Dias inteiros desde um instante (0 quando é no futuro). */
export function diasDesde(valor: string, agora: Date = new Date()): number {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return 0;
  return Math.max(0, Math.floor((agora.getTime() - data.getTime()) / 86_400_000));
}

const numeroInteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const numeroDecimal = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Número em pt-BR: 1.240; com casas: 742,8. */
export function formatarNumero(valor: number | null | undefined, casas: 0 | 1 = 0): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
  return (casas === 1 ? numeroDecimal : numeroInteiro).format(valor);
}

/** Percentual a partir de 0–100: "70%", "72,5%". */
export function formatarPercentual(valor: number | null | undefined, casas: 0 | 1 = 0): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
  return `${formatarNumero(valor, casas)}%`;
}

/** Duração: "45 s", "2 min 20 s", "1 h 05 min". */
export function formatarDuracao(segundos: number | null | undefined): string {
  if (segundos === null || segundos === undefined || Number.isNaN(segundos)) return '—';
  const total = Math.max(0, Math.round(segundos));
  if (total < 60) return `${total} s`;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} h ${dois(m)} min`;
  return s === 0 ? `${m} min` : `${m} min ${s} s`;
}

/** Horas com uma casa: "26,4 h". */
export function formatarHoras(horas: number | null | undefined): string {
  if (horas === null || horas === undefined || Number.isNaN(horas)) return '—';
  return `${formatarNumero(horas, 1)} h`;
}

/** Tamanho de arquivo: "850 B", "92,4 KB", "742,8 MB". */
export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${formatarNumero(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return kb >= 100 ? `${formatarNumero(kb)} KB` : `${formatarNumero(kb, 1)} KB`;
  return `${formatarNumero(kb / 1024, 1)} MB`;
}

/** Nome legível do fuso: "Belém (UTC−3)". */
export function nomeDoFuso(iana: string, agora: Date = new Date()): string {
  const conhecido = BRAZIL_TIMEZONES.find((t) => t.iana === iana);
  const cidade =
    conhecido?.label.replace(/\s*\(.*\)$/, '') ??
    (iana.split('/').pop() ?? iana).replace(/_/g, ' ');
  return `${cidade} (${deslocamentoUtc(iana, agora)})`;
}

/** "UTC−3", "UTC+0", "UTC−3:30". */
export function deslocamentoUtc(iana: string, agora: Date = new Date()): string {
  try {
    const nome =
      new Intl.DateTimeFormat('en-US', { timeZone: iana, timeZoneName: 'shortOffset' })
        .formatToParts(agora)
        .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
    const m = /GMT([+-])?(\d{1,2})?(?::(\d{2}))?/.exec(nome);
    if (!m || !m[1]) return 'UTC+0';
    const sinal = m[1] === '-' ? MENOS : '+';
    return `UTC${sinal}${Number(m[2])}${m[3] ? `:${m[3]}` : ''}`;
  } catch {
    return 'UTC';
  }
}
