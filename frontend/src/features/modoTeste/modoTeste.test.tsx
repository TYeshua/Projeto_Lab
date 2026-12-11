// Modo teste (T3): troca de sessão ("Ver como"), a barra do topo e a seção do perfil.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components';
import { AuthContext, type AuthState } from '../auth/AuthContext';

const rpc = vi.fn();
vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return { ...original, db: () => ({ rpc, functions: { invoke: vi.fn() } }) };
});
vi.mock('../../shell/navegacao', () => ({
  usePapeis: () => ({ coordena: false, supervisiona: false }),
}));

const s = await import('./sessoesDeTeste');
const { BarraDoModoTeste } = await import('./VerComo');
const { ModoTesteSection } = await import('./ModoTesteSection');

type Sessao = { access_token: string; refresh_token: string };

function clienteFalso(inicial: Sessao) {
  let atual: Sessao | null = inicial;
  const auth = {
    getSession: vi.fn(async () => ({ data: { session: atual } })),
    setSession: vi.fn(async (nova: Sessao) => {
      if (nova.refresh_token.startsWith('vencida')) return { error: new Error('vencida') };
      atual = nova;
      return { error: null };
    }),
    signOut: vi.fn(async () => {
      atual = null;
      return { error: null };
    }),
  };
  return { cliente: { auth } as unknown as SupabaseClient, auth, atual: () => atual };
}

const REAL = { access_token: 'a-real', refresh_token: 'r-real' };

beforeEach(() => {
  window.localStorage.clear();
  s._definirSenhaDaAba(null);
  rpc.mockReset();
});
afterEach(cleanup);

describe('Modo teste — troca de sessão', () => {
  it('T-FE-MT-a: sem sessão guardada da persona, pede a senha e não troca', async () => {
    const { cliente } = clienteFalso(REAL);
    const pedir = vi.fn();
    await expect(s.verComo(cliente, 'coordenacao', pedir)).rejects.toBeInstanceOf(s.PrecisaDaSenha);
    expect(pedir).not.toHaveBeenCalled();
    expect(s.quemVejo()).toBe('eu');
  });

  it('T-FE-MT-b: com a senha, entra na persona, guarda a sessão real e volta sem login', async () => {
    const { cliente, auth, atual } = clienteFalso(REAL);
    const pedir = vi.fn(async () => ({ access_token: 'a-coord', refresh_token: 'r-coord' }));
    await s.verComo(cliente, 'coordenacao', pedir, 'senha');
    expect(pedir).toHaveBeenCalledWith('coordenacao', 'senha');
    expect(s.quemVejo()).toBe('coordenacao');
    expect(atual()?.access_token).toBe('a-coord');

    await s.voltarParaEu(cliente);
    expect(s.quemVejo()).toBe('eu');
    expect(atual()?.access_token).toBe('a-real');
    expect(auth.signOut).not.toHaveBeenCalled();

    // De novo para a persona: usa a sessão guardada, sem pedir à função.
    await s.verComo(cliente, 'coordenacao', pedir);
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(atual()?.access_token).toBe('a-coord');
  });

  it('T-FE-MT-c: a senha fica na aba: trocar de persona para persona pede outra sessão sem perguntar', async () => {
    const { cliente } = clienteFalso(REAL);
    const pedir = vi.fn(async (p: string) => ({ access_token: `a-${p}`, refresh_token: `r-${p}` }));
    await s.verComo(cliente, 'coordenacao', pedir, 'senha');
    await s.verComo(cliente, 'bolsista', pedir);
    expect(pedir).toHaveBeenLastCalledWith('bolsista', 'senha');
    expect(s.quemVejo()).toBe('bolsista');
  });

  it('T-FE-MT-d: sessão guardada da persona vencida: pede uma nova', async () => {
    const { cliente } = clienteFalso(REAL);
    window.localStorage.setItem(
      'lab-manager:modo-teste:sessao:coordenacao',
      JSON.stringify({ access_token: 'x', refresh_token: 'vencida' }),
    );
    const pedir = vi.fn(async () => ({ access_token: 'a-nova', refresh_token: 'r-nova' }));
    await s.verComo(cliente, 'coordenacao', pedir, 'senha');
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(s.quemVejo()).toBe('coordenacao');
  });

  it('T-FE-MT-e: "Sair" numa persona sai dela e esquece as sessões de teste', async () => {
    const { cliente, auth, atual } = clienteFalso(REAL);
    await s.verComo(
      cliente,
      'bolsista',
      async () => ({ access_token: 'a-b', refresh_token: 'r-b' }),
      'senha',
    );
    await s.sairDasPersonas(cliente);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(atual()?.access_token).toBe('a-real');
    expect(s.quemVejo()).toBe('eu');
    expect(window.localStorage.getItem('lab-manager:modo-teste:sessao:bolsista')).toBeNull();
  });
});

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'dona' } as User,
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

const TESTE = {
  id: 't1',
  status: 'ATIVO',
  eu_sou: 'dona',
  lab_id: 'l1',
  lab_nome: 'Laboratório de teste de Ana',
  coordenacao: { id: 'c', nome: 'Coordenação de teste' },
  bolsista: { id: 'b', nome: 'Bolsista de teste' },
  dona_id: 'dona',
  criado_em: '2026-12-11T12:00:00Z',
  apaga_em: '2026-12-18T12:00:00Z',
  prazo_maximo: '2027-02-09T12:00:00Z',
  retencao_dias: 7,
};

describe('Modo teste — telas', () => {
  it('T-FE-MT-f: sem teste, a barra não aparece e o perfil oferece ligar (com a senha)', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const { container } = montar(
      <>
        <BarraDoModoTeste />
        <ModoTesteSection />
      </>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Ligar o modo teste' }));
    expect(screen.getByLabelText('Senha do Modo teste')).toHaveAttribute('type', 'password');
    expect(container.querySelector('[aria-label="Barra do Modo teste"]')).toBeNull();
  });

  it('T-FE-MT-f2: "Como funciona o Modo teste" abre o guia detalhado', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    montar(<ModoTesteSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'Como funciona o Modo teste' }));
    const guia = screen.getByRole('dialog', { name: 'Como funciona o Modo teste' });
    for (const titulo of ['O que vem pronto', 'Como trocar de conta', 'Sair do modo teste']) {
      expect(within(guia).getByRole('heading', { name: titulo })).toBeInTheDocument();
    }
    expect(within(guia).getByText(/ligar o Modo teste de novo normalmente/)).toBeInTheDocument();
  });

  it('T-FE-MT-g: com teste, a dona vê o prazo, as personas, recriar e apagar; e a barra "Ver como"', async () => {
    rpc.mockResolvedValue({ data: TESTE, error: null });
    montar(
      <>
        <BarraDoModoTeste />
        <ModoTesteSection />
      </>,
    );
    expect(
      await screen.findByRole('button', { name: 'Entrar como Coordenação de teste' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Sair do modo teste' })[0]!).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recriar do zero' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manter por mais 7 dias' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Barra do Modo teste' })).toBeInTheDocument();
    expect(screen.getByLabelText('Ver como')).toHaveValue('eu');
  });

  it('T-FE-MT-h: numa persona, a faixa diz quem é e quando apaga; o perfil só explica como voltar', async () => {
    window.localStorage.setItem('lab-manager:modo-teste:atual', 'coordenacao');
    rpc.mockResolvedValue({ data: { ...TESTE, eu_sou: 'coordenacao' }, error: null });
    montar(
      <>
        <BarraDoModoTeste />
        <ModoTesteSection />
      </>,
    );
    expect(await screen.findByText(/Os dados serão apagados em 18\/12/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Voltar para minha conta' })).toBeInTheDocument();
    expect(screen.getByText(/Você está numa conta de teste/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recriar do zero' })).toBeNull();
    // Numa persona, a barra tem "Sair do modo teste", que avisa que os dados são apagados.
    fireEvent.click(screen.getByRole('button', { name: 'Sair do modo teste' }));
    expect(
      await screen.findByText(/você pode ligar o Modo teste de novo normalmente/),
    ).toBeInTheDocument();
  });
});
