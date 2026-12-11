// Modo teste (T3): "Ver como: Eu · Coordenação de teste · Bolsista de teste". Uma conexão só com o
// Supabase, trocando a sessão. A sessão real da pessoa fica guardada à parte, e cada persona tem a
// própria chave neste aparelho: voltar para "Eu" não pede login, e voltar a uma persona já aberta
// não pede a senha. A senha do Modo teste fica só na memória desta aba.
import { useSyncExternalStore } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { queryClient } from '../../lib/queryClient';

export type QuemVejo = 'eu' | 'coordenacao' | 'bolsista';
export type Persona = Exclude<QuemVejo, 'eu'>;

export interface SessaoGuardada {
  access_token: string;
  refresh_token: string;
}

const PREFIXO = 'lab-manager:modo-teste';
const CHAVE_ATUAL = `${PREFIXO}:atual`;
const chaveDaSessao = (q: QuemVejo) => `${PREFIXO}:sessao:${q}`;

export const ROTULO_QUEM: Record<QuemVejo, string> = {
  eu: 'Eu',
  coordenacao: 'Coordenação de teste',
  bolsista: 'Bolsista de teste',
};

const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
let senhaDaAba: string | null = null;

function ler(chave: string): string | null {
  try {
    return window.localStorage.getItem(chave);
  } catch {
    return null;
  }
}
function gravar(chave: string, valor: string | null) {
  try {
    if (valor === null) window.localStorage.removeItem(chave);
    else window.localStorage.setItem(chave, valor);
  } catch {
    // Sem armazenamento: a troca vale só nesta aba.
  }
}

export function quemVejo(): QuemVejo {
  const v = ler(CHAVE_ATUAL);
  return v === 'coordenacao' || v === 'bolsista' ? v : 'eu';
}

export function useQuemVejo(): QuemVejo {
  return useSyncExternalStore(
    (cb) => {
      ouvintes.add(cb);
      return () => ouvintes.delete(cb);
    },
    quemVejo,
    () => 'eu' as QuemVejo,
  );
}

function sessaoGuardada(q: QuemVejo): SessaoGuardada | null {
  try {
    const s = JSON.parse(ler(chaveDaSessao(q)) ?? 'null') as SessaoGuardada | null;
    return s?.access_token && s.refresh_token ? s : null;
  } catch {
    return null;
  }
}

function guardar(q: QuemVejo, s: SessaoGuardada | null) {
  gravar(
    chaveDaSessao(q),
    s ? JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token }) : null,
  );
}

/** Pede à função modo-teste uma sessão da persona (com a senha do Modo teste). */
export type PedirSessao = (persona: Persona, senha: string) => Promise<SessaoGuardada>;

export class PrecisaDaSenha extends Error {
  constructor() {
    super('Digite a senha do Modo teste.');
  }
}

async function usar(cliente: SupabaseClient, s: SessaoGuardada): Promise<boolean> {
  const { error } = await cliente.auth.setSession(s);
  return !error;
}

async function guardarAtual(cliente: SupabaseClient, q: QuemVejo) {
  const { data } = await cliente.auth.getSession();
  if (data.session) guardar(q, data.session);
}

/**
 * Troca para a persona: guarda a sessão de agora, usa a guardada da persona e, se não houver (ou
 * se ela não vale mais), pede uma nova à função com a senha. Sem a senha, lança PrecisaDaSenha.
 */
export async function verComo(
  cliente: SupabaseClient,
  alvo: QuemVejo,
  pedirSessao: PedirSessao,
  senha?: string,
): Promise<void> {
  const atual = quemVejo();
  if (alvo === atual) return;
  if (alvo === 'eu') return voltarParaEu(cliente);

  const guardada = sessaoGuardada(alvo);
  await guardarAtual(cliente, atual);
  if (guardada && (await usar(cliente, guardada))) {
    concluir(alvo);
    return;
  }
  if (guardada) {
    // A sessão guardada da persona não vale mais: volta à de antes para pedir uma nova.
    guardar(alvo, null);
    const anterior = sessaoGuardada(atual);
    if (anterior) await usar(cliente, anterior);
  }
  const chave = senha ?? senhaDaAba;
  if (!chave) throw new PrecisaDaSenha();
  // A função confere a senha e quem pede (a dona ou a outra persona, com o token de agora).
  const nova = await pedirSessao(alvo, chave);
  senhaDaAba = chave;
  if (!(await usar(cliente, nova))) throw new Error('Não foi possível abrir a conta de teste.');
  guardar(alvo, nova);
  concluir(alvo);
}

/** Volta para a conta real, sem pedir login (a sessão dela ficou guardada). */
export async function voltarParaEu(cliente: SupabaseClient): Promise<void> {
  const atual = quemVejo();
  if (atual === 'eu') return;
  await guardarAtual(cliente, atual);
  const real = sessaoGuardada('eu');
  if (!real || !(await usar(cliente, real))) {
    esquecerModoTeste();
    // A sessão real não vale mais (saiu em outro aparelho, por exemplo): entrar de novo.
    await cliente.auth.signOut({ scope: 'local' });
    throw new Error('A sua sessão terminou. Entre de novo na sua conta.');
  }
  concluir('eu');
}

function concluir(q: QuemVejo) {
  gravar(CHAVE_ATUAL, q === 'eu' ? null : q);
  // Os dados da tela eram de outra conta.
  queryClient.clear();
  avisar();
}

/** Esquece as sessões de teste guardadas (teste apagado, recriado ou "Sair"). */
export function esquecerModoTeste(opcoes: { manterReal?: boolean } = {}) {
  guardar('coordenacao', null);
  guardar('bolsista', null);
  if (!opcoes.manterReal) {
    guardar('eu', null);
    gravar(CHAVE_ATUAL, null);
  }
  avisar();
}

/** "Sair" numa persona: sai dela e da conta real (as duas sessões deste aparelho). */
export async function sairDasPersonas(cliente: SupabaseClient): Promise<void> {
  if (quemVejo() === 'eu') {
    esquecerModoTeste();
    return;
  }
  await cliente.auth.signOut({ scope: 'local' });
  const real = sessaoGuardada('eu');
  esquecerModoTeste();
  if (real) await usar(cliente, real);
}

/** Só para os testes. */
export function _definirSenhaDaAba(s: string | null) {
  senhaDaAba = s;
}
