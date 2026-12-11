// Fase 2B (H7.3): "Sugerir paleta a partir da imagem", no navegador, sem servidor e sem
// biblioteca. A imagem é reduzida para ~64 × 64 num canvas; as cores são agrupadas em OKLab
// (k-médias, k = 5), sem quase-brancos, quase-pretos e cinzas. A dominante vira a principal;
// a mais distante em matiz, com croma suficiente, vira o destaque; a base é a principal com
// luminosidade 0,975 e croma baixo. Depois, a principal escurece e o destaque clareia até
// passarem no contraste.
import {
  contraste,
  distanciaDeMatiz,
  hexParaOklch,
  oklabParaOklch,
  oklchParaHex,
  rgbParaOklab,
  type Oklab,
  type Oklch,
} from '../../lib/cor';
import { PALETAS, type CoresDaPaleta, type PaletaPronta } from '../../lib/paletas';

export type Sugestao =
  { ok: true; cores: CoresDaPaleta } | { ok: false; motivo: 'sem-cor'; proxima: PaletaPronta };

const K = 5;
const CROMA_MINIMO = 0.04;
const CROMA_DO_DESTAQUE = 0.06;

/** Cores aproveitáveis (sem transparente, quase-branco, quase-preto e cinza). */
function coresUteis(rgba: Uint8ClampedArray): Oklab[] {
  const out: Oklab[] = [];
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if ((rgba[i + 3] as number) < 128) continue;
    const lab = rgbParaOklab([
      (rgba[i] as number) / 255,
      (rgba[i + 1] as number) / 255,
      (rgba[i + 2] as number) / 255,
    ]);
    const c = Math.hypot(lab.a, lab.b);
    if (lab.l > 0.93 || lab.l < 0.18 || c < CROMA_MINIMO) continue;
    out.push(lab);
  }
  return out;
}

const distancia = (x: Oklab, y: Oklab) => Math.hypot(x.l - y.l, x.a - y.a, x.b - y.b);

/** k-médias determinístico: começa pelos pontos mais distantes entre si (k-means++ sem sorteio). */
export function kMedias(pontos: Oklab[], k = K, voltas = 15): { centro: Oklab; tamanho: number }[] {
  if (pontos.length === 0) return [];
  const centros: Oklab[] = [pontos[0] as Oklab];
  while (centros.length < Math.min(k, pontos.length)) {
    let melhor = pontos[0] as Oklab;
    let maior = -1;
    for (const p of pontos) {
      const d = Math.min(...centros.map((c) => distancia(p, c)));
      if (d > maior) {
        maior = d;
        melhor = p;
      }
    }
    if (maior <= 1e-6) break;
    centros.push(melhor);
  }
  let grupos: number[] = [];
  for (let v = 0; v < voltas; v++) {
    grupos = pontos.map((p) => {
      let idx = 0;
      let menor = Infinity;
      centros.forEach((c, i) => {
        const d = distancia(p, c);
        if (d < menor) {
          menor = d;
          idx = i;
        }
      });
      return idx;
    });
    centros.forEach((_, i) => {
      const membros = pontos.filter((_, j) => grupos[j] === i);
      if (membros.length === 0) return;
      centros[i] = {
        l: membros.reduce((s, p) => s + p.l, 0) / membros.length,
        a: membros.reduce((s, p) => s + p.a, 0) / membros.length,
        b: membros.reduce((s, p) => s + p.b, 0) / membros.length,
      };
    });
  }
  return centros
    .map((centro, i) => ({ centro, tamanho: grupos.filter((g) => g === i).length }))
    .filter((g) => g.tamanho > 0)
    .sort((x, y) => y.tamanho - x.tamanho);
}

/** Paleta pronta mais próxima da cor média da imagem (quando não há cor aproveitável). */
function prontaMaisProxima(rgba: Uint8ClampedArray): PaletaPronta {
  let soma = { l: 0, a: 0, b: 0 };
  let n = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if ((rgba[i + 3] as number) < 128) continue;
    const lab = rgbParaOklab([
      (rgba[i] as number) / 255,
      (rgba[i + 1] as number) / 255,
      (rgba[i + 2] as number) / 255,
    ]);
    soma = { l: soma.l + lab.l, a: soma.a + lab.a, b: soma.b + lab.b };
    n++;
  }
  const media = n ? oklabParaOklch({ l: soma.l / n, a: soma.a / n, b: soma.b / n }) : null;
  const croma = media?.c ?? 0;
  // Imagem cinza: a paleta mais neutra (grafite); senão, a de matiz mais perto da média.
  if (!media || croma < 0.02) return PALETAS.find((p) => p.id === 'grafite') as PaletaPronta;
  return [...PALETAS].sort(
    (x, y) =>
      distanciaDeMatiz(hexParaOklch(x.principal).h, media.h) -
      distanciaDeMatiz(hexParaOklch(y.principal).h, media.h),
  )[0] as PaletaPronta;
}

/** Escurece a principal e clareia o destaque até passarem no contraste. */
function ajustarContraste(principal: Oklch, destaque: Oklch, base: Oklch): CoresDaPaleta {
  const p = { ...principal };
  const d = { ...destaque };
  const baseHex = oklchParaHex(base);
  // Texto claro (a base) sobre o botão principal: ≥ 4,5:1.
  while (contraste(oklchParaHex(p), baseHex) < 4.6 && p.l > 0.08) p.l -= 0.01;
  // Texto escuro sobre o destaque: ≥ 4,5:1 (a tinta tem luminosidade 0,22).
  const tinta = oklchParaHex({ l: 0.22, c: p.c * 0.6, h: p.h });
  while (contraste(oklchParaHex(d), tinta) < 4.6 && d.l < 0.97) d.l += 0.01;
  return { base: baseHex, principal: oklchParaHex(p), destaque: oklchParaHex(d) };
}

export function sugerirPaletaDosPixels(rgba: Uint8ClampedArray): Sugestao {
  const uteis = coresUteis(rgba);
  const total = rgba.length / 4;
  if (uteis.length < Math.max(8, total * 0.03)) {
    return { ok: false, motivo: 'sem-cor', proxima: prontaMaisProxima(rgba) };
  }
  const grupos = kMedias(uteis).map((g) => ({ ...g, lch: oklabParaOklch(g.centro) }));
  const principal = (grupos[0] as (typeof grupos)[number]).lch;
  const candidatos = grupos.slice(1).filter((g) => g.lch.c >= CROMA_DO_DESTAQUE);
  const destaque: Oklch = candidatos.length
    ? [...candidatos].sort(
        (x, y) => distanciaDeMatiz(y.lch.h, principal.h) - distanciaDeMatiz(x.lch.h, principal.h),
      )[0]!.lch
    : // Uma cor só: o destaque é o complemento, claro e suave.
      { l: 0.8, c: 0.1, h: (principal.h + 150) % 360 };
  const base: Oklch = {
    l: 0.975,
    c: Math.min(Math.max(principal.c * 0.1, 0.005), 0.012),
    h: principal.h,
  };
  return {
    ok: true,
    cores: ajustarContraste(principal, { ...destaque, l: Math.max(destaque.l, 0.7) }, base),
  };
}

/** No navegador: reduz a imagem para ~64 × 64 e lê os pixels. */
export async function sugerirPaletaDaImagem(imagem: Blob): Promise<Sugestao> {
  const bitmap = await createImageBitmap(imagem);
  const lado = 64;
  const escala = Math.min(lado / bitmap.width, lado / bitmap.height, 1);
  const w = Math.max(1, Math.round(bitmap.width * escala));
  const h = Math.max(1, Math.round(bitmap.height * escala));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Sem canvas');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  return sugerirPaletaDosPixels(ctx.getImageData(0, 0, w, h).data);
}
