// Fase 2B (H5): preferências de e-mail no perfil e o descadastro de um clique.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components';
import { AuthContext, type AuthState } from '../auth/AuthContext';

const rpc = vi.fn();
const upsert = vi.fn();

vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return {
    ...original,
    db: () => ({
      rpc,
      from: () => ({
        upsert: (v: unknown) => {
          upsert(v);
          return Promise.resolve({ data: null, error: null });
        },
      }),
    }),
  };
});

const { EmailSection } = await import('./EmailSection');
const { DescadastrarPage } = await import('./DescadastrarPage');

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'eu' } as User,
  recovering: false,
  signOut: async () => undefined,
};

function montar(ui: ReactNode, rota = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <MemoryRouter initialEntries={[rota]}>{ui}</MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  rpc.mockReset();
  upsert.mockReset();
});
afterEach(cleanup);

describe('Fase 2B — H5 e-mail', () => {
  it('T-FE-2B-H5a: cada tipo mostra o modo atual, com o padrão marcado, e salva a troca', async () => {
    rpc.mockResolvedValue({
      data: [
        { kind: 'TAREFA_ATRIBUIDA', mode: 'NA_HORA', padrao: 'NA_HORA' },
        { kind: 'RELATORIO_VENCENDO', mode: 'RESUMO_DIARIO', padrao: 'RESUMO_DIARIO' },
        { kind: 'TIPO_FUTURO', mode: 'NA_HORA', padrao: 'NA_HORA' },
      ],
      error: null,
    });
    montar(<EmailSection />);
    const tarefa = await screen.findByLabelText('E-mail: Tarefa atribuída');
    expect((tarefa as HTMLSelectElement).value).toBe('NA_HORA');
    expect(screen.getAllByRole('option', { name: 'Na hora (padrão)' }).length).toBeGreaterThan(0);
    expect(screen.queryByText('TIPO_FUTURO')).toBeNull();
    fireEvent.change(tarefa, { target: { value: 'SO_NO_APP' } });
    await waitFor(() =>
      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({ user_id: 'eu', kind: 'TAREFA_ATRIBUIDA', mode: 'SO_NO_APP' }),
      ),
    );
  });

  it('T-FE-2B-H5b: o link de descadastro confirma o tipo', async () => {
    rpc.mockResolvedValue({ data: { ok: true, tipo: 'MENCAO' }, error: null });
    montar(<DescadastrarPage />, `/descadastrar?t=${'ab'.repeat(24)}`);
    expect(await screen.findByText(/não recebe mais este tipo de aviso/)).toBeInTheDocument();
    expect(screen.getByText(/Menção continua aparecendo no app/)).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith('email_unsubscribe', { p_token: 'ab'.repeat(24) });
  });

  it('T-FE-2B-H5c: link inválido diz que não vale', async () => {
    rpc.mockResolvedValue({ data: { ok: false }, error: null });
    montar(<DescadastrarPage />, '/descadastrar?t=x');
    expect(await screen.findByText('Este link de descadastro não vale.')).toBeInTheDocument();
  });
});
