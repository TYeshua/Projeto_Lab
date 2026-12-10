// T-H5-F: o carteiro de e-mails com o Brevo simulado.
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { criarTratador, type ItemDaFila, montarEmail } from './tratador.ts';

function item(p: Partial<ItemDaFila> = {}): ItemDaFila {
  return {
    id: 1,
    to_email: 'ana@exemplo.com',
    kind: 'TAREFA_ATRIBUIDA',
    subject: 'Nova tarefa para você',
    body_text: '"Organizar <a estante>", atribuída por Bia.',
    link: '/lab/x/atividades?tarefa=t1',
    merged_count: 1,
    unsubscribe_token: 'ab'.repeat(24),
    ...p,
  };
}

function cenario(respostas: Response[], itens: ItemDaFila[]) {
  const enviados: { url: string; corpo: Record<string, unknown>; headers: HeadersInit }[] = [];
  const registros: { id: number; ok: boolean; erro?: string }[] = [];
  const f = ((url: RequestInfo | URL, init?: RequestInit) => {
    enviados.push({
      url: String(url),
      corpo: JSON.parse(String(init?.body)),
      headers: init?.headers ?? {},
    });
    return Promise.resolve(respostas.shift() ?? new Response('{}', { status: 201 }));
  }) as typeof fetch;
  const tratar = criarTratador({
    montarResumos: () => Promise.resolve(0),
    reservar: () => Promise.resolve(itens),
    registrar: (id, ok, erro) => {
      registros.push({ id, ok, erro });
      return Promise.resolve();
    },
    brevo: { chave: 'chave-de-teste', remetente: 'avisos@exemplo.com' },
    appUrl: 'https://app.exemplo.com/',
    fetch: f,
  });
  return { tratar, enviados, registros };
}

Deno.test('T-H5-F01: envia pelo Brevo com remetente, link do app e descadastro', async () => {
  const { tratar, enviados, registros } = cenario([new Response('{}', { status: 201 })], [item()]);
  const r = await tratar(new Request('https://f/'));
  assertEquals((await r.json()).enviados, 1);
  assertEquals(enviados[0]!.url, 'https://api.brevo.com/v3/smtp/email');
  const corpo = enviados[0]!.corpo as {
    sender: { email: string };
    to: { email: string }[];
    subject: string;
    textContent: string;
    htmlContent: string;
  };
  assertEquals(corpo.sender.email, 'avisos@exemplo.com');
  assertEquals(corpo.to[0]!.email, 'ana@exemplo.com');
  assertEquals(corpo.subject, '[lab-manager] Nova tarefa para você');
  assertMatch(corpo.textContent, /https:\/\/app\.exemplo\.com\/lab\/x\/atividades\?tarefa=t1/);
  assertMatch(corpo.textContent, /\/descadastrar\?t=abab/);
  assert(!corpo.htmlContent.includes('<a estante>'), 'o HTML escapa o texto do aviso');
  assertEquals(registros, [{ id: 1, ok: true, erro: undefined }]);
});

Deno.test('T-H5-F02: falha do Brevo volta para a fila com o erro', async () => {
  const { tratar, registros } = cenario(
    [new Response('{"message":"limite"}', { status: 429 })],
    [item()],
  );
  const r = await tratar(new Request('https://f/'));
  assertEquals((await r.json()).falhas, 1);
  assertEquals(registros[0]!.ok, false);
  assertMatch(registros[0]!.erro ?? '', /Brevo 429/);
});

Deno.test('T-H5-F03: avisos agrupados dizem quantos vieram juntos', () => {
  const e = montarEmail(item({ merged_count: 3 }), 'https://app.exemplo.com');
  assertMatch(e.texto, /e mais 2 aviso\(s\) do mesmo assunto/);
});

Deno.test('T-H5-F04: convite e resumo saem sem link de descadastro', () => {
  const e = montarEmail(
    item({ kind: 'CONVITE', unsubscribe_token: null, link: '/convite/ABC' }),
    'https://a.b',
  );
  assertEquals(e.descadastro, null);
  assertMatch(e.texto, /https:\/\/a\.b\/convite\/ABC/);
});

Deno.test('T-H6-F01: o e-mail mostra o logo e o nome do laboratório do aviso', async () => {
  const pedidos: string[] = [];
  const enviados: Record<string, unknown>[] = [];
  const tratar = criarTratador({
    montarResumos: () => Promise.resolve(0),
    reservar: () =>
      Promise.resolve([
        item({ lab_nome: 'Lab <Poços>', lab_logo_path: 'lab/logo-1.webp' }),
        item({ id: 2, lab_nome: 'Lab Sem Logo', lab_logo_path: null }),
      ]),
    registrar: () => Promise.resolve(),
    brevo: { chave: 'k', remetente: 'avisos@exemplo.com' },
    appUrl: 'https://app.exemplo.com',
    fetch: ((_u: RequestInfo | URL, init?: RequestInit) => {
      enviados.push(JSON.parse(String(init?.body)));
      return Promise.resolve(new Response('{}', { status: 201 }));
    }) as typeof fetch,
    linkDoLogo: (c) => {
      pedidos.push(c);
      return Promise.resolve(`https://cdn.exemplo.com/${c}?token=a&b=1`);
    },
  });
  await tratar(new Request('http://x'));
  assertEquals(pedidos, ['lab/logo-1.webp']);
  const comLogo = String(enviados[0]?.htmlContent);
  assertMatch(
    comLogo,
    /<img src="https:\/\/cdn\.exemplo\.com\/lab\/logo-1\.webp\?token=a&amp;b=1"/,
  );
  assertMatch(comLogo, /Lab &lt;Poços&gt;/);
  const semLogo = String(enviados[1]?.htmlContent);
  assert(!semLogo.includes('<img'));
  assertMatch(semLogo, /Lab Sem Logo/);
});

Deno.test('T-H6-F02: se o link do logo falhar, o e-mail sai sem ele', async () => {
  let enviado = '';
  const tratar = criarTratador({
    montarResumos: () => Promise.resolve(0),
    reservar: () => Promise.resolve([item({ lab_nome: 'Lab', lab_logo_path: 'lab/logo-1.webp' })]),
    registrar: () => Promise.resolve(),
    brevo: { chave: 'k', remetente: 'avisos@exemplo.com' },
    appUrl: 'https://app.exemplo.com',
    fetch: ((_u: RequestInfo | URL, init?: RequestInit) => {
      enviado = String(JSON.parse(String(init?.body)).htmlContent);
      return Promise.resolve(new Response('{}', { status: 201 }));
    }) as typeof fetch,
    linkDoLogo: () => Promise.reject(new Error('storage fora')),
  });
  await tratar(new Request('http://x'));
  assert(!enviado.includes('<img'));
});

Deno.test('T-H5-F05: nenhum e-mail leva valor em reais', () => {
  const e = montarEmail(
    item({
      kind: 'BOLSA_VENCENDO',
      subject: 'Bolsa termina em 30 dia(s)',
      body_text: 'A bolsa CNPq de Ana termina em 10/01/2027.',
    }),
    'https://a.b',
  );
  assert(!/R\$\s?\d/.test(e.texto + e.html));
});
