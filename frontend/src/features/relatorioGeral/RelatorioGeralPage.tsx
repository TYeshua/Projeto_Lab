import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { Carregando, ErrorState, LinkButton } from '../../components';
import { db, unwrap } from '../../lib/db';
import { useIdentidadeDoLab } from '../lab/identidade/identidadeApi';
import { MarcaNoRelatorio } from '../lab/identidade/MarcaDoLab';
import { MolduraDeImpressao } from './MolduraDeImpressao';
import { RelatorioDoPlano } from './RelatorioDoPlano';
import { useDataFinal, useRelatorioGeral } from './relatorioGeralApi';

/** Fase 2B (H6): o laboratório do plano, para o logo no topo do relatório. */
function useLabDoPlano(planId: string) {
  return useQuery({
    queryKey: ['lab-do-plano', planId],
    enabled: Boolean(planId),
    queryFn: async () => {
      const linha = unwrap(
        await db()
          .from('work_plans')
          .select('project:umbrella_projects(lab_id)')
          .eq('id', planId)
          .maybeSingle(),
      ) as { project: { lab_id: string } | null } | null;
      return linha?.project?.lab_id ?? null;
    },
  });
}

/** /planos/:id/relatorio-geral: relatório geral de um plano, pronto para imprimir. */
export function RelatorioGeralPage() {
  const { id = '' } = useParams();
  const [ate, setAte] = useDataFinal();
  const relatorio = useRelatorioGeral(id, ate);
  const identidade = useIdentidadeDoLab(useLabDoPlano(id).data);
  const dados = relatorio.data;
  const titulo = dados
    ? `Relatório geral · ${dados.plano.pesquisador.full_name}`
    : 'Relatório geral do plano';

  return (
    <MolduraDeImpressao
      titulo={titulo}
      cabecalho={
        dados
          ? `${dados.plano.projeto.code} · ${dados.plano.pesquisador.full_name} · ${dados.plano.title}`
          : 'Relatório geral'
      }
      voltarPara={`/planos/${id}`}
      rotuloVoltar="Voltar ao plano"
      ate={dados?.ate ?? ate ?? ''}
      minimo={dados?.plano.start_date}
      onMudarAte={setAte}
      pronto={Boolean(dados)}
    >
      {relatorio.isLoading ? (
        <Carregando forma="pagina" rotulo="Montando o relatório geral…" />
      ) : relatorio.error || !dados ? (
        <ErrorState
          titulo="Não foi possível montar o relatório geral."
          erro={relatorio.error}
          orientacao="Confira a data final e se você participa deste projeto."
          onRetry={() => void relatorio.refetch()}
          acao={
            <LinkButton variante="discreto" to={`/planos/${id}`}>
              Voltar ao plano
            </LinkButton>
          }
        />
      ) : (
        <RelatorioDoPlano
          dados={dados}
          principal
          marca={identidade.data ? <MarcaNoRelatorio lab={identidade.data} /> : null}
        />
      )}
    </MolduraDeImpressao>
  );
}
