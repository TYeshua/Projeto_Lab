// T-AI-C07 (parte HTTP): sem token, a função responde 401 com WWW-Authenticate apontando para os
// metadados de descoberta OAuth (RFC 9728), que apontam para o Supabase Auth.
import { assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { criarApp } from './app.ts';

Deno.env.set('SUPABASE_URL', 'http://localhost:54321');
Deno.env.set('SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_teste');

// Como a função recebe a requisição: o proxy das Edge Functions tira o prefixo /functions/v1.
const BASE = 'http://localhost:54321/mcp';

Deno.test('sem token: 401 com WWW-Authenticate e resource_metadata', async () => {
  const app = criarApp();
  const r = await app(
    new Request(BASE, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    }),
  );
  await r.body?.cancel();
  assertEquals(r.status, 401);
  assertMatch(
    r.headers.get('www-authenticate') ?? '',
    /^Bearer .*resource_metadata="[^"]+oauth-protected-resource"/,
  );
});

Deno.test('token inválido também é 401', async () => {
  const app = criarApp();
  const r = await app(
    new Request(BASE, {
      method: 'POST',
      headers: {
        authorization: 'Bearer nao-e-um-jwt',
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    }),
  );
  await r.body?.cancel();
  assertEquals(r.status, 401);
});

Deno.test('metadados de recurso protegido apontam para o Supabase Auth', async () => {
  const app = criarApp();
  const r = await app(new Request(`${BASE}/oauth-protected-resource`));
  assertEquals(r.status, 200);
  const meta = await r.json();
  assertMatch(String(meta.authorization_servers?.[0]), /\/auth\/v1$/);
  assertEquals(meta.resource, 'http://localhost:54321/functions/v1/mcp');
});
