import { supabase } from '../../lib/supabase';

const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? '0.2.0';

/** Remove origem, query string e hash, mantendo apenas o caminho limpo (máx. 200 caracteres). */
export function sanitizePagePath(rawPath: string | undefined | null): string {
  const input = (rawPath ?? '').trim();
  if (!input) return '/';
  try {
    const parsed = new URL(input, 'https://lab.local');
    return (parsed.pathname || '/').slice(0, 200);
  } catch {
    const clean = input.split('?')[0]?.split('#')[0]?.trim() || '/';
    return (clean.startsWith('/') ? clean : `/${clean}`).slice(0, 200);
  }
}

/** Sanitiza a mensagem de erro removendo query strings, tokens e excesso de tamanho (máx. 500). */
export function sanitizeErrorMessage(raw: string): string {
  const cleaned = raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redigido]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
    .replace(/\?[^\s"'<>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'Erro inesperado no cliente.').slice(0, 500);
}

/**
 * Decide se um erro de RPC/PostgREST deve ser registrado em `client_errors`.
 * Mensagens de validação em português vindas do banco (P0001, 42501, 23505 etc.) não contam.
 */
export function shouldLogRpcError(error: { message: string; code?: string }): boolean {
  const code = (error.code ?? '').toUpperCase();
  if (code === 'P0001' || code === '42501' || code === '23505' || code === '23514') {
    return false;
  }
  // Mensagens escritas em português com acentuação ou frases do domínio vêm de validações esperadas.
  if (/[áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(error.message)) {
    return false;
  }
  return true;
}

export interface LogErrorOptions {
  page?: string;
  appVersion?: string;
  userAgent?: string;
  rpcCaller?: (params: {
    p_page: string;
    p_message: string;
    p_app_version: string;
    p_user_agent: string;
  }) => Promise<unknown>;
}

/**
 * Envia o erro sanitizado para `log_client_error` sem jamais enviar conteúdo de formulário ou query.
 */
export async function logClientError(
  rawMessage: string,
  options: LogErrorOptions = {},
): Promise<boolean> {
  const page = sanitizePagePath(
    options.page ?? (typeof window !== 'undefined' ? window.location.pathname : '/'),
  );
  const message = sanitizeErrorMessage(rawMessage);
  const appVersion = (options.appVersion ?? APP_VERSION).slice(0, 64);
  const userAgent = (
    options.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).slice(0, 300);

  const payload = {
    p_page: page,
    p_message: message,
    p_app_version: appVersion,
    p_user_agent: userAgent,
  };

  try {
    if (options.rpcCaller) {
      await options.rpcCaller(payload);
      return true;
    }
    if (!supabase) return false;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return false;
    await supabase.rpc('log_client_error', payload);
    return true;
  } catch {
    return false;
  }
}

let handlersInstalled = false;

/** Registra ouvintes globais (`window.onerror` e `unhandledrejection`) uma única vez. */
export function installGlobalErrorHandlers(): void {
  if (handlersInstalled || typeof window === 'undefined') return;
  handlersInstalled = true;

  window.addEventListener('error', (event) => {
    const msg = event.error instanceof Error ? event.error.message : event.message;
    if (msg) {
      void logClientError(msg, { page: window.location.pathname });
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : '';
    if (msg) {
      void logClientError(msg, { page: window.location.pathname });
    }
  });
}
