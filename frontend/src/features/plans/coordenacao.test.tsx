// Fase 2B (H1): painel da coordenação no plano, ciência do bolsista e situações da coordenação.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components';
import { AuthContext, type AuthState } from '../auth/AuthContext';
import type { PlanMeta } from './planTypes';

const rpc = vi.fn();
let pessoas: unknown[] = [];

function consulta() {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'neq', 'order', 'limit']) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown) =>
    Promise.resolve({ data: pessoas, error: null }).then(ok);
  return q;
}

vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return { ...original, db: () => ({ rpc, from: consulta }) };
});

const { PainelDaCoordenacao } = await import('./PainelDaCoordenacao');
const { CienciaDoPlano } = await import('./CienciaDoPlano');
const { StatusChangeCard } = await import('./StatusChangeCard');
const { rowToLoadedPlan } = await import('./planApi');

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'eu' } as User,
  recovering: false,
  signOut: async () => undefined,
};

function montar(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

function plano(extra: Partial<PlanMeta>): PlanMeta {
  return {
    id: 'p1',
    project_id: 'proj',
    researcher_id: 'b1',
    created_by: null,
    status: 'APPROVED',
    updated_at: '2026-12-01T00:00:00Z',
    report_frequency: 'MONTHLY',
    due_weekday: null,
    due_day_of_month: 10,
    require_image: false,
    project: null,
    researcher: { full_name: 'Bolsista', academic_level: 'IC' },
    ...extra,
  };
}

beforeEach(() => {
  rpc.mockReset();
  pessoas = [];
});
afterEach(cleanup);

describe('Fase 2B — H1 na tela', () => {
  it('T-FE-2B-H1a: alteração pendente pede motivo e registra a versão', async () => {
    rpc.mockResolvedValue({ data: { version_number: 3 }, error: null });
    montar(
      <PainelDaCoordenacao
        meta={plano({})}
        inicio="2026-09-01"
        fim="2027-08-31"
        alteracoesPendentes
      />,
    );
    expect(screen.getByText('Alterações da coordenação ainda não registradas')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar alteração' }));
    expect(
      await screen.findByText('Explique a alteração em pelo menos 10 caracteres.'),
    ).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('O que mudou e por quê'), {
      target: { value: 'Objetivo específico 2 reescrito com o grupo.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar alteração' }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('coordinator_publish_plan_changes', {
        p_plan: 'p1',
        p_reason: 'Objetivo específico 2 reescrito com o grupo.',
      }),
    );
  });

  it('T-FE-2B-H1b: "Enviar já homologado" só no plano criado pela coordenação', () => {
    const { unmount } = montar(
      <PainelDaCoordenacao
        meta={plano({ status: 'DRAFT', created_by: null })}
        inicio="2026-09-01"
        fim="2027-08-31"
        alteracoesPendentes={false}
      />,
    );
    expect(screen.queryByText('Enviar já homologado')).toBeNull();
    unmount();
    montar(
      <PainelDaCoordenacao
        meta={plano({ status: 'DRAFT', created_by: 'coord' })}
        inicio=""
        fim=""
        alteracoesPendentes={false}
      />,
    );
    expect(screen.getByText('Enviar já homologado')).toBeInTheDocument();
    expect(screen.getByText(/Preencha o início e o término/)).toBeInTheDocument();
  });

  it('T-FE-2B-H1c: plano aguardando o bolsista mostra o link do convite', () => {
    montar(
      <PainelDaCoordenacao
        meta={plano({
          status: 'DRAFT',
          created_by: 'coord',
          researcher_id: null,
          researcher: null,
          pending_invite: {
            code: 'AbCdEfGh2345',
            expires_at: '2099-01-01T00:00:00Z',
            invited_email: 'nova@lab.local',
          },
        })}
        inicio=""
        fim=""
        alteracoesPendentes={false}
      />,
    );
    expect(screen.getByText('Aguardando o bolsista')).toBeInTheDocument();
    expect(screen.getByText(/\/convite\/AbCdEfGh2345$/)).toBeInTheDocument();
    expect(screen.getByText('nova@lab.local')).toBeInTheDocument();
  });

  it('T-FE-2B-H1d: o bolsista dá ciência da alteração', async () => {
    rpc.mockImplementation(async (nome: string) =>
      nome === 'my_pending_plan_acknowledgements'
        ? {
            data: [
              {
                plan_id: 'p1',
                plan_title: 'Plano',
                version_number: 2,
                reason: 'Frequência passou a semanal.',
                created_at: '2026-12-09T12:00:00Z',
              },
            ],
            error: null,
          }
        : { data: true, error: null },
    );
    montar(<CienciaDoPlano planId="p1" />);
    expect(await screen.findByText(/Frequência passou a semanal\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Estou ciente' }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('acknowledge_plan_change', { p_plan: 'p1', p_version: 2 }),
    );
  });

  it('T-FE-2B-H1f: o plano lido do banco mantém quem criou e o convite pendente', () => {
    const { meta } = rowToLoadedPlan({
      ...plano({ researcher_id: null, researcher: null }),
      created_by: 'coord',
      pending_invite: {
        code: 'AbCdEfGh2345',
        expires_at: '2099-01-01T00:00:00Z',
        invited_email: null,
      },
    } as unknown as Parameters<typeof rowToLoadedPlan>[0]);
    expect(meta.created_by).toBe('coord');
    expect(meta.pending_invite?.code).toBe('AbCdEfGh2345');
  });

  it('T-FE-2B-H1e: a coordenação passa entre todas as situações; o supervisor, só as de antes', () => {
    const { unmount } = montar(<StatusChangeCard planId="p1" status="COMPLETED" comoCoordenacao />);
    const opcoes = screen.getAllByRole('option').map((o) => o.textContent);
    expect(opcoes).toContain('Homologado (em andamento)');
    expect(opcoes).not.toContain('Concluído');
    unmount();
    const { container } = montar(<StatusChangeCard planId="p1" status="COMPLETED" />);
    expect(container.textContent).toBe('');
  });
});
