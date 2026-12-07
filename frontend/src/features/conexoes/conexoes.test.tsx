// IA-4: agenda Google em Meu perfil e chamada na criação de reunião (T-CX-B08).
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import type { ReactNode } from 'react';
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

const { AgendaGoogle } = await import('./AgendaGoogle');
const { CriarEventoDialog } = await import('../agenda/CriarItensDialogs');

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'eu' } as User,
  recovering: false,
  signOut: async () => undefined,
};

function abrir(no: ReactNode, rota = '/perfil') {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AuthContext.Provider value={auth}>
        <ToastProvider>
          <MemoryRouter initialEntries={[rota]}>{no}</MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const GOOGLE = {
  provider: 'GOOGLE',
  account_email: 'coord@gmail.com',
  scopes: ['https://www.googleapis.com/auth/calendar.events'],
  status: 'ATIVA',
  teams_available: false,
  created_at: '2026-12-07T12:00:00Z',
  updated_at: '2026-12-07T12:00:00Z',
};

let conexoes: unknown[] = [];

describe('IA-4 · agenda Google', () => {
  const assign = vi.fn();
  afterEach(cleanup);
  beforeEach(() => {
    vi.stubGlobal('location', { ...window.location, assign });
    assign.mockReset();
    invoke.mockReset();
    conexoes = [];
    rpc.mockReset();
    rpc.mockImplementation(async (nome: string) => {
      if (nome === 'my_connections') return { data: conexoes, error: null };
      if (nome === 'list_lab_members_for_picker' || nome.startsWith('list_'))
        return { data: [], error: null };
      return { data: null, error: null };
    });
  });

  it('sem conexão: mostra o consentimento e abre o Google pelo endereço da função', async () => {
    invoke.mockResolvedValue({
      data: { url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' },
      error: null,
    });
    abrir(<AgendaGoogle />);
    fireEvent.click(await screen.findByRole('button', { name: 'Conectar agenda Google' }));
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByText(/Não lemos seus outros eventos/)).toBeTruthy();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Continuar no Google' }));
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?x=1'),
    );
    expect(invoke).toHaveBeenCalledWith('conexoes-oauth/iniciar', { method: 'POST', body: {} });
  });

  it('conectada: mostra a conta e desconecta pela função', async () => {
    conexoes = [GOOGLE];
    invoke.mockResolvedValue({ data: { ok: true }, error: null });
    abrir(<AgendaGoogle />);
    expect(await screen.findByText('coord@gmail.com')).toBeTruthy();
    expect(screen.getByText('Conectada')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Desconectar' }));
    const dialogo = await screen.findByRole('dialog');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Desconectar' }));
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith('conexoes-oauth/desconectar', {
        method: 'POST',
        body: {},
      }),
    );
  });

  it('volta do Google com ?conexao=ok avisa que conectou', async () => {
    conexoes = [GOOGLE];
    abrir(<AgendaGoogle />, '/perfil?conexao=ok');
    expect(await screen.findByText('Agenda Google conectada.')).toBeTruthy();
  });

  it('T-CX-B08: sem agenda Google, o Meet fica desabilitado com o motivo; Teams também', async () => {
    abrir(
      <CriarEventoDialog
        aberto
        onFechar={() => undefined}
        scopes={{
          labs: [{ id: 'l1', name: 'LASP', timezone: 'America/Belem', can_lab_wide: true }],
          projects: [],
        }}
      />,
    );
    const meet = (await screen.findByLabelText(/Google Meet/)) as HTMLInputElement;
    expect(meet.disabled).toBe(true);
    expect(screen.getByText('Conecte sua agenda Google em Meu perfil → Conexões.')).toBeTruthy();
    expect((screen.getByLabelText(/Microsoft Teams/) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText('Ainda não disponível no lab-manager.')).toBeTruthy();
    expect(screen.queryByLabelText('Enviar convite por e-mail aos participantes')).toBeNull();
  });

  it('com agenda Google, o Meet fica disponível e aparecem os convites', async () => {
    conexoes = [GOOGLE];
    abrir(
      <CriarEventoDialog
        aberto
        onFechar={() => undefined}
        scopes={{
          labs: [{ id: 'l1', name: 'LASP', timezone: 'America/Belem', can_lab_wide: true }],
          projects: [],
        }}
      />,
    );
    await waitFor(() =>
      expect((screen.getByLabelText(/Google Meet/) as HTMLInputElement).disabled).toBe(false),
    );
    expect(
      (screen.getByLabelText('Enviar convite por e-mail aos participantes') as HTMLInputElement)
        .checked,
    ).toBe(true);
  });
});
