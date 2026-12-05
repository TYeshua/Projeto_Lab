import { render, screen, within } from '@testing-library/react';
import type { User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthContext, type AuthState } from './AuthContext';
import { destinoDepoisDoLogin } from './authRedirect';
import { RequireAuth } from './RequireAuth';

function estado(user: Partial<User> | null, loading = false): AuthState {
  return {
    loading,
    session: null,
    user: user as User | null,
    recovering: false,
    signOut: async () => undefined,
  };
}

function MostraEstado() {
  const location = useLocation();
  return <p data-testid="estado">{JSON.stringify(location.state)}</p>;
}

describe('T-FE-1A-03: rota protegida', () => {
  it('manda quem não entrou para /entrar guardando a página pedida', () => {
    render(
      <AuthContext.Provider value={estado(null)}>
        <MemoryRouter initialEntries={['/planos/123/editar?aba=2']}>
          <Routes>
            <Route path="/entrar" element={<MostraEstado />} />
            <Route
              path="/planos/:id/editar"
              element={
                <RequireAuth>
                  <p>Editor</p>
                </RequireAuth>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.queryByText('Editor')).toBeNull();
    expect(screen.getByTestId('estado').textContent).toBe('{"from":"/planos/123/editar?aba=2"}');
  });

  it('mostra a página para quem já entrou', () => {
    render(
      <AuthContext.Provider value={estado({ id: 'u1' })}>
        <MemoryRouter initialEntries={['/']}>
          <RequireAuth>
            <p>Conteúdo protegido</p>
          </RequireAuth>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByText('Conteúdo protegido')).toBeTruthy();
  });

  it('T-FE-2A-A4f: sessão só com a senha numa conta com 2FA vai para a segunda etapa', () => {
    const { container } = render(
      <AuthContext.Provider value={{ ...estado({ id: 'u1' }), segundaEtapaPendente: true }}>
        <MemoryRouter initialEntries={['/lab/l1']}>
          <Routes>
            <Route path="/entrar/verificacao" element={<MostraEstado />} />
            <Route
              path="/lab/:id"
              element={
                <RequireAuth>
                  <p>Gestão do laboratório</p>
                </RequireAuth>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(within(container).queryByText('Gestão do laboratório')).toBeNull();
    expect(within(container).getByTestId('estado').textContent).toBe('{"from":"/lab/l1"}');
  });

  it('depois do login devolve à página pedida, priorizando um convite pendente', () => {
    expect(destinoDepoisDoLogin({ from: '/planos/123/editar' }, null)).toBe('/planos/123/editar');
    expect(destinoDepoisDoLogin({ from: '/planos/1' }, 'Abc234XYZ987')).toBe(
      '/convite/Abc234XYZ987',
    );
    expect(destinoDepoisDoLogin({ from: 'https://malicioso.example' }, null)).toBe('/');
    expect(destinoDepoisDoLogin({ from: '//malicioso.example' }, null)).toBe('/');
    expect(destinoDepoisDoLogin(null, null)).toBe('/');
  });
});
