import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { sairDaDemonstracao } from '../../demo/modoDemo';
import { logClientError } from '../feedback/clientErrorLogger';
import { esquecerSegredoDoAparelho, segredoDoAparelho } from '../../lib/aparelhoConfiavel';
import { idDaSessao, sessaoIncompleta } from '../../lib/sessaoIncompleta';
import { modoDemonstracao, supabase } from '../../lib/supabase';
import { queryClient } from '../../lib/queryClient';
import { AuthContext, type AuthState } from './AuthContext';

/** Marca de uma sessão encerrada sem "Sair" (H0.1), registrada no próximo login. */
const SAIDA_INESPERADA = 'lab-manager:saida-inesperada';
/** Hora do último "Sair" neste navegador: as outras abas recebem o mesmo SIGNED_OUT. */
const SAIDA_PEDIDA = 'lab-manager:saida-pedida';

function anotarSaidaPedida() {
  try {
    localStorage.setItem(SAIDA_PEDIDA, String(Date.now()));
  } catch {
    // Sem armazenamento: só perde o diagnóstico.
  }
}

function anotarSaidaInesperada() {
  try {
    if (Date.now() - Number(localStorage.getItem(SAIDA_PEDIDA) ?? 0) < 60_000) return;
    const visivel = typeof document !== 'undefined' ? document.visibilityState : '';
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    localStorage.setItem(
      SAIDA_INESPERADA,
      `Sessão encerrada sem "Sair" em ${new Date().toISOString()} (aba ${visivel}, ${online ? 'online' : 'offline'})`,
    );
  } catch {
    // Sem armazenamento: só perde o diagnóstico.
  }
}

function registrarSaidaInesperada() {
  try {
    const nota = localStorage.getItem(SAIDA_INESPERADA);
    if (!nota) return;
    localStorage.removeItem(SAIDA_INESPERADA);
    void logClientError(nota);
  } catch {
    // idem
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [recovering, setRecovering] = useState(false);
  const [explicitSignOut, setExplicitSignOut] = useState(false);
  const saidaPedida = useRef(false);
  // H0.2: sessões que o banco confirmou como elevadas por um aparelho confiável, e as que ele
  // recusou (ou que falharam), para não perguntar de novo a cada renovação do token.
  const [confiaveis, setConfiaveis] = useState<ReadonlySet<string>>(() => new Set());
  const [recusadas, setRecusadas] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    if (!supabase) return;
    let ativo = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!ativo) return;
      setSession(data.session);
      if (data.session) {
        setExplicitSignOut(false);
        registrarSaidaInesperada();
      }
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, novaSessao) => {
      setSession(novaSessao);
      if (novaSessao) setExplicitSignOut(false);
      if (event === 'SIGNED_IN') registrarSaidaInesperada();
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') {
        // H0.1: a sessão terminou sem a pessoa pedir (refresh recusado, token reusado).
        if (!saidaPedida.current) anotarSaidaInesperada();
        saidaPedida.current = false;
        setRecovering(false);
        queryClient.clear();
      }
    });
    return () => {
      ativo = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // H0.2: sessão só com a senha numa conta com 2FA, num aparelho que guarda o segredo de
  // confiança. Enquanto o banco confere, a sessão fica "carregando" (sem mandar à verificação).
  const usuario = session?.user.id ?? '';
  const sessaoId = idDaSessao(session);
  const segredo =
    usuario && sessaoId && !confiaveis.has(sessaoId) && !recusadas.has(sessaoId)
      ? segredoDoAparelho(usuario)
      : null;
  const conferindo = Boolean(segredo) && sessaoIncompleta(session);

  useEffect(() => {
    if (!supabase || !conferindo || !segredo || !sessaoId) return;
    let ativo = true;
    void supabase
      .rpc('trust_session_from_device', { p_secret: segredo })
      .then(({ data, error }) => {
        if (!ativo) return;
        if (data === true) {
          setConfiaveis((s) => new Set(s).add(sessaoId));
          return;
        }
        // O banco recusou (removido, vencido, 2FA ou senha trocados): o segredo não serve mais.
        if (!error) esquecerSegredoDoAparelho(usuario);
        setRecusadas((s) => new Set(s).add(sessaoId));
      });
    return () => {
      ativo = false;
    };
  }, [conferindo, segredo, sessaoId, usuario]);

  const value = useMemo<AuthState>(
    () => ({
      loading: loading || conferindo,
      session,
      user: session?.user ?? null,
      segundaEtapaPendente: !conferindo && sessaoIncompleta(session, confiaveis),
      recovering,
      explicitSignOut,
      signOut: async () => {
        // Na demonstração, sair é voltar ao modo normal (com o Supabase real).
        if (modoDemonstracao) {
          sairDaDemonstracao();
          return;
        }
        saidaPedida.current = true;
        anotarSaidaPedida();
        setExplicitSignOut(true);
        setRecovering(false);
        queryClient.clear();
        // Modo teste: sai da persona e esquece as sessões de teste; depois sai da conta real.
        if (supabase) {
          const { sairDasPersonas } = await import('../modoTeste/sessoesDeTeste');
          await sairDasPersonas(supabase).catch(() => undefined);
        }
        await supabase?.auth.signOut();
        setSession(null);
      },
    }),
    [loading, conferindo, session, confiaveis, recovering, explicitSignOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
