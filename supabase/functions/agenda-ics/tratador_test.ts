// T-CX-A05f..: a função agenda-ics com dependências simuladas.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { ItemIcs } from '../_shared/ics.ts';
import { criarTratador, hashDoToken } from './tratador.ts';

const TOKEN = 'a'.repeat(64);
const AGORA = new Date('2026-12-06T12:00:00Z');
const ITEM: ItemIcs = {
  item_id: 'e1',
  item_type: 'EVENT',
  agenda_date: '2026-12-07',
  starts_at: '2026-12-07T13:00:00Z',
  ends_at: null,
  title: 'Reunião',
  lab_name: 'LASP',
  meeting_url: 'https://meet.example.org/x',
};

function montar() {
  const chamadas: { de: string; ate: string; user: string }[] = [];
  const tratar = criarTratador({
    resolver: async (hash) =>
      hash === (await hashDoToken(TOKEN)) ? { user_id: 'u1', full_name: 'Ana Souza' } : null,
    itens: (user, de, ate) => {
      chamadas.push({ user, de, ate });
      // O banco devolve mais campos (descrição, participantes); o ICS não pode usá-los.
      return Promise.resolve([
        {
          ...ITEM,
          description: 'TEXTO PRIVADO',
          people: [{ full_name: 'Outra Pessoa' }],
        } as ItemIcs,
      ]);
    },
    agora: () => AGORA,
  });
  return { tratar, chamadas };
}

Deno.test('T-CX-A05f: token válido devolve o calendário da pessoa, com cache privado', async () => {
  const { tratar, chamadas } = montar();
  const r = await tratar(new Request(`https://x.supabase.co/functions/v1/agenda-ics/${TOKEN}.ics`));
  assertEquals(r.status, 200);
  assertEquals(r.headers.get('content-type'), 'text/calendar; charset=utf-8');
  assertEquals(r.headers.get('cache-control'), 'private, max-age=900');
  const corpo = await r.text();
  assert(corpo.includes('X-WR-CALNAME:lab-manager — Ana Souza'));
  assert(corpo.includes('UID:event-e1@lab-manager'));
  // Janela de 30 dias atrás a 120 à frente.
  assertEquals(chamadas, [{ user: 'u1', de: '2026-11-06', ate: '2027-04-05' }]);
});

Deno.test('T-CX-A05g: não vaza dados de outras pessoas nem texto livre', async () => {
  const { tratar } = montar();
  const corpo = await (await tratar(new Request(`https://x/agenda-ics/${TOKEN}.ics`))).text();
  assert(!corpo.includes('TEXTO PRIVADO'));
  assert(!corpo.includes('Outra Pessoa'));
});

Deno.test('T-CX-A05h: token desconhecido ou malformado responde 404', async () => {
  const { tratar, chamadas } = montar();
  assertEquals(
    (await tratar(new Request(`https://x/agenda-ics/${'b'.repeat(64)}.ics`))).status,
    404,
  );
  assertEquals((await tratar(new Request('https://x/agenda-ics/nao-e-token.ics'))).status, 404);
  assertEquals((await tratar(new Request("https://x/agenda-ics/' or 1=1.ics"))).status, 404);
  assertEquals(chamadas.length, 0);
});

Deno.test('T-CX-A05i: só GET e HEAD', async () => {
  const { tratar } = montar();
  const r = await tratar(new Request(`https://x/agenda-ics/${TOKEN}.ics`, { method: 'POST' }));
  assertEquals(r.status, 405);
});
