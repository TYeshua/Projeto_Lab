import { useIsFetching } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { Carregando, ErrorState, LinkButton } from '../../components';
import { dataCurta } from '../../lib/relatorioGeral';
import { useIdentidadeDoLab } from '../lab/identidade/identidadeApi';
import { MarcaNoRelatorio } from '../lab/identidade/MarcaDoLab';
import { useProject } from '../lab/labApi';
import { hojeIsoLocal } from '../reports/reportUtils';
import { MolduraDeImpressao } from './MolduraDeImpressao';
import { RelatorioDoPlano } from './RelatorioDoPlano';
import {
  useDataFinal,
  usePlanosDoProjeto,
  useRelatorioGeral,
  type PlanoDoProjeto,
} from './relatorioGeralApi';

const SITUACAO: Record<string, string> = {
  APPROVED: 'Homologado',
  SUSPENDED: 'Suspenso',
  COMPLETED: 'Concluído',
};

function RelatorioDeUmPlano({ plano, ate }: { plano: PlanoDoProjeto; ate: string }) {
  const relatorio = useRelatorioGeral(plano.id, ate);
  const nome = plano.researcher?.full_name ?? 'Plano';
  return (
    <div className="mt-12 border-t-2 border-linha-forte pt-8 print:mt-0 print:break-before-page print:border-0 print:pt-0">
      {relatorio.isLoading ? (
        <Carregando forma="painel" rotulo={`Montando o relatório de ${nome}…`} />
      ) : relatorio.error || !relatorio.data ? (
        <div className="break-inside-avoid">
          <h2 className="font-serif text-titulo-secao text-tinta">
            {plano.title || 'Plano sem título'}
          </h2>
          <p className="text-texto-pequeno text-tinta-suave">
            {nome}: não foi possível montar este relatório até {dataCurta(ate)}. Se a vigência
            começa depois dessa data, escolha uma data final mais adiante.
          </p>
        </div>
      ) : (
        <RelatorioDoPlano dados={relatorio.data} />
      )}
    </div>
  );
}

/** /lab/:labId/projetos/:id/relatorio-geral: capa do projeto e o relatório de cada plano. */
export function RelatorioDoProjetoPage() {
  const { id = '', labId } = useParams();
  const projeto = useProject(id);
  const planos = usePlanosDoProjeto(id);
  const [ateDaUrl, setAte] = useDataFinal();
  // Uma data só para todos os planos: hoje no fuso do laboratório, se a URL não traz.
  const ate = ateDaUrl ?? hojeIsoLocal(new Date(), projeto.data?.lab?.timezone);
  // Imprimir só depois que o relatório de cada plano chegou.
  const carregandoPlanos = useIsFetching({ queryKey: ['relatorio-geral'] }) > 0;
  const p = projeto.data;
  const identidade = useIdentidadeDoLab(p?.lab_id);
  const voltar = `/lab/${labId ?? p?.lab_id ?? ''}/projetos/${id}`;

  return (
    <MolduraDeImpressao
      titulo={p ? `Relatório geral · ${p.code}` : 'Relatório geral do projeto'}
      cabecalho={p ? `${p.code} · ${p.title} · relatório geral do projeto` : 'Relatório geral'}
      voltarPara={voltar}
      rotuloVoltar="Voltar ao projeto"
      ate={ate}
      onMudarAte={setAte}
      pronto={Boolean(p && planos.data) && !carregandoPlanos}
    >
      {projeto.isLoading || planos.isLoading ? (
        <Carregando forma="pagina" rotulo="Montando o relatório geral do projeto…" />
      ) : projeto.error || planos.error || !p || !planos.data ? (
        <ErrorState
          titulo="Não foi possível montar o relatório geral do projeto."
          erro={projeto.error ?? planos.error}
          onRetry={() => {
            void projeto.refetch();
            void planos.refetch();
          }}
          acao={
            <LinkButton variante="discreto" to={voltar}>
              Voltar ao projeto
            </LinkButton>
          }
        />
      ) : (
        <div className="relatorio-geral">
          <section aria-labelledby="capa-projeto" className="print:break-after-page">
            {identidade.data ? <MarcaNoRelatorio lab={identidade.data} /> : null}
            <p className="text-texto-meta font-semibold tracking-wide text-tinta-suave uppercase">
              Relatório geral do projeto
            </p>
            <h1 id="capa-projeto" className="mt-1 font-serif text-titulo-pagina text-tinta">
              <span className="dado" translate="no">
                {p.code}
              </span>{' '}
              {p.title}
            </h1>
            <p className="text-texto-pequeno text-tinta-suave">
              {p.lab?.name ? `${p.lab.name} · ` : ''}até{' '}
              <span className="dado">{dataCurta(ate)}</span>
            </p>
            {planos.data.length > 0 ? (
              <table className="mt-6 w-full border-collapse text-texto-pequeno">
                <caption className="mb-2 text-left text-texto font-semibold text-tinta">
                  Planos incluídos
                </caption>
                <thead>
                  <tr className="border-b border-linha-forte text-left text-texto-meta text-tinta-suave">
                    <th scope="col" className="py-1 pr-2 font-medium">
                      Pesquisador(a)
                    </th>
                    <th scope="col" className="py-1 pr-2 font-medium">
                      Plano
                    </th>
                    <th scope="col" className="py-1 font-medium">
                      Situação
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {planos.data.map((pl) => (
                    <tr key={pl.id} className="border-b border-linha align-top">
                      <td className="py-1 pr-2 text-tinta">{pl.researcher?.full_name ?? '—'}</td>
                      <td className="py-1 pr-2 text-tinta">{pl.title || 'Plano sem título'}</td>
                      <td className="py-1 text-tinta">{SITUACAO[pl.status] ?? pl.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="mt-6 text-texto-pequeno text-tinta-suave">
                Nenhum plano homologado neste projeto ainda. O relatório geral reúne os planos a
                partir da homologação.
              </p>
            )}
          </section>
          {planos.data.map((pl) => (
            <RelatorioDeUmPlano key={pl.id} plano={pl} ate={ate} />
          ))}
        </div>
      )}
    </MolduraDeImpressao>
  );
}
