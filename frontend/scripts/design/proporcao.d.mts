// Tipos de scripts/design/proporcao.mjs (usado pelos testes em TypeScript).
export type Familia = 'gelo' | 'petroleo' | 'pessego' | 'status';
export type Proporcao = Record<Familia, number>;
export const TELAS_DE_TRABALHO: string[];
export const FAIXAS: Record<Familia, [number, number]>;
export function medir(captura: string | Buffer): Proporcao;
export function foraDaFaixa(pct: Proporcao): Familia[];
