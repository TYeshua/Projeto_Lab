import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Carregando } from '../../components';
import { useAuth } from './AuthContext';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { loading, user, explicitSignOut, segundaEtapaPendente } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Carregando forma="pagina" rotulo="Verificando sua sessão…" />;
  }
  if (!user) {
    return (
      <Navigate
        to="/entrar"
        replace
        state={explicitSignOut ? null : { from: `${location.pathname}${location.search}` }}
      />
    );
  }
  // Fase 2A: sessão só com a senha numa conta com 2FA é sessão incompleta.
  if (segundaEtapaPendente) {
    return (
      <Navigate
        to="/entrar/verificacao"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }
  return <>{children}</>;
}
