// Fase 2B (H4): mensagens diretas — lista, conversa em texto puro, envio, leitura, conversa só
// para leitura, consulta a cada 20 s sem tempo real e o botão "Mandar mensagem".
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components';
import { AuthContext, type AuthState } from '../auth/AuthContext';

const rpc = vi.fn();
let statusDoCanal = 'SUBSCRIBED';
const removeChannel = vi.fn();

vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  const canal = {
    on: () => canal,
    subscribe: (cb: (s: string) => void) => {
      cb(statusDoCanal);
      return canal;
    },
  };
  return {
    ...original,
    db: () => ({
      rpc,
      channel: () => canal,
      removeChannel,
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: () =>
              Promise.resolve({ data: { allow_peer_messages: false }, error: null }),
          }),
        }),
      }),
    }),
  };
});

vi.mock('../../shell/navegacao', () => ({
  usePapeis: () => ({ labs: [{ id: 'lab-1', name: 'Lab Um' }] }),
}));

const { MensagensPage } = await import('./MensagensPage');
const { MandarMensagem } = await import('./MandarMensagem');
const { previaDaConversa } = await import('./mensagensApi');

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'eu' } as User,
  recovering: false,
  signOut: async () => undefined,
};

function montar(ui: ReactNode, rota: string, caminho: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <MemoryRouter initialEntries={[rota]}>
            <Routes>
              <Route path={caminho} element={ui} />
              <Route path="/mensagens/:conversaId" element={<p>Conversa aberta</p>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

const RESUMO = {
  id: 'c1',
  lab_id: 'lab-1',
  lab_name: 'Lab Um',
  outra_id: 'p2',
  outra_nome: 'Profa. Helena',
  quando: '2026-12-10T12:00:00Z',
  ultima_texto: 'Até amanhã',
  ultima_anexo: null,
  ultima_apagada: false,
  ultima_minha: false,
  nao_lidas: 2,
  pode_enviar: true,
};

function conversa(extra: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    lab_id: 'lab-1',
    lab_nome: 'Lab Um',
    outra_id: 'p2',
    outra_nome: 'Profa. Helena',
    outra_papel: 'Coordenação',
    outra_leu_em: null,
    pode_enviar: true,
    mensagens: [
      {
        id: 'm1',
        minha: false,
        autor: 'Profa. Helena',
        texto: '<b>negrito?</b>\nsegunda linha',
        criada_em: '2026-12-10T12:00:00Z',
        editada_em: null,
        apagada: false,
        anexo: null,
      },
      {
        id: 'm2',
        minha: true,
        autor: 'Eu',
        texto: '',
        criada_em: '2026-12-10T12:01:00Z',
        editada_em: null,
        apagada: true,
        anexo: null,
      },
    ],
    ...extra,
  };
}

function responder(respostas: Record<string, unknown>) {
  rpc.mockImplementation((nome: string) =>
    Promise.resolve({ data: nome in respostas ? respostas[nome] : null, error: null }),
  );
}

beforeEach(() => {
  rpc.mockReset();
  removeChannel.mockReset();
  statusDoCanal = 'SUBSCRIBED';
});
afterEach(cleanup);

describe('Fase 2B — H4 mensagens', () => {
  it('T-FE-2B-H4a: prévia da conversa (minha, apagada, só anexo)', () => {
    expect(previaDaConversa({ ...RESUMO, ultima_minha: true })).toBe('Você: Até amanhã');
    expect(previaDaConversa({ ...RESUMO, ultima_apagada: true })).toBe('Mensagem apagada');
    expect(previaDaConversa({ ...RESUMO, ultima_texto: '', ultima_anexo: 'cronograma.pdf' })).toBe(
      'Anexo: cronograma.pdf',
    );
  });

  it('T-FE-2B-H4b: lista com não lidas e conversa em texto puro; abrir marca como lida', async () => {
    responder({ my_conversations: [RESUMO], conversation_messages: conversa() });
    montar(<MensagensPage />, '/mensagens/c1', '/mensagens/:conversaId');
    expect(await screen.findByText('2 não lidas')).toBeInTheDocument();
    // O HTML aparece como texto, sem virar elemento.
    const texto = await screen.findByText(/<b>negrito\?<\/b>/);
    expect(texto.querySelector('b')).toBeNull();
    expect(texto.textContent).toContain('segunda linha');
    expect(screen.getByText('Mensagem apagada')).toBeInTheDocument();
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('mark_conversation_read', { p_conversation: 'c1' }),
    );
    // Com o tempo real ligado, não há o aviso de consulta a cada 20 s.
    expect(screen.queryByText('Atualiza a cada 20 segundos')).toBeNull();
  });

  it('T-FE-2B-H4c: enviar manda o texto pela RPC', async () => {
    responder({ my_conversations: [RESUMO], conversation_messages: conversa() });
    montar(<MensagensPage />, '/mensagens/c1', '/mensagens/:conversaId');
    const campo = await screen.findByLabelText('Mensagem');
    fireEvent.change(campo, { target: { value: 'Combinado!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith(
        'send_message',
        expect.objectContaining({
          p_conversation: 'c1',
          p_body: 'Combinado!',
          p_attachment_path: null,
        }),
      ),
    );
  });

  it('T-FE-2B-H4d: sem poder enviar, a conversa fica só para leitura', async () => {
    responder({
      my_conversations: [RESUMO],
      conversation_messages: conversa({ pode_enviar: false, outra_nome: 'Ex-membro' }),
    });
    montar(<MensagensPage />, '/mensagens/c1', '/mensagens/:conversaId');
    expect(await screen.findByText(/não participa mais do laboratório/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Mensagem')).toBeNull();
  });

  it('T-FE-2B-H4e: sem tempo real, avisa que consulta a cada 20 s', async () => {
    statusDoCanal = 'CHANNEL_ERROR';
    responder({ my_conversations: [RESUMO], conversation_messages: conversa() });
    montar(<MensagensPage />, '/mensagens/c1', '/mensagens/:conversaId');
    expect(await screen.findByText('Atualiza a cada 20 segundos')).toBeInTheDocument();
  });

  it('T-FE-2B-H4f: "Mandar mensagem" só aparece para quem pode receber, e abre a conversa', async () => {
    responder({
      my_message_contacts: [
        {
          user_id: 'p2',
          full_name: 'Profa. Helena',
          lab_id: 'lab-1',
          lab_name: 'Lab Um',
          papel: 'Coordenação',
        },
      ],
      start_conversation: 'c9',
    });
    montar(<MandarMensagem pessoaId="p2" />, '/pessoas/p2', '/pessoas/:id');
    fireEvent.click(await screen.findByRole('button', { name: 'Mandar mensagem' }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('start_conversation', { p_lab: 'lab-1', p_other: 'p2' }),
    );
    expect(await screen.findByText('Conversa aberta')).toBeInTheDocument();
    cleanup();

    responder({ my_message_contacts: [] });
    montar(<MandarMensagem pessoaId="p3" />, '/pessoas/p3', '/pessoas/:id');
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('my_message_contacts', {}));
    expect(screen.queryByRole('button', { name: 'Mandar mensagem' })).toBeNull();
  });

  it('T-FE-2B-H4g: a coordenação vê o interruptor de conversa entre pesquisadores', async () => {
    responder({ my_conversations: [] });
    montar(<MensagensPage />, '/mensagens', '/mensagens');
    expect(
      await screen.findByRole('switch', { name: 'Pesquisadores conversam entre si em Lab Um' }),
    ).toHaveAttribute('aria-checked', 'false');
    expect(await screen.findByText('Nenhuma conversa ainda.')).toBeInTheDocument();
  });
});
