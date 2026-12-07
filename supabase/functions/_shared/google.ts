// Google (IA-4): OAuth da agenda (separado do login) e API do Google Agenda.
// Tudo recebe o `fetch` por parâmetro, para os testes usarem um Google simulado.

export const AUTORIZACAO = 'https://accounts.google.com/o/oauth2/v2/auth';
export const TOKEN = 'https://oauth2.googleapis.com/token';
export const REVOGAR = 'https://oauth2.googleapis.com/revoke';
export const AGENDA = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
/** Escopo mais estreito que cria e apaga eventos com Meet (ESPEC A4): só eventos das agendas da
 * própria pessoa. É o que está cadastrado na tela de consentimento do projeto Google. */
export const ESCOPO_PADRAO = 'https://www.googleapis.com/auth/calendar.events.owned';

export type Fetch = typeof fetch;

function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function deBase64url(texto: string): Uint8Array<ArrayBuffer> {
  const b64 = texto.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64 + '==='.slice((b64.length + 3) % 4);
  return Uint8Array.from(atob(pad), (c) => c.charCodeAt(0));
}

export { base64url };

/** PKCE: verificador aleatório e desafio S256. */
export async function pkce(): Promise<{ verificador: string; desafio: string }> {
  const verificador = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verificador));
  return { verificador, desafio: base64url(new Uint8Array(hash)) };
}

export function urlDeAutorizacao(p: {
  clientId: string;
  redirectUri: string;
  state: string;
  desafio: string;
  escopo: string;
}): string {
  const q = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    response_type: 'code',
    scope: `openid email ${p.escopo}`,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: p.state,
    code_challenge: p.desafio,
    code_challenge_method: 'S256',
  });
  return `${AUTORIZACAO}?${q}`;
}

export interface Tokens {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  scope?: string;
}

export class ErroDoGoogle extends Error {
  constructor(readonly status: number, readonly codigo: string) {
    super(`Google ${status}${codigo ? ` (${codigo})` : ''}`);
  }
}

async function postarFormulario(f: Fetch, url: string, campos: Record<string, string>) {
  const r = await f(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(campos),
  });
  const corpo = await r.json().catch(() => ({})) as Record<string, unknown>;
  if (!r.ok) throw new ErroDoGoogle(r.status, String(corpo.error ?? ''));
  return corpo;
}

export async function trocarCodigo(
  f: Fetch,
  p: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    code: string;
    verificador: string;
  },
): Promise<Tokens> {
  return await postarFormulario(f, TOKEN, {
    grant_type: 'authorization_code',
    code: p.code,
    client_id: p.clientId,
    client_secret: p.clientSecret,
    redirect_uri: p.redirectUri,
    code_verifier: p.verificador,
  }) as unknown as Tokens;
}

/** Access token novo a partir do refresh token. `invalid_grant` = pedir para reconectar. */
export async function renovar(
  f: Fetch,
  p: { clientId: string; clientSecret: string; refreshToken: string },
): Promise<string> {
  const t = await postarFormulario(f, TOKEN, {
    grant_type: 'refresh_token',
    refresh_token: p.refreshToken,
    client_id: p.clientId,
    client_secret: p.clientSecret,
  });
  return String(t.access_token);
}

export async function revogar(f: Fetch, token: string): Promise<void> {
  await f(`${REVOGAR}?token=${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
  }).catch(() => undefined);
}

/** E-mail da conta conectada, do id_token (recebido direto do Google, por TLS). */
export function emailDoIdToken(idToken: string | undefined): string | null {
  const meio = idToken?.split('.')[1];
  if (!meio) return null;
  try {
    const dados = JSON.parse(new TextDecoder().decode(deBase64url(meio))) as { email?: string };
    return dados.email ?? null;
  } catch {
    return null;
  }
}

/** Id do evento no Google: o uuid do lab-manager sem hífens (base32hex válido) — idempotente. */
export function idNoGoogle(eventId: string): string {
  return eventId.replace(/-/g, '').toLowerCase();
}
