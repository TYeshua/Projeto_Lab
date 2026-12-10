// Fase 2B (H7.3): sugestão de paleta com imagens sintéticas (função pura, sem canvas).
import { describe, expect, it } from 'vitest';
import { contraste, distanciaDeMatiz, hexParaOklch } from '../../lib/cor';
import { gerarTokens } from '../../lib/paletas';
import { sugerirPaletaDosPixels } from './sugerirPaleta';

type Rgb = [number, number, number];

/** Imagem de 64 × 64 com faixas de cor nas proporções dadas. */
function imagem(partes: [Rgb, number][]): Uint8ClampedArray {
  const total = 64 * 64;
  const px = new Uint8ClampedArray(total * 4);
  let i = 0;
  for (const [cor, fracao] of partes) {
    const n = Math.round(total * fracao);
    for (let k = 0; k < n && i < total; k++, i++) px.set([...cor, 255], i * 4);
  }
  for (; i < total; i++) px.set([255, 255, 255, 255], i * 4);
  return px;
}

const AZUL: Rgb = [24, 72, 160];
const LARANJA: Rgb = [240, 140, 40];
const VERMELHO: Rgb = [190, 30, 45];

describe('Fase 2B — H7.3 sugerir paleta', () => {
  it('T-FE-2B-H7a: logo azul e laranja: principal azul, destaque laranja, contraste ok', () => {
    const s = sugerirPaletaDosPixels(
      imagem([
        [AZUL, 0.55],
        [LARANJA, 0.3],
      ]),
    );
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    const principal = hexParaOklch(s.cores.principal);
    const destaque = hexParaOklch(s.cores.destaque);
    expect(distanciaDeMatiz(principal.h, hexParaOklch('#1848a0').h)).toBeLessThan(15);
    expect(distanciaDeMatiz(destaque.h, hexParaOklch('#f08c28').h)).toBeLessThan(15);
    // Base clara, quase neutra, no matiz da principal.
    const base = hexParaOklch(s.cores.base);
    expect(base.l).toBeGreaterThan(0.96);
    expect(base.c).toBeLessThan(0.02);
    expect(contraste(s.cores.principal, s.cores.base)).toBeGreaterThanOrEqual(4.5);
  });

  it('T-FE-2B-H7b: foto em tons de cinza: sem cor aproveitável, sugere a paleta pronta mais próxima', () => {
    const cinzas = imagem([
      [[40, 40, 40], 0.3],
      [[120, 120, 120], 0.3],
      [[200, 200, 200], 0.3],
    ]);
    const s = sugerirPaletaDosPixels(cinzas);
    expect(s.ok).toBe(false);
    if (s.ok) return;
    expect(s.motivo).toBe('sem-cor');
    expect(s.proxima.id).toBe('grafite');
  });

  it('T-FE-2B-H7c: fundo branco com logo vermelho: o branco não conta e o destaque é o complemento', () => {
    const s = sugerirPaletaDosPixels(imagem([[VERMELHO, 0.12]]));
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(
      distanciaDeMatiz(hexParaOklch(s.cores.principal).h, hexParaOklch('#be1e2d').h),
    ).toBeLessThan(15);
    expect(
      distanciaDeMatiz(hexParaOklch(s.cores.destaque).h, hexParaOklch(s.cores.principal).h),
    ).toBeGreaterThan(100);
  });

  it('T-FE-2B-H7d: a paleta sugerida gera tokens que passam no contraste do texto principal', () => {
    const s = sugerirPaletaDosPixels(
      imagem([
        [AZUL, 0.55],
        [LARANJA, 0.3],
      ]),
    );
    if (!s.ok) throw new Error('sem sugestão');
    for (const t of Object.values(gerarTokens(s.cores))) {
      expect(contraste(t.tinta as string, t.gelo as string)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(t['sobre-acao'] as string, t.petroleo as string)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(contraste(t['sobre-pessego'] as string, t.pessego as string)).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });
});
