// Bolsas (Fase 2A, Bloco E): rótulos, meses e valores. A contagem de meses tem paridade com
// public.scholarship_months no banco.

export type ScholarshipModality =
  | 'IC_PIBIC'
  | 'IC_PIBITI'
  | 'IC_INSTITUCIONAL'
  | 'MESTRADO'
  | 'DOUTORADO'
  | 'POS_DOUTORADO'
  | 'APOIO_TECNICO'
  | 'PRODUTIVIDADE'
  | 'EXTENSAO'
  | 'OUTRA'
  | 'SEM_BOLSA';

export type ScholarshipAgency = 'CNPQ' | 'CAPES' | 'FAP' | 'INSTITUCIONAL' | 'OUTRA';
export type ScholarshipStatus = 'ATIVA' | 'ENCERRADA' | 'SUSPENSA';

export const MODALIDADES: readonly ScholarshipModality[] = [
  'IC_PIBIC',
  'IC_PIBITI',
  'IC_INSTITUCIONAL',
  'MESTRADO',
  'DOUTORADO',
  'POS_DOUTORADO',
  'APOIO_TECNICO',
  'PRODUTIVIDADE',
  'EXTENSAO',
  'OUTRA',
  'SEM_BOLSA',
] as const;

export const ROTULO_MODALIDADE: Record<ScholarshipModality, string> = {
  IC_PIBIC: 'Iniciação científica (PIBIC)',
  IC_PIBITI: 'Iniciação tecnológica (PIBITI)',
  IC_INSTITUCIONAL: 'Iniciação científica (outra)',
  MESTRADO: 'Mestrado',
  DOUTORADO: 'Doutorado',
  POS_DOUTORADO: 'Pós-doutorado',
  APOIO_TECNICO: 'Apoio técnico',
  PRODUTIVIDADE: 'Produtividade em pesquisa',
  EXTENSAO: 'Extensão',
  OUTRA: 'Outra',
  SEM_BOLSA: 'Sem bolsa',
};

export const AGENCIAS: readonly ScholarshipAgency[] = [
  'CNPQ',
  'CAPES',
  'FAP',
  'INSTITUCIONAL',
  'OUTRA',
] as const;

export const ROTULO_AGENCIA: Record<ScholarshipAgency, string> = {
  CNPQ: 'CNPq',
  CAPES: 'CAPES',
  FAP: 'Fundação estadual (FAP)',
  INSTITUCIONAL: 'Institucional',
  OUTRA: 'Outra',
};

export const ROTULO_SITUACAO_BOLSA: Record<ScholarshipStatus, string> = {
  ATIVA: 'Ativa',
  ENCERRADA: 'Encerrada',
  SUSPENSA: 'Suspensa',
};

function anoMes(iso: string): number {
  const [ano, mes] = iso.split('-').map(Number);
  return (ano ?? 0) * 12 + (mes ?? 1);
}

/** Meses de bolsa entre duas datas ISO, contando o mês de início e o de fim. */
export function mesesDeBolsa(inicio: string, fim: string): number {
  if (!inicio || !fim || fim < inicio) return 0;
  return anoMes(fim) - anoMes(inicio) + 1;
}

/** Meses que ainda faltam, contando o mês corrente; 0 depois do fim. */
export function mesesRestantes(inicio: string, fim: string, hoje: string): number {
  if (!fim || fim < hoje) return 0;
  return mesesDeBolsa(inicio > hoje ? inicio : hoje, fim);
}

/** Total previsto no período, em centavos. */
export function totalPrevisto(valorMensalCentavos: number, inicio: string, fim: string): number {
  return valorMensalCentavos * mesesDeBolsa(inicio, fim);
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatarReais(centavos: number | null | undefined): string {
  if (centavos === null || centavos === undefined) return '—';
  return BRL.format(centavos / 100);
}

/** "1.234,56", "1234,5" ou "700" → centavos; null quando não é um valor válido. */
export function lerReais(texto: string): number | null {
  const limpo = texto.replace(/[R$\s]/g, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(limpo)) return null;
  const [inteiro = '', fracao = ''] = limpo.replace(/\./g, '').split(',');
  const centavos = Number(inteiro) * 100 + Number(fracao.padEnd(2, '0'));
  return centavos >= 1 && centavos <= 10_000_000 ? centavos : null;
}

/** Faixa de alerta de vencimento (90, 60 ou 30 dias), igual à do painel no banco. */
export function faixaDeAlerta(diasRestantes: number): 30 | 60 | 90 | null {
  if (diasRestantes < 0) return null;
  if (diasRestantes <= 30) return 30;
  if (diasRestantes <= 60) return 60;
  if (diasRestantes <= 90) return 90;
  return null;
}
