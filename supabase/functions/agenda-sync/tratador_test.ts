// T-CX-B04, B06 e B07: o carteiro com o Google simulado.
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { cifrarTexto, importarChave } from '../_shared/cofre.ts';
import { criarTratador, type Dependencias, type Pacote, type Resultado } from './tratador.ts';

const CHAVE = await importarChave(btoa(String.fromCharCode(...new Uint8Array(32).fill(7))));
const EVENTO = '0b9c6f4e-1a2b-4c3d-8e9f-001122334455';

function pacote(p: Partial<Pacote> = {}): Pacote {
  return {
    event_id: EVENTO,
    organizer_id: 'org',
    title: 'Andamento do plano',
    description: 'Pauta curta.',
    starts_at: '2026-12-08T13:00:00+00:00',
    ends_at: '2026-12-08T13:30:00+00:00',
    location: null,
    meeting_url: null,
    call_provider: 'GOOGLE_MEET',
    send_invites: true,
    cancelled: false,
    timezone: 'America/Belem',
    lab_name: 'LASP',
    attendees: ['ana@exemplo.com'],
    mirror: null,
    ...p,
  };
}

interface Chamada {
  metodo: string;
  url: string;
  corpo: unknown;
}

function googleSimulado(respostas: Record<string, () => Response>) {
  const chamadas: Chamada[] = [];
  const f = ((entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = String(entrada);
    const metodo = init?.method ?? 'GET';
    const corpo = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;
    chamadas.push({ metodo, url, corpo });
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      return Promise.resolve(
        (respostas.token ?? (() => Response.json({ access_token: 'acesso' })))(),
      );
    }
    const chave = `${metodo} ${url.includes('/events/') ? 'evento' : 'eventos'}`;
    return Promise.resolve((respostas[chave] ?? (() => new Response('{}', { status: 500 })))());
  }) as typeof fetch;
  return { f, chamadas };
}

async function rodar(
  p: Pacote | null,
  operacao: 'UPSERT' | 'CANCEL',
  google: ReturnType<typeof googleSimulado>,
  comConexao = true,
) {
  const resultados: Resultado[] = [];
  const token = await cifrarTexto(CHAVE, 'refresh-123');
  const dep: Dependencias = {
    reservar: () => Promise.resolve([{ id: 1, event_id: EVENTO, operation: operacao }]),
    pacote: () => Promise.resolve(p),
    conexao: () => Promise.resolve(comConexao ? token : null),
    registrar: (_id, r) => {
      resultados.push(r);
      return Promise.resolve();
    },
    chave: CHAVE,
    google: { clientId: 'cliente', clientSecret: 'segredo' },
    appUrl: 'https://app.exemplo',
    fetch: google.f,
  };
  const r = await criarTratador(dep)(new Request('http://x/agenda-sync', { method: 'POST' }));
  assertEquals(r.status, 200);
  return resultados;
}

Deno.test('T-CX-B04: cria no Google com Meet (conferenceDataVersion=1 e createRequest) e devolve o link', async () => {
  const g = googleSimulado({
    'POST eventos': () =>
      Response.json({
        id: 'abc',
        etag: '"e1"',
        hangoutLink: 'https://meet.google.com/abc-defg-hij',
      }),
  });
  const [r] = await rodar(pacote(), 'UPSERT', g);
  const criar = g.chamadas.find((c) => c.metodo === 'POST' && c.url.includes('/events?'))!;
  assertMatch(criar.url, /conferenceDataVersion=1/);
  assertMatch(criar.url, /sendUpdates=all/);
  const corpo = criar.corpo as {
    id: string;
    description: string;
    attendees: unknown;
    start: unknown;
    conferenceData: { createRequest: unknown };
  };
  assertEquals(corpo.conferenceData.createRequest, {
    requestId: EVENTO,
    conferenceSolutionKey: { type: 'hangoutsMeet' },
  });
  assertEquals(corpo.id, EVENTO.replace(/-/g, ''));
  assertEquals(corpo.attendees, [{ email: 'ana@exemplo.com' }]);
  assertEquals(corpo.start, { dateTime: '2026-12-08T13:00:00+00:00', timeZone: 'America/Belem' });
  assertMatch(corpo.description, /Marcado pelo lab-manager · https:\/\/app\.exemplo\/agenda/);
  assertEquals(r, {
    ok: true,
    externalId: 'abc',
    etag: '"e1"',
    meetingUrl: 'https://meet.google.com/abc-defg-hij',
  });
  // O refresh token decifrado foi usado para renovar o acesso.
  const renovar = g.chamadas.find((c) => c.url.startsWith('https://oauth2.googleapis.com/token'))!;
  assertEquals((renovar.corpo as URLSearchParams).get('refresh_token'), 'refresh-123');
});

Deno.test('T-CX-B06: idempotência — evento já existente (409) é atualizado, não duplicado', async () => {
  const g = googleSimulado({
    'POST eventos': () => new Response('{}', { status: 409 }),
    'PATCH evento': () =>
      Response.json({ id: 'abc', etag: '"e2"', hangoutLink: 'https://meet.google.com/x' }),
  });
  const [r] = await rodar(pacote(), 'UPSERT', g);
  assertEquals(
    g.chamadas.filter((c) => c.metodo === 'POST' && c.url.includes('/events?')).length,
    1,
  );
  assertEquals(g.chamadas.filter((c) => c.metodo === 'PATCH').length, 1);
  assert(r?.ok);
});

Deno.test('com espelho existente, atualiza (PATCH) em vez de criar', async () => {
  const g = googleSimulado({
    'PATCH evento': () => Response.json({ id: 'abc', etag: '"e3"' }),
  });
  const [r] = await rodar(
    pacote({
      call_provider: 'LINK',
      meeting_url: 'https://zoom.exemplo/1',
      mirror: { external_id: 'abc', etag: '"e1"' },
      send_invites: false,
    }),
    'UPSERT',
    g,
  );
  const patch = g.chamadas.find((c) => c.metodo === 'PATCH')!;
  assertMatch(patch.url, /\/events\/abc\?/);
  assertMatch(patch.url, /sendUpdates=none/);
  assertMatch(
    (patch.corpo as { description: string }).description,
    /Link da chamada: https:\/\/zoom\.exemplo\/1/,
  );
  assertEquals((patch.corpo as Record<string, unknown>).conferenceData, undefined);
  assert(r?.ok);
});

Deno.test('cancelamento apaga no Google; 404 também conta como feito', async () => {
  const g = googleSimulado({ 'DELETE evento': () => new Response(null, { status: 404 }) });
  const [r] = await rodar(pacote({ mirror: { external_id: 'abc', etag: null } }), 'CANCEL', g);
  const del = g.chamadas.find((c) => c.metodo === 'DELETE')!;
  assertMatch(del.url, /\/events\/abc\?sendUpdates=all/);
  assertEquals(r, { ok: true });
});

Deno.test('T-CX-B07: invalid_grant pede para reconectar; erro do Google volta para a fila', async () => {
  const semAcesso = googleSimulado({
    token: () => Response.json({ error: 'invalid_grant' }, { status: 400 }),
  });
  const [r1] = await rodar(pacote(), 'UPSERT', semAcesso);
  assertEquals(r1, { ok: false, erro: 'invalid_grant', reconectar: true });

  const fora = googleSimulado({ 'POST eventos': () => new Response('{}', { status: 503 }) });
  const [r2] = await rodar(pacote(), 'UPSERT', fora);
  assertEquals(r2, { ok: false, erro: 'Google 503' });
});

Deno.test('Meet ainda sendo criado: tenta de novo depois', async () => {
  const g = googleSimulado({ 'POST eventos': () => Response.json({ id: 'abc' }) });
  const [r] = await rodar(pacote(), 'UPSERT', g);
  assertEquals(r?.ok, false);
  assertMatch(r?.erro ?? '', /Meet/);
});

Deno.test('quem marcou não tem agenda conectada: nada vai para fora', async () => {
  const g = googleSimulado({});
  const [r] = await rodar(pacote(), 'UPSERT', g, false);
  assertEquals(r, { ok: false, semConexao: true });
  assertEquals(g.chamadas.length, 0);
});

Deno.test('CORS: o app chama do navegador (preflight e resposta com o endereço do app)', async () => {
  const dep: Dependencias = {
    reservar: () => Promise.resolve([]),
    pacote: () => Promise.resolve(null),
    conexao: () => Promise.resolve(null),
    registrar: () => Promise.resolve(),
    chave: CHAVE,
    google: { clientId: 'c', clientSecret: 's' },
    appUrl: 'https://app.exemplo',
    fetch: fetch,
  };
  const tratar = criarTratador(dep);
  const preflight = await tratar(
    new Request('http://x/agenda-sync', {
      method: 'OPTIONS',
      headers: { origin: 'https://app.exemplo' },
    }),
  );
  assertEquals(preflight.status, 204);
  assertEquals(preflight.headers.get('access-control-allow-origin'), 'https://app.exemplo');
  assertMatch(preflight.headers.get('access-control-allow-headers') ?? '', /authorization/);
  const r = await tratar(
    new Request('http://x/agenda-sync', {
      method: 'POST',
      headers: { origin: 'https://app.exemplo' },
    }),
  );
  assertEquals(r.headers.get('access-control-allow-origin'), 'https://app.exemplo');
  const outra = await tratar(
    new Request('http://x/agenda-sync', {
      method: 'OPTIONS',
      headers: { origin: 'https://malicioso.exemplo' },
    }),
  );
  assertEquals(outra.headers.get('access-control-allow-origin'), 'https://app.exemplo');
});
