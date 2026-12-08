// Plano já em andamento: quem supervisiona dispensa prazos anteriores e registra o avanço anterior;
// o bolsista vê a nota da adesão, mas não os botões.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components';
import { AuthContext, type AuthState } from '../auth/AuthContext';
import type { ActivityDraft } from './planTypes';

const rpc = vi.fn();
let adesao: unknown = null;

function consulta() {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq']) q[m] = () => q;
  q.maybeSingle = () => Promise.resolve({ data: adesao, error: null });
  return q;
}

vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return { ...original, db: () => ({ rpc, from: consulta }) };
});

const { PlanoEmAndamento } = await import('./PlanoEmAndamento');

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'eu' } as User,
  recovering: false,
  signOut: async () => undefined,
};

function atividade(id: string, title: string, parent_id: string | null = null): ActivityDraft {
  return {
    id,
    step_id: null,
    title,
    category: 'METHODOLOGY',
    start_month: 1,
    end_month: 2,
    position: 1,
    parent_id,
    level: parent_id ? 'ATIVIDADE' : 'ETAPA',
    start_date: null,
    end_date: null,
    is_milestone: false,
  } as unknown as ActivityDraft;
}

const ATIVIDADES = [
  atividade('etapa', 'Desenvolvimento'),
  atividade('a1', 'Implementação do modelo', 'etapa'),
  atividade('a2', 'Testes de campo', 'etapa'),
];

let podeAjustar = true;

function abrir(declarado: Record<string, number> = {}) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AuthContext.Provider value={auth}>
        <ToastProvider>
          <MemoryRouter>
            <PlanoEmAndamento
              planId="w1"
              inicio="2026-09-01"
              atividades={ATIVIDADES}
              declarado={declarado}
            />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('Plano já em andamento', () => {
  afterEach(cleanup);
  beforeEach(() => {
    adesao = null;
    podeAjustar = true;
    rpc.mockReset();
    rpc.mockImplementation(async (nome: string) => {
      if (nome === 'can_adjust_ongoing_plan') return { data: podeAjustar, error: null };
      if (nome === 'set_plan_follow_from')
        return { data: { retirados: 3, recriados: 0 }, error: null };
      if (nome === 'set_activity_baselines') return { data: 1, error: null };
      return { data: null, error: null };
    });
  });

  it('a orientação dispensa os prazos anteriores com justificativa', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Plano já em andamento' }));
    const dialogo = await screen.findByRole('dialog');
    fireEvent.change(within(dialogo).getByLabelText('Acompanhar no lab-manager a partir de'), {
      target: { value: '2026-12-01' },
    });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Dispensar prazos anteriores' }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('set_plan_follow_from', {
        p_plan: 'w1',
        p_desde: '2026-12-01',
        p_justificativa: 'O plano começou antes de o laboratório usar o lab-manager.',
      }),
    );
    expect(await screen.findByText('3 prazo(s) anterior(es) dispensado(s).')).toBeTruthy();
  });

  it('o avanço anterior vale só para as atividades sem subatividades', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar avanço anterior' }));
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).queryByLabelText('Avanço de Desenvolvimento')).toBeNull();
    fireEvent.change(within(dialogo).getByLabelText('Avanço de Implementação do modelo'), {
      target: { value: '90' },
    });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Salvar avanço anterior' }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('set_activity_baselines', {
        p_plan: 'w1',
        p_avancos: [{ atividade: 'a1', avanco: 90 }],
        p_justificativa:
          'Trabalho feito antes de o plano entrar no lab-manager, conferido pela orientação.',
      }),
    );
  });

  it('o bolsista vê a nota da adesão, mas não os botões', async () => {
    podeAjustar = false;
    adesao = {
      plan_id: 'w1',
      follow_from: '2026-12-01',
      waived_slots: 3,
      note: 'O plano começou em setembro.',
      set_at: '2026-12-07T12:00:00Z',
    };
    abrir({ a1: 90 });
    expect(await screen.findByText(/Acompanhado no lab-manager desde/)).toBeTruthy();
    expect(screen.getByText(/Parte do progresso foi declarada na adesão/)).toBeTruthy();
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('can_adjust_ongoing_plan', { p_plan: 'w1' }),
    );
    expect(screen.queryByRole('button', { name: 'Plano já em andamento' })).toBeNull();
  });
});
