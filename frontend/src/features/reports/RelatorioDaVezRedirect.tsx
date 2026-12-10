import { Navigate } from 'react-router-dom';
import { Carregando, ErrorState } from '../../components';
import { useAuth } from '../auth/AuthContext';
import { ehEncarregadoDoPlano, useVisiblePlans } from '../plans/planApi';
import { useReportSlots } from './reportApi';
import { escolherPrazoDaVez, hojeIsoLocal } from './reportUtils';

/**
 * "Relatórios" na navegação: leva direto ao relatório da vez do plano homologado da pessoa.
 * Sem plano homologado, ou com mais de um (Fase 2B, H2: planos em vários projetos e
 * laboratórios), mostra "Meus planos" para ela escolher.
 */
export function RelatorioDaVezRedirect() {
  const { user } = useAuth();
  const planos = useVisiblePlans();
  const homologados = (planos.data ?? []).filter(
    (p) => ehEncarregadoDoPlano(p.meta, user?.id) && p.meta.status === 'APPROVED',
  );
  const meu = homologados.length === 1 ? homologados[0] : undefined;
  const prazos = useReportSlots(meu?.meta.id, Boolean(meu));

  if (planos.isLoading || (meu && prazos.isLoading)) {
    return (
      <div className="px-pagina py-8">
        <Carregando rotulo="Abrindo o relatório da vez…" />
      </div>
    );
  }
  if (planos.error || prazos.error) {
    return (
      <div className="px-pagina py-8">
        <ErrorState
          titulo="Não foi possível abrir o relatório da vez."
          erro={planos.error ?? prazos.error}
          onRetry={() => {
            void planos.refetch();
            void prazos.refetch();
          }}
        />
      </div>
    );
  }
  if (!meu) return <Navigate to="/planos" replace />;
  const vez = escolherPrazoDaVez(
    prazos.data ?? [],
    hojeIsoLocal(new Date(), meu.meta.project?.lab?.timezone),
  );
  return (
    <Navigate
      to={
        vez
          ? `/planos/${meu.meta.id}/relatorios/${vez.slot_id}`
          : `/planos/${meu.meta.id}/relatorios`
      }
      replace
    />
  );
}
