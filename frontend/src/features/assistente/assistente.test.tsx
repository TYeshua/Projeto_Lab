// T-AI-C10: /oauth/consentir e a seção "Assistentes de IA" (lista, revogar, laboratórios
// desligados) e o interruptor da coordenação.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components';
import { AuthContext, type AuthState } from '../auth/AuthContext';

const rpc = vi.fn();
const oauth = {
  getAuthorizationDetails: vi.fn(),
  approveAuthorization: vi.fn(),
  denyAuthorization: vi.fn(),
  listGrants: vi.fn(),
  revokeGrant: vi.fn(),
};
vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return { ...original, db: () => ({ rpc, auth: { oauth } }) };
});

const { ConsentimentoPage } = await import('./ConsentimentoPage');
const { AssistentesSection } = await import('./AssistentesSection');
const { AssistenteDoLaboratorio } = await import('./AssistenteDoLaboratorio');
const { PerguntarAIA } = await import('./PerguntarAIA');
const { linkDoAssistente, SUGESTOES } = await import('./linksDoAssistente');

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'eu' } as User,
  recovering: false,
  signOut: async () => undefined,
};

function abrir(no: ReactNode, rota = '/') {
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

let mfa: Record<string, unknown>;
const LABS = [
  { id: 'l1', nome: 'LASP', permitido: true, coordena: true },
  { id: 'l2', nome: 'LabGeo', permitido: false, coordena: false },
];

describe('T-AI-C10 · assistentes de IA', () => {
  const assign = vi.fn();
  afterEach(cleanup);
  beforeEach(() => {
    vi.stubGlobal('location', { ...window.location, assign });
    assign.mockReset();
    Object.values(oauth).forEach((f) => f.mockReset());
    mfa = {
      aal: 'aal1',
      has_verified_factor: false,
      required: false,
      reasons: [],
      grace_until: null,
      blocked: false,
      recovery_codes_left: 0,
    };
    rpc.mockReset();
    rpc.mockImplementation(async (nome: string) => {
      if (nome === 'my_mfa_status') return { data: mfa, error: null };
      if (nome === 'my_labs_external_ai') return { data: LABS, error: null };
      if (nome === 'set_lab_external_ai') return { data: null, error: null };
      if (nome === 'ai_register_consent') return { data: true, error: null };
      return { data: null, error: { message: `rpc inesperada ${nome}` } };
    });
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: {
        authorization_id: 'az1',
        redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
        client: { id: 'c1', name: 'Claude', uri: 'https://claude.ai', logo_uri: '' },
        user: { id: 'eu', email: 'eu@lab' },
        scope: 'openid email profile',
      },
      error: null,
    });
  });

  it('consentimento mostra quem pede, o que pode e não pode, e os laboratórios desligados', async () => {
    abrir(<ConsentimentoPage />, '/oauth/consentir?authorization_id=az1');
    expect(
      await screen.findByRole('heading', { name: /Claude quer acessar o lab-manager como você/ }),
    ).toBeTruthy();
    expect(screen.getByText('claude.ai')).toBeTruthy();
    expect(screen.getByText(/Aprovar, devolver ou enviar relatórios/)).toBeTruthy();
    expect(await screen.findByText(/LabGeo\. Peça à coordenação para ligar/)).toBeTruthy();
    expect(oauth.getAuthorizationDetails).toHaveBeenCalledWith('az1');
  });

  it('Permitir aprova e volta ao assistente', async () => {
    oauth.approveAuthorization.mockResolvedValue({
      data: { redirect_url: 'https://claude.ai/api/mcp/auth_callback?code=abc' },
      error: null,
    });
    abrir(<ConsentimentoPage />, '/oauth/consentir?authorization_id=az1');
    fireEvent.click(await screen.findByRole('button', { name: 'Permitir' }));
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith('https://claude.ai/api/mcp/auth_callback?code=abc'),
    );
    expect(oauth.approveAuthorization).toHaveBeenCalledWith('az1', { skipBrowserRedirect: true });
    // IA-3b: registra o consentimento (aal2) para a sessão do assistente valer como verificada.
    expect(rpc).toHaveBeenCalledWith('ai_register_consent', { p_client_id: 'c1' });
  });

  it('Recusar nega e volta ao assistente', async () => {
    oauth.denyAuthorization.mockResolvedValue({
      data: { redirect_url: 'https://claude.ai/api/mcp/auth_callback?error=access_denied' },
      error: null,
    });
    abrir(<ConsentimentoPage />, '/oauth/consentir?authorization_id=az1');
    fireEvent.click(await screen.findByRole('button', { name: 'Recusar' }));
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(oauth.denyAuthorization).toHaveBeenCalledWith('az1', { skipBrowserRedirect: true });
    expect(oauth.approveAuthorization).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalledWith('ai_register_consent', expect.anything());
  });

  it('coordenação sem 2FA não autoriza: precisa ativar antes', async () => {
    mfa = { ...mfa, required: true, reasons: ['COORDENACAO'], grace_until: '2099-01-01' };
    abrir(<ConsentimentoPage />, '/oauth/consentir?authorization_id=az1');
    expect(
      await screen.findByRole('link', { name: 'Ativar a verificação em duas etapas' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Permitir' })).toBeNull();
  });

  it('recusa assistente que volta para endereço sem https', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: {
        authorization_id: 'az1',
        redirect_uri: 'http://atacante.exemplo/cb',
        client: { id: 'c9', name: 'Claude', uri: '', logo_uri: '' },
        user: { id: 'eu', email: 'eu@lab' },
        scope: 'openid',
      },
      error: null,
    });
    abrir(<ConsentimentoPage />, '/oauth/consentir?authorization_id=az1');
    expect(await screen.findByText(/endereço sem https/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Permitir' })).toBeNull();
  });

  it('pedido sem authorization_id explica o que fazer', async () => {
    abrir(<ConsentimentoPage />, '/oauth/consentir');
    expect(await screen.findByText('Pedido de autorização incompleto')).toBeTruthy();
    expect(oauth.getAuthorizationDetails).not.toHaveBeenCalled();
  });

  it('perfil lista os assistentes autorizados, revoga e mostra laboratórios desligados', async () => {
    oauth.listGrants.mockResolvedValue({
      data: [
        {
          client: { id: 'c1', name: 'Claude', uri: '', logo_uri: '' },
          scopes: ['openid'],
          granted_at: '2026-12-01T12:00:00Z',
        },
      ],
      error: null,
    });
    oauth.revokeGrant.mockResolvedValue({ data: {}, error: null });
    abrir(<AssistentesSection />);
    expect(await screen.findByText('Claude')).toBeTruthy();
    expect(screen.getByLabelText('Endereço do conector')).toBeTruthy();
    expect(await screen.findByText(/LabGeo\. Lá o assistente não verá nada/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Revogar' }));
    const dialogo = await screen.findByRole('dialog');
    fireEvent.click(
      Array.from(dialogo.querySelectorAll('button')).find((b) => b.textContent === 'Revogar')!,
    );
    await waitFor(() => expect(oauth.revokeGrant).toHaveBeenCalledWith({ clientId: 'c1' }));
  });

  it('interruptor do laboratório só aparece para a coordenação e chama set_lab_external_ai', async () => {
    const { unmount } = abrir(<AssistenteDoLaboratorio labId="l2" />);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('my_labs_external_ai'));
    expect(screen.queryByRole('switch')).toBeNull();
    unmount();

    abrir(<AssistenteDoLaboratorio labId="l1" />);
    const chave = await screen.findByRole('switch', {
      name: /Permitir que membros usem assistentes de IA externos/,
    });
    expect(screen.getByLabelText('Endereço do conector')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copiar endereço' })).toBeTruthy();
    fireEvent.click(chave);
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('set_lab_external_ai', { p_lab: 'l1', p_allow: false }),
    );
  });
});

describe('IA-3b · Perguntar à IA', () => {
  afterEach(cleanup);

  it('monta o link do Claude e do ChatGPT com a pergunta e o conector', () => {
    expect(linkDoAssistente('claude', ' Quais pendências? ')).toBe(
      `https://claude.ai/new?q=${encodeURIComponent('Usando o conector lab-manager: Quais pendências?')}`,
    );
    expect(linkDoAssistente('chatgpt', 'Oi')).toBe(
      `https://chatgpt.com/?q=${encodeURIComponent('Usando o conector lab-manager: Oi')}`,
    );
  });

  it('o botão só aparece com um laboratório que liberou o assistente', async () => {
    rpc.mockReset();
    rpc.mockResolvedValue({
      data: [{ id: 'l2', nome: 'LabGeo', permitido: false, coordena: false }],
      error: null,
    });
    abrir(<PerguntarAIA compacta={false} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('my_labs_external_ai'));
    expect(screen.queryByRole('button', { name: 'Perguntar à IA' })).toBeNull();
  });

  it('sugestão preenche a pergunta e "Abrir no Claude" abre a conversa', async () => {
    const abrirJanela = vi.fn();
    vi.stubGlobal('open', abrirJanela);
    rpc.mockReset();
    rpc.mockResolvedValue({ data: LABS, error: null });
    oauth.listGrants.mockResolvedValue({ data: [], error: null });
    abrir(<PerguntarAIA compacta={false} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Perguntar à IA' }));
    expect(await screen.findByText('Conecte o seu assistente primeiro')).toBeTruthy();
    const abrirNoClaude = screen.getByRole('button', { name: 'Abrir no Claude' });
    expect((abrirNoClaude as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: SUGESTOES[0] }));
    expect(
      (screen.getByLabelText('O que você quer saber ou fazer?') as HTMLTextAreaElement).value,
    ).toBe(SUGESTOES[0]);
    fireEvent.click(abrirNoClaude);
    expect(abrirJanela).toHaveBeenCalledWith(
      linkDoAssistente('claude', SUGESTOES[0]!),
      '_blank',
      'noopener,noreferrer',
    );
  });
});
