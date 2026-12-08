// IA-4b: a notificação abre a Agenda no dia da reunião, e quem marcou vê o envio ao Google.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components';
import { AuthContext, type AuthState } from '../auth/AuthContext';

const rpc = vi.fn();
const invoke = vi.fn();
vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return { ...original, db: () => ({ rpc, functions: { invoke } }) };
});

const { AgendaPage } = await import('./AgendaPage');

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'eu' } as User,
  recovering: false,
  signOut: async () => undefined,
};

const REUNIAO = {
  item_id: 'ev1',
  item_type: 'EVENT',
  subtype: 'MEETING',
  agenda_date: '2027-01-12',
  starts_at: '2027-01-12T17:00:00Z',
  ends_at: '2027-01-12T18:00:00Z',
  title: 'Alinhamento do plano',
  description: null,
  lab_id: 'l1',
  lab_name: 'LASP',
  lab_timezone: 'America/Belem',
  project_id: null,
  project_code: null,
  project_title: null,
  plan_id: null,
  status: null,
  priority: null,
  location: null,
  meeting_url: 'https://meet.google.com/abc-defg-hij',
  creator_name: 'Thiago',
  can_manage: true,
  people: [],
  link_to: null,
  updated_at: '2027-01-01T00:00:00Z',
  cancelled: false,
};

let situacao: Record<string, string> = {};

function abrir(rota: string) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AuthContext.Provider value={auth}>
        <ToastProvider>
          <MemoryRouter initialEntries={[rota]}>
            <AgendaPage />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('IA-4b · agenda e Google', () => {
  afterEach(cleanup);
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValue({ data: {}, error: null });
    rpc.mockReset();
    rpc.mockImplementation(async (nome: string, args: Record<string, unknown>) => {
      if (nome === 'my_agenda_items') {
        return {
          data:
            String(args.p_from) <= '2027-01-12' && String(args.p_to) >= '2027-01-12'
              ? [REUNIAO]
              : [],
          error: null,
        };
      }
      if (nome === 'my_events_sync_status') return { data: situacao, error: null };
      if (nome === 'retry_agenda_sync') return { data: null, error: null };
      if (nome === 'my_creatable_scopes') return { data: { labs: [], projects: [] }, error: null };
      return { data: [], error: null };
    });
  });

  it('a notificação abre a Agenda no dia da reunião', async () => {
    situacao = { ev1: 'SINCRONIZADO' };
    abrir('/agenda?dia=2027-01-12');
    expect(await screen.findByText('Alinhamento do plano')).toBeTruthy();
    expect(await screen.findByText('No seu Google Agenda')).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith('my_events_sync_status', { p_events: ['ev1'] });
  });

  it('falha no envio mostra "Tentar de novo", que recoloca na fila e chama o carteiro', async () => {
    situacao = { ev1: 'ERRO' };
    abrir('/agenda?dia=2027-01-12');
    expect(await screen.findByText('Não foi possível enviar ao Google')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('retry_agenda_sync', { p_event: 'ev1' }));
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith('agenda-sync', { method: 'POST', body: {} }),
    );
  });
});
