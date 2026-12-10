// Fase 2B (H6): recorte do logo (quadrado, mostrado redondo) e do banner (4:1) no navegador.
// Funções puras: a tela e o canvas usam as mesmas contas.

export type TipoDeImagem = 'logo' | 'banner';

export const PROPORCAO: Record<TipoDeImagem, number> = { logo: 1, banner: 4 };
/** Tamanho final em WebP: logo 512 × 512; banner 1584 × 396, como no LinkedIn. */
export const SAIDA: Record<TipoDeImagem, { largura: number; altura: number }> = {
  logo: { largura: 512, altura: 512 },
  banner: { largura: 1584, altura: 396 },
};
/** Limites do bucket "laboratorios" (o banco confere de novo). */
export const LIMITE_BYTES: Record<TipoDeImagem, number> = {
  logo: 1024 * 1024,
  banner: 2 * 1024 * 1024,
};
export const ZOOM_MAXIMO = 4;

/** Zoom (1 = maior recorte que cabe) e posição do recorte, de 0 a 1 em cada eixo (0,5 = centro). */
export interface Enquadramento {
  zoom: number;
  x: number;
  y: number;
}

export const ENQUADRAMENTO_INICIAL: Enquadramento = { zoom: 1, x: 0.5, y: 0.5 };

export interface Recorte {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

const limitar = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/** Parte da imagem original (em pixels) que vai para a saída. */
export function areaDeRecorte(
  largura: number,
  altura: number,
  proporcao: number,
  e: Enquadramento,
): Recorte {
  const zoom = limitar(e.zoom, 1, ZOOM_MAXIMO);
  const cabeLargura = largura / altura > proporcao;
  const baseL = cabeLargura ? altura * proporcao : largura;
  const baseA = cabeLargura ? altura : largura / proporcao;
  const sw = baseL / zoom;
  const sh = baseA / zoom;
  return {
    sx: (largura - sw) * limitar(e.x, 0, 1),
    sy: (altura - sh) * limitar(e.y, 0, 1),
    sw,
    sh,
  };
}

/**
 * Arrastar a imagem dentro da moldura: dx e dy em pixels da moldura (para a direita e para
 * baixo). A imagem acompanha o dedo, então o recorte anda para o lado contrário.
 */
export function mover(
  e: Enquadramento,
  dx: number,
  dy: number,
  larguraDaMoldura: number,
  largura: number,
  altura: number,
  proporcao: number,
): Enquadramento {
  const r = areaDeRecorte(largura, altura, proporcao, e);
  const escala = r.sw / Math.max(larguraDaMoldura, 1);
  const folgaX = largura - r.sw;
  const folgaY = altura - r.sh;
  return {
    zoom: e.zoom,
    x: folgaX > 0 ? limitar(e.x - (dx * escala) / folgaX, 0, 1) : 0.5,
    y: folgaY > 0 ? limitar(e.y - (dy * escala) / folgaY, 0, 1) : 0.5,
  };
}

/** Posição e tamanho da imagem (em pixels da moldura) para a pré-visualização. */
export function estiloDaPrevia(
  largura: number,
  altura: number,
  proporcao: number,
  e: Enquadramento,
  larguraDaMoldura: number,
) {
  const r = areaDeRecorte(largura, altura, proporcao, e);
  const escala = larguraDaMoldura / r.sw;
  return {
    largura: largura * escala,
    altura: altura * escala,
    esquerda: -r.sx * escala,
    topo: -r.sy * escala,
  };
}

/** Caminho no bucket: um nome novo a cada troca. */
export function caminhoDaImagem(labId: string, tipo: TipoDeImagem, uuid: string): string {
  return `${labId}/${tipo}-${uuid}.webp`;
}
