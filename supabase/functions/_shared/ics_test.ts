// T-CX-A05: ICS — arquivo de referência, dobra de linha com acentos, escape e cancelado.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { dobrarLinha, escaparTexto, formatarUtc, montarCalendario, sequencia } from './ics.ts';
import { AGORA_REFERENCIA, ITENS_REFERENCIA } from './testdata/itens.ts';

const referencia = (await Deno.readTextFile(new URL('./testdata/referencia.ics', import.meta.url)))
  // O git guarda o arquivo com LF; o ICS usa CRLF.
  .replace(/\r?\n/g, '\r\n');

Deno.test('T-CX-A05a: o calendário confere com o arquivo de referência', () => {
  const gerado = montarCalendario(ITENS_REFERENCIA, AGORA_REFERENCIA, 'lab-manager — Ana Souza');
  assertEquals(gerado, referencia);
});

Deno.test('T-CX-A05b: nenhuma linha passa de 75 octetos, e a dobra não corta acento', () => {
  const codificador = new TextEncoder();
  const decodificador = new TextDecoder('utf-8', { fatal: true });
  const longa = `DESCRIPTION:${'ação '.repeat(40)}`;
  const dobrada = dobrarLinha(longa);
  for (const linha of dobrada.split('\r\n')) {
    const bytes = codificador.encode(linha);
    assert(bytes.length <= 75, `linha com ${bytes.length} octetos`);
    decodificador.decode(bytes); // lança se um caractere foi cortado
  }
  assertEquals(dobrada.replace(/\r\n /g, ''), longa);
  for (const linha of referencia.split('\r\n')) {
    assert(codificador.encode(linha).length <= 75, linha);
  }
});

Deno.test('T-CX-A05c: escape de barra, ponto e vírgula, vírgula e quebras', () => {
  assertEquals(escaparTexto('a\\b;c,d\ne\r\nf'), 'a\\\\b\\;c\\,d\\ne\\nf');
});

Deno.test('T-CX-A05d: cancelado vira STATUS:CANCELLED; horários em UTC', () => {
  const cal = montarCalendario([ITENS_REFERENCIA[2]!], AGORA_REFERENCIA);
  assert(cal.includes('STATUS:CANCELLED'));
  assertEquals(formatarUtc('2026-12-06T10:00:00-03:00'), '20261206T130000Z');
});

Deno.test('T-CX-A05e: SEQUENCE sobe quando o item muda', () => {
  assert(sequencia('2026-12-05T11:00:00Z') > sequencia('2026-12-05T10:00:00Z'));
  assertEquals(sequencia(null), 0);
});
