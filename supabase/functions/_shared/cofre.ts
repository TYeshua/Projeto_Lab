// Cofre de tokens das conexões (Google e Microsoft): AES-GCM com chave de 256 bits.
// A chave vem do secret CONEXOES_CHAVE (32 bytes em base64), nunca do repositório.
// Cada cifragem usa um IV novo de 12 bytes; a etiqueta do GCM rejeita qualquer adulteração.

export interface Cifrado {
  ciphertext: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
}

function deBase64(texto: string): Uint8Array<ArrayBuffer> {
  const binario = atob(texto.trim());
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

/** Importa a chave (base64 de 32 bytes). Recusa tamanho errado. */
export async function importarChave(base64: string): Promise<CryptoKey> {
  const bytes = deBase64(base64);
  if (bytes.length !== 32) {
    throw new Error('CONEXOES_CHAVE precisa ter 32 bytes (256 bits) em base64.');
  }
  return await crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

/** Chave do ambiente (secret CONEXOES_CHAVE). */
export async function chaveDoAmbiente(): Promise<CryptoKey> {
  const valor = Deno.env.get('CONEXOES_CHAVE');
  if (!valor) throw new Error('Secret CONEXOES_CHAVE não configurado.');
  return await importarChave(valor);
}

export async function cifrar(chave: CryptoKey, texto: string): Promise<Cifrado> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const dados = new TextEncoder().encode(texto);
  const resultado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, dados);
  return { ciphertext: new Uint8Array(resultado), iv };
}

/** Decifra; lança erro se o texto cifrado, o IV ou a chave não conferirem. */
export async function decifrar(chave: CryptoKey, cifrado: Cifrado): Promise<string> {
  const resultado = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: cifrado.iv },
    chave,
    cifrado.ciphertext,
  );
  return new TextDecoder().decode(resultado);
}

// --- Texto em base64 (como fica guardado no banco: external_connections.token_*) ---

function paraBase64(bytes: Uint8Array): string {
  let binario = '';
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario);
}

export interface CifradoEmTexto {
  ciphertext: string;
  iv: string;
}

export async function cifrarTexto(chave: CryptoKey, texto: string): Promise<CifradoEmTexto> {
  const c = await cifrar(chave, texto);
  return { ciphertext: paraBase64(c.ciphertext), iv: paraBase64(c.iv) };
}

export async function decifrarTexto(chave: CryptoKey, c: CifradoEmTexto): Promise<string> {
  return await decifrar(chave, { ciphertext: deBase64(c.ciphertext), iv: deBase64(c.iv) });
}
