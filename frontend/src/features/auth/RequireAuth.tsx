import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loading } from '../../components/ui';
import { useAuth } from './AuthContext';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { loading, user, explicitSignOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Loading label="Verificando sua sessão…" />;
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
  return <>{children}</>;
}
