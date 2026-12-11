// Fase 2B (H7): escolha de paleta, aplicação na página (com a cópia local para abrir sem
// piscar) e a resolução da escolha (pronta, própria, do laboratório, padrão).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aplicarPaleta, aplicarPaletaGuardada, faixaDaPaleta } from '../../lib/paletaNaTela';
import { PALETAS, coresDaEscolha, cssDaPaleta } from '../../lib/paletas';
import { EscolherPaleta } from './EscolherPaleta';

beforeEach(() => {
  window.localStorage.clear();
  aplicarPaleta({ css: null });
});
afterEach(cleanup);

const paleta = (id: string) => PALETAS.find((p) => p.id === id)!;
const FLORESTA = paleta('floresta');

describe('Fase 2B — H7 paletas', () => {
  it('T-FE-2B-H7e: as oito paletas aparecem, com a padrão marcada, e a troca avisa a escolha', () => {
    const mudar = vi.fn();
    render(
      <EscolherPaleta
        nome="t"
        valor={null}
        onMudar={mudar}
        rotuloSugerir="Sugerir paleta a partir da foto"
        imagemParaSugerir={null}
      />,
    );
    expect(screen.getAllByRole('radio')).toHaveLength(8);
    expect(screen.getByRole('radio', { name: 'Petróleo e pêssego (padrão)' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Floresta e areia' }));
    expect(mudar).toHaveBeenCalledWith({ tipo: 'pronta', id: 'floresta' });
    // Sem a foto, não há de onde sugerir.
    expect(screen.getByRole('button', { name: 'Sugerir paleta a partir da foto' })).toBeDisabled();
    expect(screen.queryByRole('radio', { name: 'Paleta do laboratório' })).toBeNull();
  });

  it('T-FE-2B-H7f: "Paleta do laboratório" e "Própria" aparecem quando existem', () => {
    render(
      <EscolherPaleta
        nome="t"
        valor={{
          tipo: 'propria',
          base: FLORESTA.base,
          principal: FLORESTA.principal,
          destaque: FLORESTA.destaque,
        }}
        onMudar={() => undefined}
        paletaDoLaboratorio={{ tipo: 'pronta', id: 'marinho' }}
        rotuloSugerir="Sugerir"
        imagemParaSugerir={null}
      />,
    );
    expect(screen.getByRole('radio', { name: 'Paleta do laboratório' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Própria' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Ajustar as cores' }));
    expect(screen.getByLabelText('Principal (30%)')).toHaveValue(FLORESTA.principal.toLowerCase());
  });

  it('T-FE-2B-H7g: a paleta entra na página e fica guardada para a próxima abertura', () => {
    const p = cssDaPaleta(PALETAS[2]!);
    aplicarPaleta({ css: p.css, faixa: p.faixa });
    expect(document.documentElement.hasAttribute('data-paleta')).toBe(true);
    expect(document.getElementById('paleta-do-app')?.textContent).toBe(p.css);
    expect(faixaDaPaleta()).toEqual(p.faixa);

    // Simula uma nova abertura: tira da página e lê do aparelho.
    document.getElementById('paleta-do-app')?.remove();
    document.documentElement.removeAttribute('data-paleta');
    aplicarPaletaGuardada();
    expect(document.getElementById('paleta-do-app')?.textContent).toBe(p.css);

    aplicarPaleta({ css: null });
    expect(document.getElementById('paleta-do-app')).toBeNull();
    expect(window.localStorage.getItem('lab-manager:paleta')).toBeNull();
  });

  it('T-FE-2B-H7h: o CSS cobre o claro, o escuro do sistema e o escuro escolhido', () => {
    const { css } = cssDaPaleta(PALETAS[1]!);
    expect(css).toContain(':root[data-paleta]{');
    expect(css).toContain(
      "@media (prefers-color-scheme: dark){:root[data-paleta]:not([data-tema='claro'])",
    );
    expect(css).toContain(":root[data-paleta][data-tema='escuro']{");
    // As cores de estado não mudam com a paleta.
    expect(css).not.toContain('--atrasado');
  });

  it('T-FE-2B-H7i: resolução da escolha', () => {
    expect(coresDaEscolha(null)).toBeNull();
    expect(coresDaEscolha({ tipo: 'pronta', id: 'petroleo' })).toBeNull();
    expect(coresDaEscolha({ tipo: 'pronta', id: 'vinho' })?.principal).toBe(
      paleta('vinho').principal,
    );
    expect(
      coresDaEscolha({ tipo: 'laboratorio' }, { tipo: 'pronta', id: 'marinho' })?.principal,
    ).toBe(paleta('marinho').principal);
    expect(coresDaEscolha({ tipo: 'laboratorio' }, null)).toBeNull();
  });
});
