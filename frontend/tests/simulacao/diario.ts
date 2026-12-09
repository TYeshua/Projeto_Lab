// O diário dos robôs: uma linha por ação (quem, em que laboratório, o quê, deu certo ou não).
// Sem e-mail nem senha: no GitHub ele vira artefato público. `npm run robos:diario` monta a
// página com a linha do tempo.
import { appendFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { PASTA } from './cofre';

export interface Entrada {
  quando: string;
  robo: string;
  lab: string;
  acao: string;
  detalhe?: string;
  ok: boolean;
  /** Execução: montagem, rotina ou ensaio. */
  rodada: string;
}

const DESTINO = process.env.CI
  ? resolve(process.cwd(), 'robos-relatorio', 'diario.jsonl')
  : resolve(PASTA, 'diario.jsonl');
const RODADA = process.env.ROBO_RODADA ?? 'rotina';

export const falhas: Entrada[] = [];

let mesSimulado: number | null = null;
export function mesDoDiario(mes: number | null) {
  mesSimulado = mes;
}

export function anotar(e: Omit<Entrada, 'quando' | 'rodada'>) {
  const linha: Entrada = {
    quando: new Date().toISOString(),
    rodada: mesSimulado ? `${RODADA} · mês ${mesSimulado}` : RODADA,
    ...e,
  };
  mkdirSync(resolve(DESTINO, '..'), { recursive: true });
  appendFileSync(DESTINO, `${JSON.stringify(linha)}\n`);
  if (!e.ok) falhas.push(linha);
  console.log(
    `${e.ok ? '·' : '✗'} [${e.lab}] ${e.robo}: ${e.acao}${e.detalhe ? ` — ${e.detalhe}` : ''}`,
  );
}
