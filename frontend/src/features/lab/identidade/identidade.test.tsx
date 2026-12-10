// Fase 2B (H6): recorte (contas puras), logo e banner com e sem imagem, e a seção da coordenação.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../../components';

const rpc = vi.fn();
const assinar = vi.fn();
const remover = vi.fn();
let linha: Record<string, unknown> | null = null;

vi.mock('../../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../lib/db')>();
  return {
    ...original,
    db: () => ({
      rpc,
      from: () => ({
        select: () => ({
          eq: () => ({ maybeSingle: () => Promise.resolve({ data: linha, error: null }) }),
        }),
      }),
      storage: {
        from: () => ({
          createSignedUrl: (caminho: string) => {
            assinar(caminho);
            return Promise.resolve({ data: { signedUrl: `https://x/${caminho}` }, error: null });
          },
          remove: (caminhos: string[]) => {
            remover(caminhos);
            return Promise.resolve({ data: null, error: null });
          },
        }),
      },
    }),
  };
});

const { areaDeRecorte, mover, estiloDaPrevia, caminhoDaImagem } = await import('./recorte');
const { LogoDoLab, BannerDoLab } = await import('./MarcaDoLab');
const { IdentidadeDoLaboratorio } = await import('./IdentidadeDoLaboratorio');

function montar(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  rpc.mockReset();
  assinar.mockReset();
  remover.mockReset();
  linha = null;
});
afterEach(cleanup);

describe('Fase 2B — H6 recorte', () => {
  it('T-FE-2B-H6a: o recorte cabe na imagem, centralizado, e o zoom aproxima', () => {
    expect(areaDeRecorte(2000, 1000, 1, { zoom: 1, x: 0.5, y: 0.5 })).toEqual({
      sx: 500,
      sy: 0,
      sw: 1000,
      sh: 1000,
    });
    expect(areaDeRecorte(1000, 1000, 4, { zoom: 1, x: 0.5, y: 0.5 })).toEqual({
      sx: 0,
      sy: 375,
      sw: 1000,
      sh: 250,
    });
    expect(areaDeRecorte(1000, 1000, 1, { zoom: 2, x: 0, y: 1 })).toEqual({
      sx: 0,
      sy: 500,
      sw: 500,
      sh: 500,
    });
    // Zoom fora da faixa fica entre 1 e 4.
    expect(areaDeRecorte(1000, 1000, 1, { zoom: 9, x: 0.5, y: 0.5 }).sw).toBe(250);
  });

  it('T-FE-2B-H6b: arrastar move a imagem com o dedo e para nas bordas', () => {
    const e = { zoom: 1, x: 0.5, y: 0.5 };
    // Imagem larga no logo: arrastar para a direita mostra mais da esquerda.
    const direita = mover(e, 100, 0, 400, 2000, 1000, 1);
    expect(direita.x).toBeLessThan(0.5);
    expect(mover(e, 10_000, 0, 400, 2000, 1000, 1).x).toBe(0);
    expect(mover(e, -10_000, 0, 400, 2000, 1000, 1).x).toBe(1);
    // Sem folga na altura, o eixo vertical não anda.
    expect(direita.y).toBe(0.5);
  });

  it('T-FE-2B-H6c: a pré-visualização usa a mesma conta do recorte', () => {
    const p = estiloDaPrevia(4000, 1000, 4, { zoom: 1, x: 0.5, y: 0.5 }, 400);
    expect(p).toEqual({ largura: 400, altura: 100, esquerda: -0, topo: -0 });
    expect(caminhoDaImagem('lab', 'banner', 'u')).toBe('lab/banner-u.webp');
  });
});

describe('Fase 2B — H6 logo e banner', () => {
  it('T-FE-2B-H6d: sem imagem, iniciais no logo e cor de destaque no banner', () => {
    montar(
      <BannerDoLab
        lab={{ id: 'l', name: 'Laboratório Poços', logo_path: null, banner_path: null }}
      />,
    );
    expect(screen.getByText('LP')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByTestId('banner-do-lab').innerHTML).toContain('bg-pessego');
    expect(assinar).not.toHaveBeenCalled();
  });

  it('T-FE-2B-H6e: com imagem, pede a URL assinada e mostra por cima das iniciais', async () => {
    const { container } = montar(
      <LogoDoLab lab={{ name: 'Laboratório Poços', logo_path: 'l/logo-1.webp' }} />,
    );
    await waitFor(() =>
      expect(container.querySelector('img')?.getAttribute('src')).toBe('https://x/l/logo-1.webp'),
    );
    expect(assinar).toHaveBeenCalledWith('l/logo-1.webp');
  });

  it('T-FE-2B-H6f: a coordenação troca e remove; remover apaga o arquivo antigo', async () => {
    linha = { id: 'l', name: 'Lab', logo_path: null, banner_path: 'l/banner-1.webp' };
    rpc.mockResolvedValue({ data: 'l/banner-1.webp', error: null });
    montar(<IdentidadeDoLaboratorio labId="l" />);
    expect(await screen.findByRole('button', { name: 'Remover banner' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar logo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trocar banner' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remover logo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remover banner' }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('set_lab_image', {
        p_lab: 'l',
        p_tipo: 'banner',
        p_path: null,
      }),
    );
    await waitFor(() => expect(remover).toHaveBeenCalledWith(['l/banner-1.webp']));
  });
});
