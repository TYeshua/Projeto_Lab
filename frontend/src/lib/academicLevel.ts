import type { AcademicLevel } from '../types/domain';

export const ACADEMIC_LEVELS: readonly AcademicLevel[] = [
  'IC',
  'MESTRADO',
  'DOUTORADO',
  'POSDOC',
  'OUTRO',
] as const;

export const ACADEMIC_LEVEL_LABEL: Record<AcademicLevel, string> = {
  IC: 'Iniciação científica',
  MESTRADO: 'Mestrado',
  DOUTORADO: 'Doutorado',
  POSDOC: 'Pós-doutorado',
  OUTRO: 'Outro',
};

export function academicLevelLabel(level: string | null | undefined): string {
  if (!level) return 'Não informado';
  return ACADEMIC_LEVEL_LABEL[level as AcademicLevel] ?? 'Não informado';
}

const LEVEL_RANK: Partial<Record<AcademicLevel, number>> = {
  IC: 1,
  MESTRADO: 2,
  DOUTORADO: 3,
  POSDOC: 4,
};

/**
 * A6: retorna true quando o orientador tem nível acadêmico igual ou menor que o orientando.
 * "OUTRO" e níveis ausentes não são comparados (retorna false).
 */
export function precisaAvisoNivelOrientacao(
  mentorLevel: AcademicLevel | null | undefined,
  menteeLevel: AcademicLevel | null | undefined,
): boolean {
  if (!mentorLevel || !menteeLevel) return false;
  const rMentor = LEVEL_RANK[mentorLevel];
  const rMentee = LEVEL_RANK[menteeLevel];
  if (rMentor === undefined || rMentee === undefined) return false;
  return rMentor <= rMentee;
}

export const AVISO_NIVEL_ORIENTACAO =
  'O orientador tem nível igual ou menor que o orientando. Confirma?';

export interface BrazilTimezoneOption {
  iana: string;
  label: string;
}

export const BRAZIL_TIMEZONES: readonly BrazilTimezoneOption[] = [
  { iana: 'America/Belem', label: 'Belém (America/Belem)' },
  { iana: 'America/Sao_Paulo', label: 'São Paulo (America/Sao_Paulo)' },
  { iana: 'America/Manaus', label: 'Manaus (America/Manaus)' },
  { iana: 'America/Cuiaba', label: 'Cuiabá (America/Cuiaba)' },
  { iana: 'America/Campo_Grande', label: 'Campo Grande (America/Campo_Grande)' },
  { iana: 'America/Porto_Velho', label: 'Porto Velho (America/Porto_Velho)' },
  { iana: 'America/Boa_Vista', label: 'Boa Vista (America/Boa_Vista)' },
  { iana: 'America/Rio_Branco', label: 'Rio Branco (America/Rio_Branco)' },
  { iana: 'America/Fortaleza', label: 'Fortaleza (America/Fortaleza)' },
  { iana: 'America/Recife', label: 'Recife (America/Recife)' },
  { iana: 'America/Maceio', label: 'Maceió (America/Maceio)' },
  { iana: 'America/Bahia', label: 'Salvador (America/Bahia)' },
  { iana: 'America/Araguaina', label: 'Araguaína (America/Araguaina)' },
  { iana: 'America/Santarem', label: 'Santarém (America/Santarem)' },
  { iana: 'America/Noronha', label: 'Noronha (America/Noronha)' },
] as const;

export function isValidLattesUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  return /^https?:\/\/lattes\.cnpq\.br\/\S+/.test(trimmed);
}
