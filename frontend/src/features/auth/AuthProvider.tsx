import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { sairDaDemonstracao } from '../../demo/modoDemo';
import { sessaoIncompleta } from '../../lib/sessaoIncompleta';
import { modoDemonstracao, supabase } from '../../lib/supabase';
import { queryClient } from '../../lib/queryClient';
import { AuthContext, type AuthState } from './AuthContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [recovering, setRecovering] = useState(false);
  const [explicitSignOut, setExplicitSignOut] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let ativo = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!ativo) return;
      setSession(data.session);
      if (data.session) setExplicitSignOut(false);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, novaSessao) => {
      setSession(novaSessao);
      if (novaSessao) setExplicitSignOut(false);
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') {
        setRecovering(false);
        queryClient.clear();
      }
    });
    return () => {
      ativo = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      loading,
      session,
      user: session?.user ?? null,
      segundaEtapaPendente: sessaoIncompleta(session),
      recovering,
      explicitSignOut,
      signOut: async () => {
        // Na demonstração, sair é voltar ao modo normal (com o Supabase real).
        if (modoDemonstracao) {
          sairDaDemonstracao();
          return;
        }
        setExplicitSignOut(true);
        setRecovering(false);
        queryClient.clear();
        await supabase?.auth.signOut();
        setSession(null);
      },
    }),
    [loading, session, recovering, explicitSignOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
