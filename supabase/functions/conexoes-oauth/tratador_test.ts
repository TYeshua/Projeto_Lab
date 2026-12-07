// T-CX-A04: conectar e desconectar a agenda Google (Google simulado).
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { type CifradoEmTexto, decifrarTexto, importarChave } from '../_shared/cofre.ts';
import { criarTratador, type Dependencias } from './tratador.ts';

const CHAVE = await importarChave(btoa(String.fromCharCode(...new Uint8Array(32).fill(9))));
const APP = 'https://app.exemplo';
const AGORA = 1_800_000_000_000;

function idToken(email: string) {
  const b = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '');
  return `${b({ alg: 'none' })}.${b({ email })}.x`;
}

function montar(
  opcoes: { tokens?: Record<string, unknown>; status?: number; agora?: () => number } = {},
) {
  const salvos: Parameters<Dependencias['salvar']>[0][] = [];
  const chamadas: { url: string; corpo: unknown }[] = [];
  let desligado = false;
  let guardado: CifradoEmTexto | null = null;
  const dep: Dependencias = {
    usuario: (req) =>
      Promise.resolve(req.headers.get('authorization') === 'Bearer jwt-ok' ? 'pessoa-1' : null),
    chave: CHAVE,
    google: {
      clientId: 'cliente',
      clientSecret: 'segredo',
      escopo: 'https://www.googleapis.com/auth/calendar.events',
    },
    redirectUri: 'https://ref.supabase.co/functions/v1/conexoes-oauth/retorno',
    appUrl: APP,
    fetch: ((url: RequestInfo | URL, init?: RequestInit) => {
      chamadas.push({ url: String(url), corpo: init?.body });
      if (String(url).includes('/revoke')) return Promise.resolve(new Response('{}'));
      return Promise.resolve(
        Response.json(opcoes.tokens ?? {}, { status: opcoes.status ?? 200 }),
      );
    }) as typeof fetch,
    salvar: (c) => {
      salvos.push(c);
      guardado = c.token;
      return Promise.resolve();
    },
    tokenAtual: () => Promise.resolve(guardado),
    desligar: () => {
      desligado = true;
      return Promise.resolve();
    },
    agora: opcoes.agora ?? (() => AGORA),
  };
  return { tratar: criarTratador(dep), salvos, chamadas, desligado: () => desligado };
}

async function iniciar(t: ReturnType<typeof montar>) {
  const r = await t.tratar(
    new Request('https://ref.supabase.co/conexoes-oauth/iniciar', {
      method: 'POST',
      headers: { authorization: 'Bearer jwt-ok', origin: APP },
    }),
  );
  assertEquals(r.status, 200);
  assertEquals(r.headers.get('access-control-allow-origin'), APP);
  return new URL(((await r.json()) as { url: string }).url);
}

Deno.test('iniciar exige login e monta o consentimento do Google com PKCE e acesso offline', async () => {
  const t = montar();
  const semLogin = await t.tratar(
    new Request('https://ref.supabase.co/conexoes-oauth/iniciar', { method: 'POST' }),
  );
  assertEquals(semLogin.status, 401);

  const url = await iniciar(t);
  assertEquals(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  const q = url.searchParams;
  assertEquals(q.get('access_type'), 'offline');
  assertEquals(q.get('prompt'), 'consent');
  assertEquals(q.get('include_granted_scopes'), 'true');
  assertEquals(q.get('code_challenge_method'), 'S256');
  assertEquals(q.get('scope'), 'openid email https://www.googleapis.com/auth/calendar.events');
  assert((q.get('state') ?? '').length > 20);
});

Deno.test('retorno troca o código, cifra o refresh token e volta para o perfil', async () => {
  const t = montar({
    tokens: {
      access_token: 'a',
      refresh_token: 'refresh-xyz',
      id_token: idToken('coord@gmail.com'),
      scope:
        'openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/calendar.events',
    },
  });
  const state = (await iniciar(t)).searchParams.get('state')!;
  const r = await t.tratar(
    new Request(
      `https://ref.supabase.co/conexoes-oauth/retorno?code=c1&state=${encodeURIComponent(state)}`,
    ),
  );
  assertEquals(r.status, 302);
  assertEquals(r.headers.get('location'), `${APP}/perfil?conexao=ok#conexoes`);
  assertEquals(t.salvos.length, 1);
  assertEquals(t.salvos[0]!.userId, 'pessoa-1');
  assertEquals(t.salvos[0]!.email, 'coord@gmail.com');
  // O refresh token nunca fica em claro.
  assert(!JSON.stringify(t.salvos[0]).includes('refresh-xyz'));
  assertEquals(await decifrarTexto(CHAVE, t.salvos[0]!.token), 'refresh-xyz');
  // A troca usou o verificador PKCE.
  const troca = t.chamadas.find((c) => c.url.includes('/token'))!;
  assert((troca.corpo as URLSearchParams).get('code_verifier'));
});

Deno.test('state adulterado ou vencido é recusado', async () => {
  const t = montar({ tokens: { access_token: 'a', refresh_token: 'r', scope: 'calendar' } });
  const adulterado = await t.tratar(
    new Request('https://ref.supabase.co/conexoes-oauth/retorno?code=c1&state=abc.def'),
  );
  assertEquals(adulterado.headers.get('location'), `${APP}/perfil?conexao=erro#conexoes`);

  let agora = AGORA;
  const t2 = montar({
    tokens: { access_token: 'a', refresh_token: 'r', scope: 'calendar' },
    agora: () => agora,
  });
  const state = (await iniciar(t2)).searchParams.get('state')!;
  agora += 11 * 60 * 1000;
  const vencido = await t2.tratar(
    new Request(
      `https://ref.supabase.co/conexoes-oauth/retorno?code=c1&state=${encodeURIComponent(state)}`,
    ),
  );
  assertEquals(vencido.headers.get('location'), `${APP}/perfil?conexao=erro#conexoes`);
  assertEquals(t2.salvos.length, 0);
});

Deno.test('sem o escopo da agenda (a pessoa desmarcou), não conecta e revoga', async () => {
  const t = montar({ tokens: { access_token: 'a', refresh_token: 'r', scope: 'openid email' } });
  const state = (await iniciar(t)).searchParams.get('state')!;
  const r = await t.tratar(
    new Request(
      `https://ref.supabase.co/conexoes-oauth/retorno?code=c1&state=${encodeURIComponent(state)}`,
    ),
  );
  assertEquals(r.headers.get('location'), `${APP}/perfil?conexao=recusado#conexoes`);
  assertEquals(t.salvos.length, 0);
  assert(t.chamadas.some((c) => c.url.includes('/revoke')));
});

Deno.test('desconectar revoga no Google e apaga', async () => {
  const t = montar({
    tokens: { access_token: 'a', refresh_token: 'refresh-xyz', scope: 'calendar.events' },
  });
  const state = (await iniciar(t)).searchParams.get('state')!;
  await t.tratar(
    new Request(
      `https://ref.supabase.co/conexoes-oauth/retorno?code=c1&state=${encodeURIComponent(state)}`,
    ),
  );
  const r = await t.tratar(
    new Request('https://ref.supabase.co/conexoes-oauth/desconectar', {
      method: 'POST',
      headers: { authorization: 'Bearer jwt-ok' },
    }),
  );
  assertEquals(r.status, 200);
  assert(t.desligado());
  const revogar = t.chamadas.find((c) => c.url.includes('/revoke'))!;
  assertMatch(revogar.url, /token=refresh-xyz/);
});
