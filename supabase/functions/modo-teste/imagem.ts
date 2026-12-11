// Modo teste: imagem simples para as evidências dos relatórios de teste (um gráfico de barras,
// sem pessoas), gerada aqui mesmo em PNG, sem biblioteca.

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = TABELA_CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function bloco(tipo: string, dados: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + dados.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, dados.length);
  out.set(new TextEncoder().encode(tipo), 4);
  out.set(dados, 8);
  v.setUint32(8 + dados.length, crc32(out.subarray(4, 8 + dados.length)));
  return out;
}

async function zlib(dados: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([dados]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** PNG de 480 × 320: fundo claro e barras crescentes (a altura varia com a semente). */
export async function imagemDeEvidencia(semente = 1): Promise<Uint8Array> {
  const L = 480;
  const A = 320;
  const fundo = [242, 248, 250];
  const barra = [5, 60, 75];
  const destaque = [244, 193, 165];
  const linhas = new Uint8Array((L * 3 + 1) * A);
  const n = 8;
  const largura = Math.floor(L / (n * 2));
  for (let y = 0; y < A; y++) {
    const o = y * (L * 3 + 1);
    linhas[o] = 0;
    for (let x = 0; x < L; x++) {
      const i = Math.floor(x / (largura * 2));
      const naBarra = x % (largura * 2) >= largura / 2 && x % (largura * 2) < largura * 1.5;
      const altura = 40 + ((i * 29 + semente * 17) % 60) + i * 22;
      const cor = naBarra && y >= A - 20 - altura && y < A - 20
        ? (i === n - 1 ? destaque : barra)
        : y === A - 20
        ? barra
        : fundo;
      linhas.set(cor, o + 1 + x * 3);
    }
  }
  const cabecalho = new Uint8Array(13);
  const v = new DataView(cabecalho.buffer);
  v.setUint32(0, L);
  v.setUint32(4, A);
  cabecalho[8] = 8; // bits por canal
  cabecalho[9] = 2; // RGB
  const assinatura = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const partes = [
    assinatura,
    bloco('IHDR', cabecalho),
    bloco('IDAT', await zlib(linhas)),
    bloco('IEND', new Uint8Array()),
  ];
  const total = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  let pos = 0;
  for (const p of partes) {
    total.set(p, pos);
    pos += p.length;
  }
  return total;
}
