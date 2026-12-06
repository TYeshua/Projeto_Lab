import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';

export interface AuthState {
  loading: boolean;
  session: Session | null;
  user: User | null;
  /**
   * Fase 2A: a conta tem verificação em duas etapas e esta sessão só passou pela senha (aal1).
   * As rotas protegidas mandam para /entrar/verificacao.
   */
  segundaEtapaPendente?: boolean;
  /** Verdadeiro quando o usuário chegou pelo link de "esqueci a senha". */
  recovering: boolean;
  /** Verdadeiro logo após o usuário clicar em Sair (evita guardar a rota anterior em state.from). */
  explicitSignOut?: boolean;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth precisa estar dentro de <AuthProvider>.');
  }
  return ctx;
}

export function displayName(user: User | null): string {
  const meta = user?.user_metadata as { full_name?: unknown } | undefined;
  if (meta && typeof meta.full_name === 'string' && meta.full_name.trim()) {
    return meta.full_name.trim();
  }
  return user?.email ?? '';
}
