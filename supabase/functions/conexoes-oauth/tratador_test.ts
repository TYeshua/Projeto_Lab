// T-CX-A04: conectar e desconectar a agenda Google (Google simulado).
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { type CifradoEmTexto, decifrarTexto, importarChave } from '../_shared/cofre.ts';
import { criarTratador, type Dependencias } from './tratador.ts';
import {
  type DetalhesDoConvite,
  ESCOPO_GMAIL,
  mensagemCrua,
  separarEmails,
  textoDoConvite,
} from '../_shared/convite.ts';
import { deBase64url } from '../_shared/google.ts';

const CHAVE = await importarChave(btoa(String.fromCharCode(...new Uint8Array(32).fill(9))));
const APP = 'https://app.exemplo';
const AGORA = 1_800_000_000_000;

function idToken(email: string) {
  const b = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '');
  return `${b({ alg: 'none' })}.${b({ email })}.x`;
}

function montar(
  opcoes: {
    tokens?: Record<string, unknown>;
    status?: number;
    agora?: () => number;
    escopos?: string[];
    gmailStatus?: number;
    preparar?: (code: string, n: number) => Promise<DetalhesDoConvite>;
  } = {},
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
      if (String(url).includes('gmail.googleapis.com')) {
        return Promise.resolve(new Response('{}', { status: opcoes.gmailStatus ?? 200 }));
      }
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
    escopos: () => Promise.resolve(opcoes.escopos ?? []),
    prepararConvite: (_req, code, n) =>
      opcoes.preparar ? opcoes.preparar(code, n) : Promise.reject(new Error('sem preparo')),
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

const DETALHES: DetalhesDoConvite = {
  code: 'ConviteTeste23',
  role: 'RESEARCHER',
  expires_at: '2026-12-14T15:00:00Z',
  timezone: 'America/Belem',
  project_code: 'PERF-02',
  project_title: 'Simulador de perfuração',
  lab_name: 'Lab do Yeshua',
  inviter_name: 'Thiago Yeshua',
};

async function conectarCom(t: ReturnType<typeof montar>) {
  const state = (await iniciar(t)).searchParams.get('state')!;
  await t.tratar(
    new Request(
      `https://ref.supabase.co/conexoes-oauth/retorno?code=c1&state=${encodeURIComponent(state)}`,
    ),
  );
}

function enviar(t: ReturnType<typeof montar>, corpo: unknown) {
  return t.tratar(
    new Request('https://ref.supabase.co/conexoes-oauth/enviar-convite', {
      method: 'POST',
      headers: { authorization: 'Bearer jwt-ok', origin: APP },
      body: JSON.stringify(corpo),
    }),
  );
}

Deno.test('IA-4c: iniciar com gmail pede também o escopo de enviar e-mail', async () => {
  const t = montar();
  const r = await t.tratar(
    new Request('https://ref.supabase.co/conexoes-oauth/iniciar', {
      method: 'POST',
      headers: { authorization: 'Bearer jwt-ok', origin: APP },
      body: JSON.stringify({ gmail: true }),
    }),
  );
  const url = new URL(((await r.json()) as { url: string }).url);
  assertMatch(url.searchParams.get('scope') ?? '', /calendar\.events .*gmail\.send$/);
});

Deno.test('IA-4c: sem o escopo do Gmail, pede para permitir (não envia nada)', async () => {
  const t = montar({ tokens: { access_token: 'a', refresh_token: 'r', scope: 'calendar.events' } });
  await conectarCom(t);
  const r = await enviar(t, { code: 'ConviteTeste23', emails: ['ana@exemplo.com'] });
  assertEquals(r.status, 409);
  assertEquals(((await r.json()) as { codigo: string }).codigo, 'SEM_GMAIL');
  assert(!t.chamadas.some((c) => c.url.includes('gmail.googleapis.com')));
});

Deno.test('IA-4c: envia um e-mail por destinatário pelo Gmail, com o link do convite', async () => {
  const pedidos: [string, number][] = [];
  const t = montar({
    tokens: { access_token: 'a', refresh_token: 'r', scope: `calendar.events ${ESCOPO_GMAIL}` },
    escopos: [ESCOPO_GMAIL],
    preparar: (code, n) => {
      pedidos.push([code, n]);
      return Promise.resolve(DETALHES);
    },
  });
  await conectarCom(t);
  const r = await enviar(t, {
    code: 'ConviteTeste23',
    emails: ['Ana@Exemplo.com', 'ana@exemplo.com', 'bruno@exemplo.com', 'nao-e-email'],
  });
  assertEquals(r.status, 200);
  assertEquals(await r.json(), {
    enviados: ['ana@exemplo.com', 'bruno@exemplo.com'],
    falhas: [],
    recusados: ['nao-e-email'],
  });
  // A permissão e o limite são conferidos no banco, com a quantidade certa.
  assertEquals(pedidos, [['ConviteTeste23', 2]]);
  const gmail = t.chamadas.filter((c) => c.url.includes('gmail.googleapis.com'));
  assertEquals(gmail.length, 2);
  const raw = (JSON.parse(String(gmail[0]!.corpo)) as { raw: string }).raw;
  const mensagem = new TextDecoder().decode(deBase64url(raw));
  assertMatch(mensagem, /^To: ana@exemplo\.com/);
  assertMatch(mensagem, /Subject: =\?UTF-8\?B\?/);
});

Deno.test('IA-4c: quem não gerencia o convite recebe a mensagem do banco', async () => {
  const t = montar({
    tokens: { access_token: 'a', refresh_token: 'r', scope: 'calendar.events' },
    escopos: [ESCOPO_GMAIL],
    preparar: () =>
      Promise.reject(
        new Error('Convite não encontrado ou você não gerencia os convites deste projeto.'),
      ),
  });
  await conectarCom(t);
  const r = await enviar(t, { code: 'X', emails: ['ana@exemplo.com'] });
  assertEquals(r.status, 403);
  assertMatch(((await r.json()) as { erro: string }).erro, /não gerencia/);
});

Deno.test('IA-4c: texto do convite em português, com link e validade no fuso do laboratório', () => {
  const { assunto, texto, link } = textoDoConvite(DETALHES, 'https://app.exemplo/');
  assertEquals(assunto, 'Convite para o projeto PERF-02 — Lab do Yeshua');
  assertEquals(link, 'https://app.exemplo/convite/ConviteTeste23');
  assertMatch(
    texto,
    /Thiago Yeshua convidou você para participar do projeto "Simulador de perfuração"/,
  );
  assertMatch(texto, /como pesquisador\(a\)/);
  assertMatch(texto, /O convite vale até 14\/12\/2026\./);
  const mensagem = new TextDecoder().decode(deBase64url(mensagemCrua('a@b.co', assunto, texto)));
  assertMatch(mensagem, /Content-Type: text\/plain; charset="UTF-8"/);
  assertEquals(separarEmails(['x@y.com', ' X@Y.com ', 'sem-arroba']), {
    validos: ['x@y.com'],
    recusados: ['sem-arroba'],
  });
});

Deno.test('IA-4c: volta para a página do app pedida (e só do próprio app)', async () => {
  const t = montar({ tokens: { access_token: 'a', refresh_token: 'r', scope: 'calendar.events' } });
  for (
    const [volta, esperado] of [
      ['/lab/l1/projetos/p1?aba=convites', `${APP}/lab/l1/projetos/p1?aba=convites&conexao=ok`],
      ['//malicioso.exemplo', `${APP}/perfil?conexao=ok#conexoes`],
      ['https://malicioso.exemplo', `${APP}/perfil?conexao=ok#conexoes`],
    ]
  ) {
    const r = await t.tratar(
      new Request('https://ref.supabase.co/conexoes-oauth/iniciar', {
        method: 'POST',
        headers: { authorization: 'Bearer jwt-ok', origin: APP },
        body: JSON.stringify({ volta }),
      }),
    );
    const state = new URL(((await r.json()) as { url: string }).url).searchParams.get('state')!;
    const retorno = await t.tratar(
      new Request(
        `https://ref.supabase.co/conexoes-oauth/retorno?code=c1&state=${encodeURIComponent(state)}`,
      ),
    );
    assertEquals(retorno.headers.get('location'), esperado);
  }
});

Deno.test('Modo teste: convite de laboratório de teste leva [Teste] e a linha de ambiente de teste', () => {
  const { assunto, texto } = textoDoConvite(
    { ...DETALHES, teste_de: 'Ana Lobato' },
    'https://app.exemplo/',
  );
  assertEquals(assunto, '[Teste] Convite para o projeto PERF-02 — Lab do Yeshua');
  assertMatch(texto, /ambiente de teste do lab-manager, de Ana Lobato\./);
});
