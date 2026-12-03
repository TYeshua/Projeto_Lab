// Proporção 60/30/10 (seção 10.3 da Fase 1D): lê as capturas das telas de trabalho no tema
// claro, classifica cada pixel pela família do token mais próximo em OKLCH e falha se alguma
// tela sair das faixas da seção 4.2.
//
// Biblioteca usada por scripts/design/proporcao_cores.mjs (linha de comando) e pelo
// teste T-UI-12 (tests/visual/regressao.telas.ts).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { converter, differenceEuclidean, parse } from 'culori';
import { PNG } from 'pngjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Telas de trabalho (seção 10): as páginas de texto ficam de fora. */
export const TELAS_DE_TRABALHO = [
  'inicio-pesquisador',
  'inicio-supervisor',
  'inicio-coordenacao',
  'fila',
  'revisao',
  'formulario-relatorio',
  'editor-plano',
  'laboratorio',
  'projeto',
  'metricas',
  'perfil',
];

/** Telas com algo "da vez" de quem as abre: valem as faixas completas (decisão 2.1, Fase 1E). */
export const TELAS_DA_VEZ = ['inicio-pesquisador', 'inicio-supervisor', 'fila', 'revisao'];

/** Faixas completas da seção 4.2 da Fase 1D. */
export const FAIXAS = {
  gelo: [55, 68],
  petroleo: [24, 36],
  pessego: [5, 12],
  status: [0, 8],
};

/**
 * Demais telas de trabalho: pêssego só como teto, sem piso (um botão ocupa menos de 1% da
 * tela, e o pêssego continua sendo só "sua vez").
 */
export const FAIXAS_DEMAIS = {
  gelo: [55, 70],
  petroleo: [24, 40],
  pessego: [0, 12],
  status: [0, 8],
};

export function faixasDaTela(tela) {
  return TELAS_DA_VEZ.includes(tela) ? FAIXAS : FAIXAS_DEMAIS;
}

/** Família de cada token do tema claro. */
function familia(nome) {
  if (/^(gelo|linha|sobre-petroleo$|sobre-acao)/.test(nome)) return 'gelo';
  if (/^(petroleo|tinta|sobre-petroleo-suave|sobre-pessego|faixa|foco)/.test(nome))
    return 'petroleo';
  if (/^pessego/.test(nome)) return 'pessego';
  if (/^(aguardando|ajuste|atrasado|desvio)-/.test(nome)) return 'status';
  return null;
}

/** Tokens do primeiro bloco :root (tema claro) de src/index.css, com var() resolvido. */
function lerTokens() {
  const css = readFileSync(join(RAIZ, 'src/index.css'), 'utf8');
  const bloco = css.slice(css.indexOf(':root'), css.indexOf('@media (prefers-color-scheme: dark)'));
  const brutos = Object.fromEntries(
    [...bloco.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
  );
  const resolver = (v, n = 0) => {
    const m = v.match(/^var\(--([a-z0-9-]+)\)$/);
    return m && n < 5 ? resolver(brutos[m[1]] ?? '', n + 1) : v;
  };
  const tokens = [];
  for (const [nome, valor] of Object.entries(brutos)) {
    const fam = familia(nome);
    const cor = fam ? parse(resolver(valor)) : null;
    if (fam && cor) tokens.push({ nome, familia: fam, oklch: converter('oklch')(cor) });
  }
  return tokens;
}

const TOKENS = lerTokens();
const paraOklch = converter('oklch');
const distancia = differenceEuclidean('oklch');

/** Classifica uma captura PNG (caminho ou Buffer); devolve a porcentagem de cada família. */
export function medir(captura) {
  const png = PNG.sync.read(typeof captura === 'string' ? readFileSync(captura) : captura);
  const cache = new Map();
  const contagem = { gelo: 0, petroleo: 0, pessego: 0, status: 0 };
  const total = png.width * png.height;
  for (let i = 0; i < png.data.length; i += 4) {
    const chave = (png.data[i] << 16) | (png.data[i + 1] << 8) | png.data[i + 2];
    let fam = cache.get(chave);
    if (!fam) {
      const cor = paraOklch({
        mode: 'rgb',
        r: png.data[i] / 255,
        g: png.data[i + 1] / 255,
        b: png.data[i + 2] / 255,
      });
      let melhor = Infinity;
      for (const t of TOKENS) {
        const d = distancia(cor, t.oklch);
        if (d < melhor) {
          melhor = d;
          fam = t.familia;
        }
      }
      // Longe de todos os tokens (fotos, ilustrações): conta como "status e imagens".
      if (melhor > 0.12) fam = 'status';
      cache.set(chave, fam);
    }
    contagem[fam]++;
  }
  return Object.fromEntries(Object.entries(contagem).map(([k, v]) => [k, (v / total) * 100]));
}

/** Famílias fora da faixa da seção 4.2. */
export function foraDaFaixa(pct, tela) {
  const faixas = faixasDaTela(tela);
  return Object.keys(faixas).filter((f) => pct[f] < faixas[f][0] || pct[f] > faixas[f][1]);
}
