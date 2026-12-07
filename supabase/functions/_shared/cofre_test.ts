// T-CX-A06: cofre — ida e volta, IV único, adulteração rejeitada.
import { assert, assertEquals, assertNotEquals, assertRejects } from 'jsr:@std/assert@1';
import { cifrar, decifrar, importarChave } from './cofre.ts';

function chaveAleatoria(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
}

Deno.test('T-CX-A06a: ida e volta', async () => {
  const chave = await importarChave(chaveAleatoria());
  const segredo = '1//0g-refresh-token-de-teste';
  const c = await cifrar(chave, segredo);
  assertNotEquals(new TextDecoder().decode(c.ciphertext), segredo);
  assertEquals(await decifrar(chave, c), segredo);
});

Deno.test('T-CX-A06b: o IV nunca se repete', async () => {
  const chave = await importarChave(chaveAleatoria());
  const vistos = new Set<string>();
  for (let i = 0; i < 2000; i++) {
    const { iv } = await cifrar(chave, 'x');
    assertEquals(iv.length, 12);
    const hex = Array.from(iv, (b) => b.toString(16).padStart(2, '0')).join('');
    assert(!vistos.has(hex), 'IV repetido');
    vistos.add(hex);
  }
});

Deno.test('T-CX-A06c: texto cifrado adulterado, IV trocado ou chave errada são rejeitados', async () => {
  const chave = await importarChave(chaveAleatoria());
  const c = await cifrar(chave, 'token');
  const adulterado = { ...c, ciphertext: c.ciphertext.slice() };
  adulterado.ciphertext[0] = adulterado.ciphertext[0]! ^ 0xff;
  await assertRejects(() => decifrar(chave, adulterado));
  await assertRejects(() =>
    decifrar(chave, { ...c, iv: crypto.getRandomValues(new Uint8Array(12)) })
  );
  await assertRejects(async () => decifrar(await importarChave(chaveAleatoria()), c));
});

Deno.test('T-CX-A06d: chave de tamanho errado é recusada', async () => {
  await assertRejects(() => importarChave(btoa('curta')));
});
