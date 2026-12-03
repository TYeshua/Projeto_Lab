import type { SupabaseClient } from '@supabase/supabase-js';
import { logClientError, shouldLogRpcError } from '../features/feedback/clientErrorLogger';
import { supabase } from './supabase';

/** Cliente Supabase garantido; lança um erro em português quando o .env não está configurado. */
export function db(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'O Supabase não está configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.',
    );
  }
  return supabase;
}

interface PostgrestLikeError {
  message: string;
  code?: string;
}

/**
 * Erro do app. `paraUsuario` indica que a mensagem já foi escrita para quem usa o app
 * (mensagens das RPCs em português e as traduções abaixo); as demais são técnicas e a tela
 * mostra um texto genérico, com o detalhe só para administradores (ErrorState).
 */
export class ErroDoApp extends Error {
  readonly paraUsuario: boolean;
  readonly detalhe: string;
  constructor(mensagem: string, opcoes: { paraUsuario: boolean; detalhe?: string }) {
    super(mensagem);
    this.name = 'ErroDoApp';
    this.paraUsuario = opcoes.paraUsuario;
    this.detalhe = opcoes.detalhe ?? mensagem;
  }
}

/** Códigos cujas mensagens vêm das RPCs em português (raise exception) ou são traduzidas aqui. */
const CODIGOS_PARA_USUARIO = new Set(['P0001', '42501', '23505']);

export function erroEhParaUsuario(error: PostgrestLikeError): boolean {
  return CODIGOS_PARA_USUARIO.has(error.code ?? '') || isNetworkError(error.message);
}

/** Erro com mensagem escrita para quem usa o app. */
export function erroParaUsuario(mensagem: string): ErroDoApp {
  return new ErroDoApp(mensagem, { paraUsuario: true });
}

/** Converte um erro do PostgREST/Storage em ErroDoApp (traduzido quando possível). */
export function erroDoBanco(error: PostgrestLikeError): ErroDoApp {
  return new ErroDoApp(traduzirErro(error), {
    paraUsuario: erroEhParaUsuario(error),
    detalhe: [error.code, error.message].filter(Boolean).join(' · '),
  });
}

/**
 * Texto seguro para mostrar ao usuário: a mensagem quando ela foi escrita para ele,
 * senão o texto padrão da tela.
 */
export function mensagemParaUsuario(err: unknown, padrao: string): string {
  return err instanceof ErroDoApp && err.paraUsuario ? err.message : padrao;
}

/** Devolve `data` ou lança um ErroDoApp com a mensagem do banco (já em português nas RPCs). */
export function unwrap<T>(result: { data: T | null; error: PostgrestLikeError | null }): T {
  if (result.error) {
    if (shouldLogRpcError(result.error)) {
      void logClientError(result.error.message);
    }
    throw erroDoBanco(result.error);
  }
  return result.data as T;
}

/** Traduz erros técnicos comuns; mensagens das RPCs já chegam em português e passam direto. */
export function traduzirErro(error: PostgrestLikeError): string {
  if (error.code === '42501') {
    return error.message.includes('row-level security')
      ? 'Você não tem permissão para fazer isso.'
      : error.message;
  }
  if (error.code === '23505') {
    return 'Já existe um registro com esses dados.';
  }
  if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
    return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
  }
  return error.message;
}

/** Indica se o erro parece ser falta de rede (para cair no modo "salvo neste aparelho"). */
export function isNetworkError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /Failed to fetch|NetworkError|Sem conexão|Load failed|network/i.test(message);
}
