import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';

export interface AuthState {
  loading: boolean;
  session: Session | null;
  user: User | null;
  /** Verdadeiro quando o usuário chegou pelo link de "esqueci a senha". */
  recovering: boolean;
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
