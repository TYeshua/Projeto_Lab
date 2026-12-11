// T-MT-F: a função modo-teste com dependências falsas (sem rede, sem banco).
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { imagemDeEvidencia } from './imagem.ts';
import { criarTratador, type Dependencias, senhaConfere, type Teste } from './tratador.ts';

const SENHA = 'senha-de-teste-do-ci';

function cenario(extra: Partial<Dependencias> = {}, testeAtual: Teste | null = null) {
  const chamadas: string[] = [];
  const contas: { email: string; nome: string; senha: string }[] = [];
  const enviadas: string[] = [];
  const apagadas: string[] = [];
  const desativadas: string[] = [];
  const arquivosApagados: { bucket: string; caminhos: string[] }[] = [];
  let esperou = 0;
  let n = 0;
  const dep: Dependencias = {
    senha: SENHA,
    segredoLimpeza: 'segredo-da-limpeza',
    appUrl: 'https://app.exemplo.com',
    dominio: 'teste.invalid',
    usuario: (jwt) =>
      Promise.resolve(
        jwt === 'jwt-dona'
          ? 'dona'
          : jwt === 'jwt-coord'
          ? 'coord-1'
          : jwt === 'jwt-outro'
          ? 'outro'
          : null,
      ),
    testeDe: (u) =>
      Promise.resolve(
        testeAtual &&
          [testeAtual.owner_id, testeAtual.coord_user_id, testeAtual.researcher_user_id].includes(u)
          ? testeAtual
          : null,
      ),
    iniciar: (dona, dias) => {
      chamadas.push(`iniciar:${dona}:${dias}`);
      return Promise.resolve('teste-1');
    },
    criarConta: (email, nome, senha) => {
      contas.push({ email, nome, senha });
      return Promise.resolve(`conta-${++n}`);
    },
    semear: (teste, coord, bolsista, extras) => {
      chamadas.push(`semear:${teste}:${coord}:${bolsista}:${extras.length}`);
      return Promise.resolve({ evidencias: ['p/s/a.png', 'p/s/b.png'] });
    },
    enviarImagem: (caminho) => {
      enviadas.push(caminho);
      return Promise.resolve();
    },
    imagem: () => Promise.resolve(new Uint8Array([1])),
    listarParaApagar: () =>
      Promise.resolve({
        arquivos: [
          ...Array.from(
            { length: 150 },
            (_, i) => ({ bucket: 'evidencias', caminho: `e/${i}.png` }),
          ),
          { bucket: 'laboratorios', caminho: 'l/logo.webp' },
        ],
      }),
    apagarArquivos: (bucket, caminhos) => {
      arquivosApagados.push({ bucket, caminhos });
      return Promise.resolve();
    },
    apagarNoBanco: () => {
      chamadas.push('banco');
      return Promise.resolve({ usuarios: ['u1', 'u2', 'u3'] });
    },
    apagarConta: (id) => {
      apagadas.push(id);
      return Promise.resolve(id !== 'u2');
    },
    desativarConta: (id) => {
      desativadas.push(id);
      return Promise.resolve();
    },
    sessaoDe: (id) =>
      Promise.resolve({ access_token: `acesso-${id}`, refresh_token: `renova-${id}` }),
    vencidos: () => Promise.resolve(['v1', 'v2']),
    avisarVencimento: () => {
      chamadas.push('avisar');
      return Promise.resolve(1);
    },
    sincronizarAgenda: () => {
      chamadas.push('sincronizar');
      return Promise.resolve();
    },
    revogarGoogle: (usuarios) => {
      chamadas.push(`revogar:${usuarios.join(',')}`);
      return Promise.resolve(usuarios.length);
    },
    registrar: (acao) => {
      chamadas.push(`registrar:${acao}`);
      return Promise.resolve();
    },
    aleatorio: (bytes) => 'x'.repeat(bytes * 2),
    esperar: (ms) => {
      esperou += ms;
      return Promise.resolve();
    },
    ...extra,
  };
  const tratar = criarTratador(dep);
  const pedir = (
    rota: string,
    corpo: unknown,
    jwt = 'jwt-dona',
    cabecalhos: Record<string, string> = {},
  ) =>
    tratar(
      new Request(`https://x.supabase.co/functions/v1/modo-teste/${rota}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${jwt}`,
          'content-type': 'application/json',
          ...cabecalhos,
        },
        body: JSON.stringify(corpo),
      }),
    );
  return {
    pedir,
    tratar,
    chamadas,
    contas,
    enviadas,
    apagadas,
    desativadas,
    arquivosApagados,
    esperou: () => esperou,
  };
}

const ATIVO: Teste = {
  id: 'teste-1',
  owner_id: 'dona',
  status: 'ATIVO',
  coord_user_id: 'coord-1',
  researcher_user_id: 'bolsista-1',
  expires_at: '2026-12-20T00:00:00Z',
};

Deno.test('T-MT-F01: senha confere em tempo constante, e errada não passa', async () => {
  assert(await senhaConfere('abc', 'abc'));
  assert(!(await senhaConfere('abd', 'abc')));
  assert(!(await senhaConfere('', 'abc')));
});

Deno.test('T-MT-F02: sem o secret da senha, o Modo teste fica desligado', async () => {
  const c = cenario({ senha: null });
  const r = await c.pedir('criar', { senha: 'qualquer' });
  assertEquals(r.status, 503);
});

Deno.test('T-MT-F03: senha errada é recusada, com espera', async () => {
  const c = cenario();
  const r = await c.pedir('criar', { senha: 'errada' });
  assertEquals(r.status, 403);
  assertEquals((await r.json()).erro, 'Senha do Modo teste incorreta.');
  assert(c.esperou() >= 1000);
  assertEquals(c.chamadas, []);
});

Deno.test('T-MT-F04: sem entrar na conta, nada feito', async () => {
  const c = cenario();
  const r = await c.pedir('criar', { senha: SENHA }, 'jwt-invalido');
  assertEquals(r.status, 401);
});

Deno.test('T-MT-F05: criar: seis contas sintéticas, preenchimento e as imagens de evidência', async () => {
  const c = cenario();
  const r = await c.pedir('criar', { senha: SENHA, dias: 15, fuso: 'America/Manaus' });
  assertEquals(r.status, 200);
  assertEquals(c.contas.length, 6);
  assert(c.contas.every((x) => x.email.endsWith('@teste.invalid')));
  assert(c.contas.every((x) => x.senha.length >= 64), 'senha longa e aleatória');
  assertEquals(c.contas[0]!.nome, 'Coordenação de teste');
  assertEquals(c.contas[1]!.nome, 'Bolsista de teste');
  assertEquals(c.chamadas[0], 'iniciar:dona:15');
  assertEquals(c.chamadas[1], 'semear:teste-1:conta-1:conta-2:4');
  assertEquals(c.enviadas, ['p/s/a.png', 'p/s/b.png']);
  // Nenhuma senha das contas sai na resposta.
  assert(!(await r.text()).includes('x'.repeat(64)));
});

Deno.test('T-MT-F06: se o preenchimento falha, o teste e as contas são desfeitos', async () => {
  const c = cenario({ semear: () => Promise.reject(new Error('falhou')) });
  const r = await c.pedir('criar', { senha: SENHA });
  assertEquals(r.status, 500);
  for (const id of ['conta-1', 'conta-2', 'conta-3', 'conta-4', 'conta-5', 'conta-6']) {
    assert(c.apagadas.includes(id), `apagou ${id}`);
  }
});

Deno.test('T-MT-F07: quem já tem teste não cria outro', async () => {
  const c = cenario({}, ATIVO);
  const r = await c.pedir('criar', { senha: SENHA });
  assertEquals(r.status, 409);
});

Deno.test('T-MT-F08: entrar devolve a sessão da persona pedida, e só para quem é do teste', async () => {
  const c = cenario({}, ATIVO);
  const r = await c.pedir('entrar', { senha: SENHA, persona: 'coordenacao' });
  assertEquals(r.status, 200);
  const corpo = await r.json();
  assertEquals(corpo.sessao.access_token, 'acesso-coord-1');
  assertEquals(corpo.persona, 'coordenacao');
  assert(c.chamadas.includes('registrar:MODO_TESTE_ENTROU'));

  // A persona troca para a outra.
  const troca = await c.pedir('entrar', { senha: SENHA, persona: 'bolsista' }, 'jwt-coord');
  assertEquals((await troca.json()).sessao.access_token, 'acesso-bolsista-1');

  // Outra pessoa não entra no teste de ninguém.
  const outro = await c.pedir('entrar', { senha: SENHA, persona: 'bolsista' }, 'jwt-outro');
  assertEquals(outro.status, 404);

  const ruim = await c.pedir('entrar', { senha: SENHA, persona: 'admin' });
  assertEquals(ruim.status, 400);
});

Deno.test('T-MT-F09: apagar: arquivos em lotes de 100, banco e contas; a que não sai fica desativada', async () => {
  const c = cenario({}, ATIVO);
  const r = await c.pedir('apagar', {});
  assertEquals(r.status, 200);
  const corpo = await r.json();
  assertEquals(corpo.arquivos, 151);
  assertEquals(c.arquivosApagados.map((a) => a.caminhos.length), [100, 50, 1]);
  assertEquals(c.apagadas, ['u1', 'u2', 'u3']);
  assertEquals(c.desativadas, ['u2']);
  assertEquals(corpo.contas_desativadas, 1);
});

Deno.test('T-MT-F10: só a dona apaga (a persona não)', async () => {
  const c = cenario({}, ATIVO);
  const r = await c.pedir('apagar', {}, 'jwt-coord');
  assertEquals(r.status, 403);
});

Deno.test('T-MT-F11: recriar pede a senha, apaga e cria de novo', async () => {
  const c = cenario({}, ATIVO);
  assertEquals((await c.pedir('recriar', { senha: 'errada' })).status, 403);
  const r = await c.pedir('recriar', { senha: SENHA, dias: 3 });
  assertEquals(r.status, 200);
  assertEquals(c.apagadas.length >= 3, true);
  assert(c.chamadas.includes('iniciar:dona:3'));
});

Deno.test('T-MT-F12: limpeza diária só com o segredo, e apaga cada vencido', async () => {
  const c = cenario();
  const sem = await c.pedir('limpar-vencidos', {}, '', { 'x-segredo-limpeza': 'errado' });
  assertEquals(sem.status, 403);
  const r = await c.pedir('limpar-vencidos', {}, '', { 'x-segredo-limpeza': 'segredo-da-limpeza' });
  assertEquals(r.status, 200);
  assertEquals((await r.json()).apagados, 2);
});

Deno.test('T-MT-F13: CORS para o app e preflight', async () => {
  const c = cenario();
  const r = await c.tratar(
    new Request('https://x.supabase.co/functions/v1/modo-teste/criar', {
      method: 'OPTIONS',
      headers: { origin: 'https://app.exemplo.com' },
    }),
  );
  assertEquals(r.status, 204);
  assertEquals(r.headers.get('access-control-allow-origin'), 'https://app.exemplo.com');
});

Deno.test('T-MT-F14: a imagem de evidência é um PNG válido de 480 × 320', async () => {
  const png = await imagemDeEvidencia(2);
  assertEquals(Array.from(png.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
  const v = new DataView(png.buffer, png.byteOffset);
  assertEquals(v.getUint32(16), 480);
  assertEquals(v.getUint32(20), 320);
  assertMatch(new TextDecoder().decode(png.subarray(png.length - 8, png.length - 4)), /IEND/);
});

Deno.test('T-MT-F15: na limpeza, o Google vem antes: cancela eventos, revoga o acesso e só então apaga', async () => {
  const c = cenario({
    listarParaApagar: () =>
      Promise.resolve({ arquivos: [], usuarios: ['u1', 'u2'], eventos_google: 2 }),
  }, ATIVO);
  const r = await c.pedir('apagar', {});
  const corpo = await r.json();
  assertEquals(c.chamadas, ['sincronizar', 'revogar:u1,u2', 'banco']);
  assertEquals(corpo.eventos_google, 2);
  assertEquals(corpo.conexoes_google, 2);
});

Deno.test('T-MT-F16: sem eventos no Google, não chama o agenda-sync', async () => {
  const c = cenario({
    listarParaApagar: () => Promise.resolve({ arquivos: [], usuarios: ['u1'], eventos_google: 0 }),
  }, ATIVO);
  await c.pedir('apagar', {});
  assert(!c.chamadas.includes('sincronizar'));
});

Deno.test('T-MT-F17: a limpeza diária avisa quem vence em um dia antes de apagar os vencidos', async () => {
  const c = cenario();
  const r = await c.pedir('limpar-vencidos', {}, '', { 'x-segredo-limpeza': 'segredo-da-limpeza' });
  const corpo = await r.json();
  assertEquals(corpo.avisados, 1);
  assertEquals(c.chamadas[0], 'avisar');
});
