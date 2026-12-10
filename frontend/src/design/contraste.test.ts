// T-UI-01 · Contraste dos tokens (WCAG 2.1): texto ≥ 4,5:1; controles, foco e quadrados da
// grade de prazos ≥ 3:1. Lê os tokens direto do index.css, nos temas claro e escuro.
// CONTRASTE_TABELA=1 grava a tabela em docs/design/contraste.md (usada no relatório da fase).

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { converter, formatHex, parse, wcagContrast } from 'culori';

const paraOklch = converter('oklch');
const converterOklch = (hex: string) => {
  const o = paraOklch(parse(hex)!)!;
  return { l: o.l, c: o.c ?? 0 };
};
import { describe, expect, it } from 'vitest';
import { PALETAS, gerarTokens } from '../lib/paletas';
import { contraste as contrasteDoApp, hexParaOklch } from '../lib/cor';

const AQUI = dirname(fileURLToPath(import.meta.url));
const CSS = readFileSync(join(AQUI, '..', 'index.css'), 'utf8');

type Tokens = Record<string, string>;

function bloco(seletor: string): string {
  const i = CSS.indexOf(seletor);
  if (i < 0) throw new Error(`Bloco ${seletor} não encontrado no index.css`);
  const ini = CSS.indexOf('{', i);
  let nivel = 0;
  for (let j = ini; j < CSS.length; j++) {
    if (CSS[j] === '{') nivel++;
    if (CSS[j] === '}') nivel--;
    if (nivel === 0) return CSS.slice(ini + 1, j);
  }
  throw new Error(`Bloco ${seletor} sem fechamento`);
}

function declaracoes(texto: string): Tokens {
  const out: Tokens = {};
  for (const m of texto.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g))
    out[m[1] as string] = (m[2] as string).trim();
  return out;
}

const CLARO = declaracoes(bloco(':root {'));
const ESCURO_ATRIBUTO = declaracoes(bloco(":root[data-tema='escuro'] {"));
const ESCURO_SISTEMA = declaracoes(bloco(":root:not([data-tema='claro']) {"));
const ESCURO: Tokens = { ...CLARO, ...ESCURO_ATRIBUTO };

function resolver(tokens: Tokens, nome: string, profundidade = 0): string {
  const valor = tokens[nome];
  if (!valor) throw new Error(`Token --${nome} não existe`);
  const ref = /^var\(--([a-z0-9-]+)\)$/.exec(valor);
  if (ref && profundidade < 5) return resolver(tokens, ref[1] as string, profundidade + 1);
  return valor;
}

function contraste(tokens: Tokens, frente: string, fundo: string): number {
  const a = parse(resolver(tokens, frente));
  const b = parse(resolver(tokens, fundo));
  if (!a || !b) throw new Error(`Cor inválida em ${frente} ou ${fundo}`);
  return wcagContrast(a, b);
}

interface Par {
  frente: string;
  fundo: string;
  minimo: 4.5 | 3;
  uso: string;
}

const TEXTO = 4.5 as const;
const CONTROLE = 3 as const;

/** Pares de uso da seção 4.2. Os mesmos nomes valem nos dois temas. */
const PARES: Par[] = [
  { frente: 'tinta', fundo: 'gelo', minimo: TEXTO, uso: 'Texto principal' },
  { frente: 'tinta', fundo: 'gelo-superficie', minimo: TEXTO, uso: 'Texto em campos e painéis' },
  { frente: 'tinta', fundo: 'gelo-2', minimo: TEXTO, uso: 'Texto em linha com hover' },
  { frente: 'tinta', fundo: 'gelo-3', minimo: TEXTO, uso: 'Texto em item selecionado' },
  { frente: 'tinta-suave', fundo: 'gelo', minimo: TEXTO, uso: 'Texto secundário' },
  { frente: 'tinta-suave', fundo: 'gelo-superficie', minimo: TEXTO, uso: 'Dica de campo' },
  { frente: 'tinta-suave', fundo: 'gelo-2', minimo: TEXTO, uso: 'Cabeçalho de tabela' },
  { frente: 'tinta-suave', fundo: 'gelo-3', minimo: TEXTO, uso: 'Botão desativado' },
  { frente: 'petroleo-link', fundo: 'gelo', minimo: TEXTO, uso: 'Link' },
  { frente: 'petroleo-link', fundo: 'gelo-superficie', minimo: TEXTO, uso: 'Link em painel' },
  { frente: 'petroleo-link', fundo: 'gelo-2', minimo: TEXTO, uso: 'Link em linha com hover' },
  { frente: 'sobre-petroleo', fundo: 'faixa', minimo: TEXTO, uso: 'Título na faixa do cabeçalho' },
  { frente: 'sobre-petroleo-suave', fundo: 'faixa', minimo: TEXTO, uso: 'Contexto na faixa' },
  {
    frente: 'sobre-petroleo',
    fundo: 'faixa-escura',
    minimo: TEXTO,
    uso: 'Item ativo na barra lateral',
  },
  {
    frente: 'sobre-petroleo-suave',
    fundo: 'faixa-escura',
    minimo: TEXTO,
    uso: 'Itens da barra lateral',
  },
  { frente: 'sobre-acao', fundo: 'petroleo', minimo: TEXTO, uso: 'Botão principal' },
  { frente: 'sobre-acao', fundo: 'petroleo-hover', minimo: TEXTO, uso: 'Botão principal (hover)' },
  { frente: 'sobre-pessego', fundo: 'pessego', minimo: TEXTO, uso: 'Botão "sua vez"' },
  { frente: 'tinta', fundo: 'pessego-tint', minimo: TEXTO, uso: 'Painel "Relatório da vez"' },
  { frente: 'tinta-suave', fundo: 'pessego-tint', minimo: TEXTO, uso: 'Contexto no painel da vez' },
  { frente: 'petroleo-link', fundo: 'petroleo-tint', minimo: TEXTO, uso: 'Status validado' },
  { frente: 'aguardando-texto', fundo: 'aguardando-tint', minimo: TEXTO, uso: 'Status aguardando' },
  { frente: 'ajuste-texto', fundo: 'ajuste-tint', minimo: TEXTO, uso: 'Status ajuste pedido' },
  { frente: 'atrasado-texto', fundo: 'atrasado-tint', minimo: TEXTO, uso: 'Status atrasado' },
  { frente: 'desvio-texto', fundo: 'desvio-tint', minimo: TEXTO, uso: 'Status desvio de escopo' },
  { frente: 'atrasado-texto', fundo: 'gelo', minimo: TEXTO, uso: 'Mensagem de erro do campo' },
  { frente: 'atrasado-texto', fundo: 'gelo-superficie', minimo: TEXTO, uso: 'Botão perigo' },
  { frente: 'linha-forte', fundo: 'gelo', minimo: CONTROLE, uso: 'Borda de campo e checkbox' },
  { frente: 'linha-forte', fundo: 'gelo-superficie', minimo: CONTROLE, uso: 'Borda de campo' },
  { frente: 'foco', fundo: 'gelo', minimo: CONTROLE, uso: 'Anel de foco' },
  { frente: 'foco', fundo: 'gelo-superficie', minimo: CONTROLE, uso: 'Anel de foco em painel' },
  { frente: 'petroleo', fundo: 'gelo', minimo: CONTROLE, uso: 'Grade: validado e borda da vez' },
  { frente: 'aguardando-texto', fundo: 'gelo', minimo: CONTROLE, uso: 'Grade: borda aguardando' },
  { frente: 'ajuste-texto', fundo: 'gelo', minimo: CONTROLE, uso: 'Grade: borda ajuste' },
  { frente: 'atrasado-texto', fundo: 'gelo', minimo: CONTROLE, uso: 'Grade: borda atrasado' },
  { frente: 'desvio-texto', fundo: 'gelo', minimo: CONTROLE, uso: 'Grade: borda desvio' },
  { frente: 'linha-forte', fundo: 'gelo-2', minimo: CONTROLE, uso: 'Grade: futuro (tracejado)' },
  {
    frente: 'pessego',
    fundo: 'faixa-escura',
    minimo: CONTROLE,
    uso: 'Indicador ativo na navegação',
  },
  { frente: 'pessego', fundo: 'faixa', minimo: CONTROLE, uso: 'Contador da fila na barra' },
];

function linhaTabela(tema: string, tokens: Tokens, p: Par): string {
  const r = contraste(tokens, p.frente, p.fundo);
  const hex = (n: string) => formatHex(parse(resolver(tokens, n))) ?? '';
  const ok = r >= p.minimo ? 'ok' : 'FALHA';
  return `| ${tema} | ${p.uso} | \`${p.frente}\` ${hex(p.frente)} | \`${p.fundo}\` ${hex(p.fundo)} | ${r
    .toFixed(2)
    .replace('.', ',')}:1 | ${String(p.minimo).replace('.', ',')}:1 | ${ok} |`;
}

describe('T-UI-01 · contraste dos tokens', () => {
  it('os dois blocos do tema escuro (sistema e manual) têm os mesmos valores', () => {
    expect(ESCURO_SISTEMA).toEqual(ESCURO_ATRIBUTO);
  });

  for (const [tema, tokens] of [
    ['claro', CLARO],
    ['escuro', ESCURO],
  ] as const) {
    for (const p of PARES) {
      it(`${tema}: ${p.uso} (${p.frente} sobre ${p.fundo}) ≥ ${p.minimo}:1`, () => {
        expect(contraste(tokens, p.frente, p.fundo)).toBeGreaterThanOrEqual(p.minimo);
      });
    }
  }

  it('pêssego nunca é texto: nenhum par usa pessego como frente de texto', () => {
    expect(PARES.filter((p) => p.frente === 'pessego' && p.minimo === TEXTO)).toEqual([]);
  });

  // Fase 2B (H7): cada paleta pronta, gerada a partir das três cores, passa em todos os pares.
  for (const paleta of PALETAS) {
    const gerada = gerarTokens(paleta);
    for (const [tema, tokens] of [
      ['claro', { ...CLARO, ...gerada.claro }],
      ['escuro', { ...ESCURO, ...gerada.escuro }],
    ] as const) {
      it(`paleta ${paleta.nome} (${tema}): todos os pares passam`, () => {
        const falhas = PARES.filter((p) => contraste(tokens, p.frente, p.fundo) < p.minimo).map(
          (p) => `${p.uso}: ${contraste(tokens, p.frente, p.fundo).toFixed(2)}`,
        );
        expect(falhas).toEqual([]);
      });
    }
  }

  it('paletas: a conta de cor do app bate com o culori', () => {
    for (const hex of ['#053c4b', '#f4c1a5', '#ffffff', '#000000', '#8fd3b6']) {
      const nosso = hexParaOklch(hex);
      const ref = converterOklch(hex);
      expect(nosso.l).toBeCloseTo(ref.l, 3);
      expect(nosso.c).toBeCloseTo(ref.c, 3);
    }
    expect(contrasteDoApp('#053c4b', '#f2f8fa')).toBeCloseTo(
      wcagContrast(parse('#053c4b')!, parse('#f2f8fa')!),
      3,
    );
  });

  it.runIf(process.env.CONTRASTE_TABELA === '1')('grava docs/design/contraste.md', () => {
    const linhas = [
      '# Contraste dos tokens (T-UI-01)',
      '',
      'Gerado por `CONTRASTE_TABELA=1 npx vitest run src/design/contraste.test.ts`. Texto ≥ 4,5:1; controles, foco e grade ≥ 3:1.',
      '',
      '| Tema | Uso | Frente | Fundo | Contraste | Mínimo | Resultado |',
      '|---|---|---|---|---|---|---|',
      ...PARES.map((p) => linhaTabela('claro', CLARO, p)),
      ...PARES.map((p) => linhaTabela('escuro', ESCURO, p)),
      '',
    ];
    writeFileSync(
      join(AQUI, '..', '..', '..', 'docs', 'design', 'contraste.md'),
      linhas.join('\n'),
    );
  });
});
