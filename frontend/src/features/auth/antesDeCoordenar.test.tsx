import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SituacaoDuasEtapas } from '../../lib/duasEtapas';
import { AntesDeCoordenar } from './AntesDeCoordenar';

const situacao: { data: SituacaoDuasEtapas | null; refetch: () => Promise<unknown> } = {
  data: null,
  refetch: () => Promise.resolve(),
};

vi.mock('./duasEtapasApi', () => ({ useSituacaoDuasEtapas: () => situacao }));
vi.mock('./CadastroDuasEtapas', () => ({
  CadastroDuasEtapas: ({
    onIniciar,
    onConcluir,
  }: {
    onIniciar: () => void;
    onConcluir: () => void;
  }) => (
    <div>
      <p>cadastro do aplicativo</p>
      <button onClick={onIniciar}>iniciar</button>
      <button onClick={onConcluir}>concluir</button>
    </div>
  ),
}));

const base: SituacaoDuasEtapas = {
  aal: 'aal1',
  has_verified_factor: false,
  required: false,
  reasons: [],
  grace_until: null,
  blocked: false,
  recovery_codes_left: 0,
};

describe('T-FE-2A-A4g: cadastro do 2FA antes de criar laboratório', () => {
  it('mantém os códigos de recuperação na tela até "Concluir", mesmo com o fator já ativo', () => {
    situacao.data = base;
    const { container, rerender } = render(
      <AntesDeCoordenar>
        <p>formulário do laboratório</p>
      </AntesDeCoordenar>,
    );
    const tela = within(container);
    expect(tela.queryByText('formulário do laboratório')).toBeNull();
    fireEvent.click(tela.getByText('iniciar'));

    // A situação é relida (foco na janela, por exemplo) e já mostra o fator ativo.
    situacao.data = { ...base, has_verified_factor: true, recovery_codes_left: 10 };
    rerender(
      <AntesDeCoordenar>
        <p>formulário do laboratório</p>
      </AntesDeCoordenar>,
    );
    expect(tela.getByText('cadastro do aplicativo')).toBeTruthy();

    fireEvent.click(tela.getByText('concluir'));
    expect(tela.getByText('formulário do laboratório')).toBeTruthy();
  });

  it('sem resposta do banco (demonstração), mostra o formulário', () => {
    situacao.data = null;
    const { container } = render(
      <AntesDeCoordenar>
        <p>formulário do laboratório</p>
      </AntesDeCoordenar>,
    );
    expect(within(container).getByText('formulário do laboratório')).toBeTruthy();
  });
});
