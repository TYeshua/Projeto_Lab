// Fase 2B (H7): paletas 60/30/10. Cada paleta tem base (60%: fundos e superfícies), principal
// (30%: barra lateral, cabeçalhos, botões principais, texto forte) e destaque (10%: o que é "da
// vez"). A partir delas sai a escala de tokens que o index.css usa, no claro e no escuro, com a
// luminosidade ajustada até cada par de uso passar no contraste (texto ≥ 4,5:1; controles ≥ 3:1).
// As cores de estado (aguardando, ajuste, atrasado, desvio) não mudam com a paleta.
import { contraste, hexParaOklch, oklchParaHex, type Oklch } from './cor';

export interface CoresDaPaleta {
  base: string;
  principal: string;
  destaque: string;
}

export interface PaletaPronta extends CoresDaPaleta {
  id: string;
  nome: string;
}

/** A primeira é a atual do app (padrão): não gera CSS, vale o index.css. */
export const PALETAS: readonly PaletaPronta[] = [
  {
    id: 'petroleo',
    nome: 'Petróleo e pêssego',
    base: '#F2F8FA',
    principal: '#053C4B',
    destaque: '#F4C1A5',
  },
  {
    id: 'grafite',
    nome: 'Grafite e âmbar',
    base: '#F5F5F4',
    principal: '#2B2F36',
    destaque: '#E8A33D',
  },
  {
    id: 'floresta',
    nome: 'Floresta e areia',
    base: '#F4F6F1',
    principal: '#1F4D3A',
    destaque: '#E3C98F',
  },
  {
    id: 'marinho',
    nome: 'Marinho e coral',
    base: '#F3F6FB',
    principal: '#1B2F5B',
    destaque: '#F08A6C',
  },
  {
    id: 'vinho',
    nome: 'Vinho e creme',
    base: '#FAF6F2',
    principal: '#5A1E2C',
    destaque: '#E9B872',
  },
  {
    id: 'ardosia',
    nome: 'Ardósia e menta',
    base: '#F2F5F7',
    principal: '#34495E',
    destaque: '#8FD3B6',
  },
  {
    id: 'terracota',
    nome: 'Terracota e salva',
    base: '#FBF7F3',
    principal: '#7A3B24',
    destaque: '#B5C9A8',
  },
  {
    id: 'ameixa',
    nome: 'Ameixa e lima',
    base: '#F7F5FA',
    principal: '#3D2A5C',
    destaque: '#C9E27A',
  },
];

export const PALETA_PADRAO = 'petroleo';

/** Escolha guardada no perfil (ou no laboratório, sem o tipo "laboratorio"). */
export type EscolhaDePaleta =
  { tipo: 'pronta'; id: string } | { tipo: 'laboratorio' } | ({ tipo: 'propria' } & CoresDaPaleta);

export type Tokens = Record<string, string>;

/** Pares de uso conferidos (os mesmos do T-UI-01, sem os de estado). */
interface Par {
  frente: string;
  fundo: string;
  minimo: number;
  /** Qual dos dois se move até passar. */
  ajustar: 'frente' | 'fundo';
}

const T = 4.5;
const C = 3;
const PARES: Par[] = [
  ...['gelo', 'gelo-superficie', 'gelo-2', 'gelo-3'].map((f) => ({
    frente: 'tinta',
    fundo: f,
    minimo: T,
    ajustar: 'frente' as const,
  })),
  ...['gelo', 'gelo-superficie', 'gelo-2', 'gelo-3', 'pessego-tint'].map((f) => ({
    frente: 'tinta-suave',
    fundo: f,
    minimo: T,
    ajustar: 'frente' as const,
  })),
  ...['gelo', 'gelo-superficie', 'gelo-2', 'petroleo-tint'].map((f) => ({
    frente: 'petroleo-link',
    fundo: f,
    minimo: T,
    ajustar: 'frente' as const,
  })),
  { frente: 'sobre-acao', fundo: 'petroleo', minimo: T, ajustar: 'fundo' },
  { frente: 'sobre-acao', fundo: 'petroleo-hover', minimo: T, ajustar: 'fundo' },
  { frente: 'sobre-petroleo', fundo: 'faixa', minimo: T, ajustar: 'fundo' },
  { frente: 'sobre-petroleo', fundo: 'faixa-escura', minimo: T, ajustar: 'fundo' },
  { frente: 'sobre-petroleo-suave', fundo: 'faixa', minimo: T, ajustar: 'frente' },
  { frente: 'sobre-petroleo-suave', fundo: 'faixa-escura', minimo: T, ajustar: 'frente' },
  { frente: 'sobre-pessego', fundo: 'pessego', minimo: T, ajustar: 'fundo' },
  { frente: 'tinta', fundo: 'pessego-tint', minimo: T, ajustar: 'fundo' },
  ...['gelo', 'gelo-superficie', 'gelo-2'].map((f) => ({
    frente: 'linha-forte',
    fundo: f,
    minimo: C,
    ajustar: 'frente' as const,
  })),
  { frente: 'foco', fundo: 'gelo', minimo: C, ajustar: 'frente' },
  { frente: 'foco', fundo: 'gelo-superficie', minimo: C, ajustar: 'frente' },
  { frente: 'petroleo', fundo: 'gelo', minimo: C, ajustar: 'frente' },
  { frente: 'pessego', fundo: 'faixa-escura', minimo: C, ajustar: 'frente' },
  { frente: 'pessego', fundo: 'faixa', minimo: C, ajustar: 'frente' },
];

/** Tokens que são o mesmo valor de outro (como no index.css). */
const APELIDOS: Record<'claro' | 'escuro', Record<string, string>> = {
  claro: {
    'sobre-petroleo': 'gelo',
    faixa: 'petroleo',
    'faixa-escura': 'petroleo-escuro',
    'faixa-borda': 'petroleo-escuro',
    'sobre-acao': 'gelo',
    'sobre-pessego': 'tinta',
    foco: 'petroleo',
  },
  escuro: { foco: 'pessego' },
};

const limitar = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const cor = (l: number, c: number, h: number): Oklch => ({ l, c: Math.max(c, 0), h });

function escalaClara(b: Oklch, p: Oklch, d: Oklch): Record<string, Oklch> {
  const lb = limitar(b.l, 0.955, 0.985);
  const cb = limitar(b.c, 0.002, 0.02);
  const lp = Math.min(p.l, 0.42);
  return {
    gelo: cor(lb, cb, b.h),
    'gelo-superficie': cor(Math.min(lb + 0.02, 0.995), cb * 0.4, b.h),
    'gelo-2': cor(lb - 0.02, cb * 1.3, b.h),
    'gelo-3': cor(lb - 0.045, cb * 1.6, b.h),
    linha: cor(lb - 0.09, cb * 1.7, b.h),
    'linha-forte': cor(0.58, Math.max(cb * 2.5, 0.015), b.h),
    petroleo: cor(lp, p.c, p.h),
    'petroleo-escuro': cor(lp - 0.06, p.c * 0.9, p.h),
    'petroleo-hover': cor(lp - 0.04, p.c * 0.95, p.h),
    tinta: cor(0.22, p.c * 0.6, p.h),
    'tinta-suave': cor(0.45, p.c * 0.5, p.h),
    'petroleo-link': cor(0.4, Math.min(p.c * 1.3, 0.14), p.h),
    'petroleo-tint': cor(0.94, 0.02, p.h),
    'sobre-petroleo-suave': cor(0.8, 0.025, b.h),
    pessego: cor(d.l, d.c, d.h),
    'pessego-tint': cor(0.955, 0.025, d.h),
  };
}

function escalaEscura(b: Oklch, p: Oklch, d: Oklch): Record<string, Oklch> {
  const cp = limitar(p.c * 0.8, 0.03, 0.09);
  return {
    gelo: cor(0.17, 0.02, p.h),
    'gelo-superficie': cor(0.205, 0.025, p.h),
    'gelo-2': cor(0.23, 0.027, p.h),
    'gelo-3': cor(0.26, 0.03, p.h),
    linha: cor(0.31, 0.03, p.h),
    'linha-forte': cor(0.53, 0.03, p.h),
    tinta: cor(0.955, 0.008, b.h),
    'tinta-suave': cor(0.76, 0.02, b.h),
    petroleo: cor(0.74, cp, p.h),
    'petroleo-hover': cor(0.8, cp, p.h),
    'petroleo-escuro': cor(0.14, 0.02, p.h),
    'petroleo-link': cor(0.8, cp, p.h),
    'petroleo-tint': cor(0.28, 0.04, p.h),
    'sobre-petroleo': cor(0.955, 0.008, b.h),
    'sobre-petroleo-suave': cor(0.76, 0.02, b.h),
    faixa: cor(0.14, 0.02, p.h),
    'faixa-escura': cor(0.14, 0.02, p.h),
    'faixa-borda': cor(0.31, 0.03, p.h),
    'sobre-acao': cor(0.17, 0.02, p.h),
    pessego: cor(d.l, d.c, d.h),
    'pessego-tint': cor(0.3, 0.045, d.h),
    'sobre-pessego': cor(0.17, 0.02, p.h),
  };
}

/** Resolve os apelidos e passa tudo para hex. */
function emHex(escala: Record<string, Oklch>, tema: 'claro' | 'escuro'): Tokens {
  const out: Tokens = {};
  for (const [nome, valor] of Object.entries(escala)) out[nome] = oklchParaHex(valor);
  for (const [nome, alvo] of Object.entries(APELIDOS[tema])) out[nome] = out[alvo] as string;
  return out;
}

/** Move a luminosidade dos tokens até todos os pares passarem (no máximo 12 voltas). */
function ajustar(escala: Record<string, Oklch>, tema: 'claro' | 'escuro'): Tokens {
  const raiz = (nome: string) => APELIDOS[tema][nome] ?? nome;
  for (let volta = 0; volta < 12; volta++) {
    let mudou = false;
    for (const par of PARES) {
      let hex = emHex(escala, tema);
      const alvo = raiz(par.ajustar === 'frente' ? par.frente : par.fundo);
      const outro = raiz(par.ajustar === 'frente' ? par.fundo : par.frente);
      const a = escala[alvo];
      const o = escala[outro];
      if (!a || !o) continue;
      // Afasta a luminosidade do outro lado do par.
      const passo = a.l >= o.l ? 0.01 : -0.01;
      let tentativas = 0;
      while (contraste(hex[par.frente] as string, hex[par.fundo] as string) < par.minimo + 0.05) {
        if (tentativas++ > 90 || a.l <= 0.02 || a.l >= 0.995) break;
        a.l = limitar(a.l + passo, 0.02, 0.995);
        hex = emHex(escala, tema);
        mudou = true;
      }
    }
    if (!mudou) break;
  }
  return emHex(escala, tema);
}

export function gerarTokens(p: CoresDaPaleta): { claro: Tokens; escuro: Tokens } {
  const b = hexParaOklch(p.base);
  const pr = hexParaOklch(p.principal);
  const d = hexParaOklch(p.destaque);
  return {
    claro: ajustar(escalaClara(b, pr, d), 'claro'),
    escuro: ajustar(escalaEscura(b, pr, d), 'escuro'),
  };
}

const declaracoes = (t: Tokens) =>
  Object.entries(t)
    .map(([k, v]) => `--${k}:${v};`)
    .join('');

/** CSS que sobrepõe os tokens do index.css (vale com <html data-paleta>). */
export function cssDaPaleta(p: CoresDaPaleta): {
  css: string;
  faixa: { claro: string; escuro: string };
} {
  const { claro, escuro } = gerarTokens(p);
  const css =
    `:root[data-paleta]{${declaracoes(claro)}}` +
    `@media (prefers-color-scheme: dark){:root[data-paleta]:not([data-tema='claro']){${declaracoes(escuro)}}}` +
    `:root[data-paleta][data-tema='escuro']{${declaracoes(escuro)}}`;
  return { css, faixa: { claro: claro.faixa as string, escuro: escuro.faixa as string } };
}

/** Cores de uma escolha (null = padrão do app). */
export function coresDaEscolha(
  e: EscolhaDePaleta | null | undefined,
  daLaboratorio?: EscolhaDePaleta | null,
): CoresDaPaleta | null {
  if (!e) return null;
  if (e.tipo === 'laboratorio') {
    return daLaboratorio && daLaboratorio.tipo !== 'laboratorio'
      ? coresDaEscolha(daLaboratorio)
      : null;
  }
  if (e.tipo === 'propria') return { base: e.base, principal: e.principal, destaque: e.destaque };
  if (e.id === PALETA_PADRAO) return null;
  const pronta = PALETAS.find((x) => x.id === e.id);
  return pronta
    ? { base: pronta.base, principal: pronta.principal, destaque: pronta.destaque }
    : null;
}
