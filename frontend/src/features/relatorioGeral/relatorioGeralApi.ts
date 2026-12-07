import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { db, unwrap } from '../../lib/db';
import { engineClient } from '../../lib/engineClient';
import { entradaDoMotor, type DadosDoRelatorioGeral } from '../../lib/relatorioGeral';
import { isEngineError, type ResearcherStatusResult } from '../../types/engine';

/**
 * Dados do relatório geral até a data escolhida (hoje no fuso do laboratório, se vazia).
 * Cada geração fica em audit_log; por isso o resultado não é buscado de novo sozinho.
 */
export function useRelatorioGeral(planId: string | undefined, ate: string | null) {
  return useQuery({
    queryKey: ['relatorio-geral', planId, ate],
    enabled: Boolean(planId),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    queryFn: async () =>
      unwrap(
        await db().rpc('plan_general_report', { p_plan: planId, p_ate: ate }),
      ) as DadosDoRelatorioGeral,
  });
}

/** Planejado × realizado do motor Python, com as mesmas regras das outras telas. */
export function useStatusDoMotor(dados: DadosDoRelatorioGeral | undefined) {
  const entrada = dados ? entradaDoMotor(dados) : null;
  return useQuery({
    queryKey: ['relatorio-geral-motor', dados?.plano.id, dados?.ate, entrada],
    enabled: entrada !== null,
    staleTime: Infinity,
    retry: false,
    queryFn: async (): Promise<ResearcherStatusResult> => {
      const r = await engineClient.call('status_pesquisador', entrada!);
      if (isEngineError(r)) throw new Error(r.erro.mensagem);
      return r;
    },
  });
}

export interface PlanoDoProjeto {
  id: string;
  title: string;
  status: string;
  researcher: { full_name: string } | null;
}

/** Planos do projeto que já passaram pela homologação (os que têm relatórios). */
export function usePlanosDoProjeto(projectId: string | undefined) {
  return useQuery({
    queryKey: ['relatorio-geral-planos', projectId],
    enabled: Boolean(projectId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('work_plans')
          .select('id,title,status,researcher:profiles!work_plans_researcher_id_fkey(full_name)')
          .eq('project_id', projectId)
          .in('status', ['APPROVED', 'SUSPENDED', 'COMPLETED'])
          .order('title'),
      ) as unknown as PlanoDoProjeto[],
  });
}

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Data final da URL (?ate=AAAA-MM-DD); sem ela, o banco usa hoje no fuso do laboratório. */
export function useDataFinal() {
  const [busca, setBusca] = useSearchParams();
  const bruta = busca.get('ate');
  const ate = bruta && DATA_ISO.test(bruta) ? bruta : null;
  return [ate, (nova: string) => setBusca({ ate: nova }, { replace: true })] as const;
}
