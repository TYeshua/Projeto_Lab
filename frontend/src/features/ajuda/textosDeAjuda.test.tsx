// Fase 2B (H8): o botão "?" de ajuda. Cada chave usada no código existe nos textos e vice-versa;
// cada texto tem de 2 a 4 passos e aponta para uma seção que existe no manual; o painel abre
// com o texto do papel da pessoa.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { slug } from '../../lib/slug';
import { TEXTOS_DE_AJUDA, textoPara, type IdDoManual } from './textosDeAjuda';

let coordena = false;
vi.mock('../../shell/navegacao', () => ({
  usePapeis: () => ({ coordena, supervisiona: false }),
}));

const { Ajuda } = await import('./Ajuda');

const AQUI = dirname(fileURLToPath(import.meta.url));
const SRC = join(AQUI, '..', '..');

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

/** Chaves usadas no código: <Ajuda chave="…"> e chaveDeAjuda('…'). */
function chavesUsadas(): Set<string> {
  const usadas = new Set<string>();
  for (const arquivo of arquivos(SRC)) {
    const texto = readFileSync(arquivo, 'utf8');
    for (const m of texto.matchAll(/<Ajuda\b[^>]*?\bchave="([^"]+)"/g)) usadas.add(m[1] as string);
    for (const m of texto.matchAll(/chaveDeAjuda\(\s*'([^']+)'\s*\)/g)) usadas.add(m[1] as string);
  }
  return usadas;
}

function secoesDoManual(id: IdDoManual): Set<string> {
  const texto = readFileSync(join(AQUI, 'manuais', `${id}.md`), 'utf8');
  return new Set([...texto.matchAll(/^#{2,3} (.+)$/gm)].map((m) => slug((m[1] as string).trim())));
}

afterEach(() => {
  cleanup();
  coordena = false;
});

describe('Fase 2B — H8 ajuda', () => {
  it('T-FE-2B-H8a: cada chave usada no código existe nos textos, e vice-versa', () => {
    const usadas = [...chavesUsadas()].sort();
    const textos = Object.keys(TEXTOS_DE_AJUDA).sort();
    expect(usadas).toEqual(textos);
  });

  it('T-FE-2B-H8b: as partes pedidas no prompt têm ajuda', () => {
    const minimo = [
      'inicio',
      'plano-dados',
      'plano-fundamentacao',
      'plano-escopo',
      'plano-metodologia',
      'plano-cronograma',
      'plano-referencias',
      'homologacao',
      'relatorio-periodico',
      'fila-de-revisao',
      'relatorio-geral',
      'quadro-de-tarefas',
      'demandas',
      'agenda',
      'avisos',
      'notificacoes',
      'mensagens',
      'bolsas',
      'egressos',
      'pessoas',
      'laboratorio',
      'convites',
      'perfil-curriculos',
      'perfil-seguranca',
      'perfil-aparencia',
      'perfil-notificacoes',
      'perfil-conexoes',
      'perfil-assistentes',
      'metricas',
    ];
    expect(minimo.filter((c) => !(c in TEXTOS_DE_AJUDA))).toEqual([]);
  });

  it('T-FE-2B-H8c: 2 a 4 passos, e "Ver no manual" leva a uma seção que existe', () => {
    const manuais = {
      bolsista: secoesDoManual('bolsista'),
      coordenacao: secoesDoManual('coordenacao'),
    };
    const problemas: string[] = [];
    for (const chave of Object.keys(TEXTOS_DE_AJUDA)) {
      for (const papel of [false, true]) {
        const t = textoPara(chave, papel)!;
        if (t.comoUsar.length < 2 || t.comoUsar.length > 4) problemas.push(`${chave}: passos`);
        if (!manuais[t.manual.id].has(slug(t.manual.secao))) {
          problemas.push(`${chave}: seção "${t.manual.secao}" não existe em ${t.manual.id}`);
        }
      }
    }
    expect(problemas).toEqual([]);
  });

  it('T-FE-2B-H8d: o botão tem rótulo, abre o painel e leva ao manual', async () => {
    render(
      <MemoryRouter>
        <Ajuda chave="mensagens" nome="Mensagens" />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ajuda: Mensagens' }));
    expect(await screen.findByText('O que é')).toBeInTheDocument();
    expect(screen.getByText('Como usar')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver no manual' })).toHaveAttribute(
      'href',
      '/ajuda?manual=bolsista#mensagens',
    );
  });

  it('T-FE-2B-H8e: para a coordenação, o texto e o manual da coordenação', async () => {
    coordena = true;
    render(
      <MemoryRouter>
        <Ajuda chave="mensagens" nome="Mensagens" />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ajuda: Mensagens' }));
    expect(await screen.findByText(/Conversa entre pesquisadores/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver no manual' })).toHaveAttribute(
      'href',
      '/ajuda?manual=coordenacao#mensagens',
    );
  });
});
