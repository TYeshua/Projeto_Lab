import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { lerManual, slug } from './markdown';
import textoBolsista from './manuais/bolsista.md?raw';
import textoCoordenacao from './manuais/coordenacao.md?raw';
import { TAMANHO_DAS_IMAGENS } from './manuais/imagens';

const EXEMPLO = `Abertura com **negrito**.

## 1. Primeiro passo

Texto com _itálico_ e *outro itálico*.

![Tela de exemplo](/manuais/b03-inicio.webp)
_Tela 1 — Legenda da tela._

1. Primeiro item
2. Segundo item, com sublista:
   - **Papel**: pesquisador.
   - **Usos**: até 500.

| Situação | O que fazer |
| --- | --- |
| Perdi o prazo. | Envie mesmo assim. |
`;

describe('leitor dos manuais', () => {
  it('monta o sumário com os títulos ##', () => {
    const { secoes } = lerManual(EXEMPLO);
    expect(secoes).toEqual([{ id: '1-primeiro-passo', titulo: '1. Primeiro passo' }]);
    expect(slug('Agenda, reuniões e avisos')).toBe('agenda-reunioes-e-avisos');
  });

  it('mostra figura com legenda, lista com sublista e tabela', () => {
    render(<div>{lerManual(EXEMPLO).blocos}</div>);
    const figura = screen.getByRole('figure');
    expect(within(figura).getByRole('img', { name: 'Tela de exemplo' })).toHaveAttribute('width');
    expect(within(figura).getByText('Tela 1 — Legenda da tela.')).toBeTruthy();
    const listas = screen.getAllByRole('list');
    expect(listas[0]?.tagName).toBe('OL');
    expect(within(listas[0]!).getByText(/Usos/)).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'Perdi o prazo.' })).toBeTruthy();
    expect(screen.getByText('itálico').tagName).toBe('EM');
  });

  it('cada imagem dos manuais tem o tamanho registrado (sem salto ao carregar)', () => {
    for (const texto of [textoBolsista, textoCoordenacao]) {
      const imagens = [...texto.matchAll(/!\[[^\]]*\]\(\/manuais\/([\w.-]+)\)/g)].map((m) => m[1]);
      expect(imagens.length).toBeGreaterThan(15);
      for (const nome of imagens) expect(TAMANHO_DAS_IMAGENS[nome!], nome).toBeDefined();
    }
  });
});
