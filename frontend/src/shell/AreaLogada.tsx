// Tudo o que só existe depois do login fica neste chunk (carregado sob demanda): o shell,
// o contexto de detalhes técnicos (administradores), o aquecimento do motor Python e as
// guardas das rotas protegidas. Assim a tela de entrada cabe no orçamento de JavaScript.

import { useEffect, type ReactNode } from 'react';
import { PodeVerDetalhesTecnicos } from '../components';
import { useIsPlatformAdmin } from '../features/admin/adminApi';
import { useAuth } from '../features/auth/AuthContext';
import { RequireAuth } from '../features/auth/RequireAuth';
import { RequireDuasEtapas } from '../features/auth/RequireDuasEtapas';
import { RequireTermsAcceptance } from '../features/legal/RequireTermsAcceptance';
import { RequireAcademicLevel } from '../features/profile/RequireAcademicLevel';
import { engineClient } from '../lib/engineClient';
import { AppShell } from './AppShell';

/**
 * Começa a carregar o motor Python em segundo plano logo depois do login. Com "economia de
 * dados" ligada, não baixa nada sozinho: o motor carrega quando alguma tela precisar dele.
 */
function AquecerMotor() {
  const { user } = useAuth();
  useEffect(() => {
    const economia = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
      ?.saveData;
    if (user && !economia && engineClient.status === 'idle') {
      void engineClient.call('versao').catch(() => undefined);
    }
  }, [user]);
  return null;
}

/** Só administradores da plataforma veem detalhes técnicos de erros. */
function ProvedorDetalhesTecnicos({ children }: { children: ReactNode }) {
  const admin = useIsPlatformAdmin();
  return (
    <PodeVerDetalhesTecnicos.Provider value={admin.data === true}>
      {children}
    </PodeVerDetalhesTecnicos.Provider>
  );
}

export function AreaLogada({ children }: { children: ReactNode }) {
  return (
    <ProvedorDetalhesTecnicos>
      <AquecerMotor />
      <AppShell>{children}</AppShell>
    </ProvedorDetalhesTecnicos>
  );
}

/**
 * Guardas das rotas protegidas: sessão (com a segunda etapa, Fase 2A), aceite dos termos,
 * verificação em duas etapas obrigatória para a gestão e nível acadêmico.
 */
export function Protegida({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <RequireTermsAcceptance>
        <RequireDuasEtapas>
          <RequireAcademicLevel>{children}</RequireAcademicLevel>
        </RequireDuasEtapas>
      </RequireTermsAcceptance>
    </RequireAuth>
  );
}
