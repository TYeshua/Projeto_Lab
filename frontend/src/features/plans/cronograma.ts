import type { ActivityDraft } from './planTypes';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export interface MesDaVigencia {
  numero: number;
  rotulo: string;
}

/** Meses de calendário da vigência (1 = mês do início), com rótulo curto como "set/26". */
export function mesesDaVigencia(inicio: string, fim: string): MesDaVigencia[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(fim)) return [];
  const [anoI, mesI] = [Number(inicio.slice(0, 4)), Number(inicio.slice(5, 7))];
  const [anoF, mesF] = [Number(fim.slice(0, 4)), Number(fim.slice(5, 7))];
  const total = (anoF - anoI) * 12 + mesF - mesI + 1;
  if (total < 1 || total > 120) return [];
  const resultado: MesDaVigencia[] = [];
  for (let i = 0; i < total; i += 1) {
    const indice = mesI - 1 + i;
    const ano = anoI + Math.floor(indice / 12);
    resultado.push({ numero: i + 1, rotulo: `${MESES[indice % 12]}/${String(ano).slice(2)}` });
  }
  return resultado;
}

/**
 * Aplica um arraste da grade do cronograma: os dois meses podem vir em qualquer ordem
 * e são limitados à vigência [1, totalMeses].
 */
export function aplicarArraste(
  atividade: ActivityDraft,
  mesA: number,
  mesB: number,
  totalMeses: number,
): ActivityDraft {
  const limite = Math.max(1, totalMeses);
  const prender = (m: number) => Math.min(Math.max(Math.round(m), 1), limite);
  const a = prender(mesA);
  const b = prender(mesB);
  return { ...atividade, start_month: Math.min(a, b), end_month: Math.max(a, b) };
}
