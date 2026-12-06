import { useParams } from 'react-router-dom';
import { Carregando, ErrorState, LinkButton } from '../../components';
import { MolduraDeImpressao } from './MolduraDeImpressao';
import { RelatorioDoPlano } from './RelatorioDoPlano';
import { useDataFinal, useRelatorioGeral } from './relatorioGeralApi';

/** /planos/:id/relatorio-geral: relatório geral de um plano, pronto para imprimir. */
export function RelatorioGeralPage() {
  const { id = '' } = useParams();
  const [ate, setAte] = useDataFinal();
  const relatorio = useRelatorioGeral(id, ate);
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
        <RelatorioDoPlano dados={dados} principal />
      )}
    </MolduraDeImpressao>
  );
}
