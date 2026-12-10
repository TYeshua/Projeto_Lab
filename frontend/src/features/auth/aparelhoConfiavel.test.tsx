import { render, screen } from '@testing-library/react';
import type { Session, User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import {
  esquecerSegredoDoAparelho,
  guardarSegredoDoAparelho,
  segredoDoAparelho,
} from '../../lib/aparelhoConfiavel';
import { gerarSegredo, rotuloDoAparelho } from './aparelhoConfiavelApi';
import { AuthContext, type AuthState } from './AuthContext';
import { VerificacaoPage } from './VerificacaoPage';

const token = (aal: string) =>
  `x.${btoa(JSON.stringify({ sub: 'u1', aal, session_id: 's1' })).replace(/=+$/, '')}.y`;

function estado(aal: string, pendente: boolean): AuthState {
  return {
    loading: false,
    session: {
      access_token: token(aal),
      user: { id: 'u1', factors: [{ status: 'verified' }] },
    } as unknown as Session,
    user: { id: 'u1' } as User,
    segundaEtapaPendente: pendente,
    recovering: false,
    signOut: async () => undefined,
  };
}

function telaDeVerificacao(valor: AuthState, state: unknown = null) {
  return render(
    <AuthContext.Provider value={valor}>
      <MemoryRouter initialEntries={[{ pathname: '/entrar/verificacao', state }]}>
        <Routes>
          <Route path="/entrar/verificacao" element={<VerificacaoPage />} />
          <Route path="/" element={<p>Início</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('Fase 2B — H0.2 aparelho confiável', () => {
  it('T-FE-2B-H0b: a caixa vem marcada e fica antes do campo do código', () => {
    telaDeVerificacao(estado('aal1', true));
    const caixa = screen.getByLabelText('Não pedir o código neste aparelho por 30 dias');
    expect(caixa).toBeChecked();
    const campo = screen.getByLabelText('Código do aplicativo');
    // Completar as 6 casas já envia: a caixa precisa vir antes no fluxo da página.
    expect(caixa.compareDocumentPosition(campo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('T-FE-2B-H0c: sessão aceita pelo aparelho só vê a verificação quando pedem o código', () => {
    const { unmount } = telaDeVerificacao(estado('aal1', false));
    expect(screen.getByText('Início')).toBeInTheDocument();
    unmount();
    telaDeVerificacao(estado('aal1', false), { from: '/', confirmar: true });
    expect(screen.getByLabelText('Código do aplicativo')).toBeInTheDocument();
  });

  it('T-FE-2B-H0d: com o código já digitado (aal2), confirmar não pede de novo', () => {
    telaDeVerificacao(estado('aal2', false), { from: '/', confirmar: true });
    expect(screen.getByText('Início')).toBeInTheDocument();
  });

  it('T-FE-2B-H0e: segredo de 32 bytes em base64url, guardado por pessoa', () => {
    const a = gerarSegredo();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(gerarSegredo()).not.toBe(a);
    guardarSegredoDoAparelho('u1', a);
    expect(segredoDoAparelho('u1')).toBe(a);
    expect(segredoDoAparelho('u2')).toBeNull();
    esquecerSegredoDoAparelho('u1');
    expect(segredoDoAparelho('u1')).toBeNull();
  });

  it('T-FE-2B-H0f: nome do aparelho a partir do navegador', () => {
    expect(
      rotuloDoAparelho(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      ),
    ).toBe('Chrome no Windows');
    expect(
      rotuloDoAparelho(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('Safari no iPhone');
    expect(
      rotuloDoAparelho(
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
        true,
      ),
    ).toBe('App instalado no Android');
    expect(
      rotuloDoAparelho(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
      ),
    ).toBe('Edge no Windows');
    expect(
      rotuloDoAparelho('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0'),
    ).toBe('Firefox no Linux');
    expect(rotuloDoAparelho('curl/8')).toBe('Navegador');
  });
});
