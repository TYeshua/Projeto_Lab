import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthState } from '../auth/AuthContext';
import { destinoDepoisDoLogin } from '../auth/authRedirect';
import { clearPendingInvite, readPendingInvite, savePendingInvite } from './pendingInvite';

const rpc = vi.fn();
vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return { ...original, db: () => ({ rpc }) };
});

const { InvitePage } = await import('./InvitePage');

function auth(user: Partial<User> | null): AuthState {
  return {
    loading: false,
    session: null,
    user: user as User | null,
    recovering: false,
    signOut: async () => undefined,
  };
}

function renderInvite(user: Partial<User> | null, entrada: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={auth(user)}>
        <MemoryRouter initialEntries={[entrada]}>
          <Routes>
            <Route path="/convite/:codigo" element={<InvitePage />} />
            <Route path="/cadastro" element={<p>Tela de cadastro</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('T-FE-1A-04: convite pendente', () => {
  beforeEach(() => {
    localStorage.clear();
    rpc.mockReset();
  });

  it('guarda o código e manda para o cadastro quando ninguém entrou', async () => {
    renderInvite(null, '/convite/Abc234XYZ987');
    expect(await screen.findByText('Tela de cadastro')).toBeTruthy();
    expect(readPendingInvite()).toBe('Abc234XYZ987');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('depois do cadastro o convite guardado é aceito sozinho e apagado', async () => {
    savePendingInvite('Abc234XYZ987');
    // O login/cadastro manda para /convite/<código> por causa do convite pendente…
    const destino = destinoDepoisDoLogin(null, readPendingInvite());
    expect(destino).toBe('/convite/Abc234XYZ987');

    rpc.mockResolvedValue({
      data: { project_title: 'Projeto Alfa', lab_name: 'Lab A', status: 'PENDING' },
      error: null,
    });
    // …e a página de convite, já com o usuário logado, chama accept_invite.
    renderInvite({ id: 'u1' }, destino);
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('accept_invite', { p_code: 'Abc234XYZ987' }),
    );
    expect(await screen.findByText(/Aguardando aprovação do coordenador/)).toBeTruthy();
    expect(readPendingInvite()).toBeNull();
  });

  it('mostra a mensagem genérica do banco para convite inválido', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: 'Convite inválido ou expirado.', code: 'P0001' },
    });
    renderInvite({ id: 'u1' }, '/convite/QUALQUER23456');
    expect(await screen.findByText('Convite inválido ou expirado.')).toBeTruthy();
  });

  it('o convite guardado expira em 24 h', () => {
    savePendingInvite('Abc234XYZ987', localStorage, 0);
    expect(readPendingInvite(localStorage, 24 * 60 * 60 * 1000 - 1)).toBe('Abc234XYZ987');
    expect(readPendingInvite(localStorage, 24 * 60 * 60 * 1000 + 1)).toBeNull();
    clearPendingInvite();
  });
});
