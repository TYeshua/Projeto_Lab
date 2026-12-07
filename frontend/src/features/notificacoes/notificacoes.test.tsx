import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components';
import { AuthContext, type AuthState } from '../auth/AuthContext';

const rpc = vi.fn();
vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return { ...original, db: () => ({ rpc }) };
});

const { NotificacoesPage } = await import('./NotificacoesPage');

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'eu' } as User,
  recovering: false,
  signOut: async () => undefined,
};

function abrir() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AuthContext.Provider value={auth}>
        <ToastProvider>
          <MemoryRouter>
            <NotificacoesPage />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('T-UI-2A-G2 · notificações', () => {
  afterEach(cleanup);
  beforeEach(() => {
    rpc.mockReset();
    rpc.mockImplementation(async (nome: string) => {
      if (nome === 'my_notifications') {
        return {
          data: [
            {
              id: 'n1',
              kind: 'RELATORIO_ATRASADO',
              title: 'Relatório atrasado',
              body: 'Plano: Modelo hidráulico.',
              created_at: '2026-10-05T15:00:00Z',
              read_at: null,
              lab_id: 'lab',
              link: '/planos/p1/relatorios/s1',
            },
            {
              id: 'n2',
              kind: 'MENCAO',
              title: 'Ana mencionou você',
              body: null,
              created_at: '2026-10-01T15:00:00Z',
              read_at: '2026-10-02T10:00:00Z',
              lab_id: 'lab',
              link: null,
            },
          ],
          error: null,
        };
      }
      if (nome === 'list_my_announcements') {
        return {
          data: [
            {
              id: 'a1',
              lab_id: 'lab',
              lab_name: 'LASP',
              title: 'Seminário na sexta',
              body: 'Auditório 2.',
              severity: 'IMPORTANT',
              created_at: '2026-10-04T12:00:00Z',
              is_read: false,
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
  });

  it('um só lugar: notificações do app e avisos do mural, as não lidas primeiro', async () => {
    abrir();
    expect(await screen.findByRole('link', { name: 'Relatório atrasado' })).toHaveAttribute(
      'href',
      '/planos/p1/relatorios/s1',
    );
    expect(screen.getByText('Seminário na sexta')).toBeInTheDocument();
    expect(screen.getByText('Aviso importante')).toBeInTheDocument();
    // A já lida só aparece em "Todas".
    expect(screen.queryByText('Ana mencionou você')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Todas' }));
    expect(screen.getByText('Ana mencionou você')).toBeInTheDocument();
  });

  it('marcar como lida chama a RPC certa para cada tipo de item', async () => {
    abrir();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Marcar como lida: Relatório atrasado' }),
    );
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('mark_notification_read', { p_notification: 'n1' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como lida: Seminário na sexta' }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('mark_announcement_read', { p_announcement: 'a1' }),
    );
  });
});
