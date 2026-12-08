// Ficha da pessoa: currículos (Lattes) e planos que quem vê já pode ver.
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components';
import { AuthContext, type AuthState } from '../auth/AuthContext';

let tabelas: Record<string, unknown> = {};

/** Imita o construtor de consultas do supabase-js: qualquer encadeamento devolve a tabela. */
function consulta(tabela: string) {
  const resultado = () => Promise.resolve({ data: tabelas[tabela] ?? null, error: null });
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order']) q[m] = () => q;
  q.maybeSingle = resultado;
  q.then = (ok: (v: unknown) => unknown, falha?: (e: unknown) => unknown) =>
    resultado().then(ok, falha);
  return q;
}

vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return { ...original, db: () => ({ from: consulta }) };
});

const { PessoaPage } = await import('./PessoaPage');

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'orientador' } as User,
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
          <MemoryRouter initialEntries={['/pessoas/p1']}>
            <Routes>
              <Route path="/pessoas/:id" element={<PessoaPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('Ficha da pessoa', () => {
  afterEach(cleanup);

  it('mostra o Lattes e os planos que a orientação pode ver', async () => {
    tabelas = {
      profiles: {
        id: 'p1',
        full_name: 'Stélio Ferreira',
        academic_level: 'IC',
        avatar_updated_at: null,
      },
      profile_curricula: [
        {
          id: 'c1',
          profile_id: 'p1',
          kind: 'LATTES',
          url: 'http://lattes.cnpq.br/7788480032641561',
          file_path: null,
          label: null,
          created_at: '2026-12-07T12:00:00Z',
        },
      ],
      work_plans: [
        {
          id: 'w1',
          title: 'Simulador',
          status: 'APPROVED',
          project: { code: 'PERF-02', title: 'X' },
        },
      ],
    };
    abrir();
    expect(await screen.findByRole('heading', { name: 'Stélio Ferreira' })).toBeTruthy();
    const lattes = await screen.findByRole('link', { name: /lattes\.cnpq\.br\/7788480032641561/ });
    expect(lattes.getAttribute('href')).toBe('http://lattes.cnpq.br/7788480032641561');
    expect(lattes.getAttribute('target')).toBe('_blank');
    expect((await screen.findByRole('link', { name: 'Simulador' })).getAttribute('href')).toBe(
      '/planos/w1',
    );
  });

  it('quem não divide projeto com a pessoa vê "Ficha não encontrada"', async () => {
    tabelas = { profiles: null, profile_curricula: [], work_plans: [] };
    abrir();
    expect(await screen.findByText('Ficha não encontrada.')).toBeTruthy();
  });
});
