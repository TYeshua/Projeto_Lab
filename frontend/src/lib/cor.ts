// Fase 2B (H7): conta de cor sem biblioteca no pacote do app. sRGB ↔ OKLab/OKLCH (Björn
// Ottosson) e contraste WCAG 2.1. Os testes conferem contra o culori (só de desenvolvimento).

export interface Oklch {
  l: number;
  c: number;
  h: number;
}
export interface Oklab {
  l: number;
  a: number;
  b: number;
}
type Rgb = [number, number, number];

const paraLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const deLinear = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexParaRgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Cor inválida: ${hex}`);
  const n = parseInt(m[1] as string, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbParaHex([r, g, b]: Rgb): string {
  const p = (v: number) =>
    Math.round(Math.min(Math.max(v, 0), 1) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${p(r)}${p(g)}${p(b)}`;
}

export function rgbParaOklab([r, g, b]: Rgb): Oklab {
  const lr = paraLinear(r);
  const lg = paraLinear(g);
  const lb = paraLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function oklabParaRgbLinear({ l: L, a, b }: Oklab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function oklabParaOklch({ l, a, b }: Oklab): Oklch {
  const c = Math.hypot(a, b);
  const h = (Math.atan2(b, a) * 180) / Math.PI;
  return { l, c, h: h < 0 ? h + 360 : h };
}

export function oklchParaOklab({ l, c, h }: Oklch): Oklab {
  const r = (h * Math.PI) / 180;
  return { l, a: c * Math.cos(r), b: c * Math.sin(r) };
}

export const hexParaOklch = (hex: string) => oklabParaOklch(rgbParaOklab(hexParaRgb(hex)));

const dentro = (rgb: Rgb) => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

/** OKLCH → hex, reduzindo o croma (mesma luminosidade e matiz) até caber no sRGB. */
export function oklchParaHex(cor: Oklch): string {
  const l = Math.min(Math.max(cor.l, 0), 1);
  let rgb = oklabParaRgbLinear(oklchParaOklab({ ...cor, l }));
  if (!dentro(rgb)) {
    let baixo = 0;
    let alto = cor.c;
    for (let i = 0; i < 24; i++) {
      const meio = (baixo + alto) / 2;
      const teste = oklabParaRgbLinear(oklchParaOklab({ l, c: meio, h: cor.h }));
      if (dentro(teste)) baixo = meio;
      else alto = meio;
    }
    rgb = oklabParaRgbLinear(oklchParaOklab({ l, c: baixo, h: cor.h }));
  }
  return rgbParaHex(rgb.map(deLinear) as Rgb);
}

/** Luminância relativa (WCAG 2.1). */
export function luminancia(hex: string): number {
  const [r, g, b] = hexParaRgb(hex).map(paraLinear) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Diferença entre matizes, em graus (0 a 180). */
export function distanciaDeMatiz(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}
