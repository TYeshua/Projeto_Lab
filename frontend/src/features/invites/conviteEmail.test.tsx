// IA-4c: enviar o convite do projeto por e-mail, pelo Gmail de quem convida.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components';
import { AuthContext, type AuthState } from '../auth/AuthContext';
import { lerEmails } from './emails';

const rpc = vi.fn();
const invoke = vi.fn();
vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return { ...original, db: () => ({ rpc, functions: { invoke } }) };
});

const { EnviarConvitePorEmail } = await import('./EnviarConvitePorEmail');

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'eu' } as User,
  recovering: false,
  signOut: async () => undefined,
};

let escopos: string[] = [];

function abrir() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AuthContext.Provider value={auth}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/lab/l1/projetos/p1?aba=convites']}>
            <EnviarConvitePorEmail code="ConviteTeste23" aberto onFechar={() => undefined} />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('IA-4c · convite por e-mail', () => {
  afterEach(cleanup);
  beforeEach(() => {
    invoke.mockReset();
    rpc.mockReset();
    rpc.mockImplementation(async (nome: string) =>
      nome === 'my_connections'
        ? {
            data: [
              {
                provider: 'GOOGLE',
                account_email: 'coord@gmail.com',
                scopes: escopos,
                status: 'ATIVA',
                teams_available: false,
                created_at: '2026-12-07T12:00:00Z',
                updated_at: '2026-12-07T12:00:00Z',
              },
            ],
            error: null,
          }
        : { data: null, error: null },
    );
  });

  it('lê a lista colada (vírgula, ponto e vírgula, linhas)', () => {
    expect(lerEmails('a@x.com, b@x.com;c@x.com\nd@x.com  ')).toEqual([
      'a@x.com',
      'b@x.com',
      'c@x.com',
      'd@x.com',
    ]);
  });

  it('sem a permissão do Gmail: pede para permitir e volta para a página do projeto', async () => {
    escopos = ['https://www.googleapis.com/auth/calendar.events.owned'];
    vi.stubGlobal('location', { ...window.location, assign: vi.fn() });
    invoke.mockResolvedValue({ data: { url: 'https://accounts.google.com/x' }, error: null });
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Permitir envio pelo Gmail' }));
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith('conexoes-oauth/iniciar', {
        method: 'POST',
        body: { gmail: true, volta: '/lab/l1/projetos/p1?aba=convites' },
      }),
    );
  });

  it('com o Gmail permitido: envia para a lista e mostra o resultado', async () => {
    escopos = [
      'https://www.googleapis.com/auth/calendar.events.owned',
      'https://www.googleapis.com/auth/gmail.send',
    ];
    invoke.mockResolvedValue({
      data: { enviados: ['ana@x.com', 'bia@x.com'], falhas: [], recusados: [] },
      error: null,
    });
    abrir();
    const campo = await screen.findByLabelText('E-mails de quem você quer convidar');
    await waitFor(() => expect((campo as HTMLTextAreaElement).disabled).toBe(false));
    fireEvent.change(campo, { target: { value: 'ana@x.com, bia@x.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar para 2 pessoas' }));
    expect(await screen.findByText('Convite enviado para 2 pessoas.')).toBeTruthy();
    expect(invoke).toHaveBeenCalledWith('conexoes-oauth/enviar-convite', {
      method: 'POST',
      body: { code: 'ConviteTeste23', emails: ['ana@x.com', 'bia@x.com'] },
    });
  });
});
