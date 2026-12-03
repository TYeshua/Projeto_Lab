import { useLocation, useParams } from 'react-router-dom';
import {
  Aviso,
  Carregando,
  Data,
  EmptyState,
  ErrorState,
  GradeDePrazos,
  LinkButton,
  Pagina,
  Panel,
  ResourceList,
  ResourceRow,
  Section,
  StatusTag,
} from '../../components';
import { ArrowRight } from '../../components/icones';
import { formatarPeriodo } from '../../lib/formatos';
import type { ReportSlotRow } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { usePlan } from '../plans/planApi';
import { useReportSlots } from './reportApi';
import { escolherPrazoDaVez, hojeIsoLocal, situacaoDoPrazo } from './reportUtils';

export function PlanReportsPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const aviso = (location.state as { aviso?: string } | null)?.aviso;
  const plano = usePlan(id);
  const slots = useReportSlots(id, Boolean(id));

  if (plano.isLoading || slots.isLoading) {
    return <Carregando forma="pagina" rotulo="Carregando os prazos…" />;
  }
  const erro = plano.error ?? slots.error;
  if (erro || !plano.data) {
    return (
      <Pagina titulo="Prazos e relatórios">
        <ErrorState
          titulo="Não foi possível carregar os prazos."
          erro={erro}
          onRetry={() => {
            void plano.refetch();
            void slots.refetch();
          }}
        />
      </Pagina>
    );
  }

  const { meta, draft } = plano.data;
  const fuso = meta.project?.lab?.timezone;
  const lista = slots.data ?? [];
  const hoje = hojeIsoLocal(new Date(), fuso);
  const meu = meta.researcher_id === user?.id;
  const vez = escolherPrazoDaVez(lista, hoje);
  const situacaoDaVez = vez ? situacaoDoPrazo(vez, hoje) : null;
  const pendenteDaVez =
    situacaoDaVez === 'aberto' || situacaoDaVez === 'atrasado' || situacaoDaVez === 'ajuste';
  // Do mais recente ao mais antigo; os futuros ficam num grupo à parte, em ordem.
  const iniciados = lista
    .filter((s) => s.period_start <= hoje)
    .sort((a, b) => b.period_start.localeCompare(a.period_start));
  const futuros = lista
    .filter((s) => s.period_start > hoje)
    .sort((a, b) => a.period_start.localeCompare(b.period_start));

  const linha = (s: ReportSlotRow) => {
    const situacao = situacaoDoPrazo(s, hoje);
    return (
      <ResourceRow
        key={s.slot_id}
        para={`/planos/${id}/relatorios/${s.slot_id}`}
        destaque={s.slot_id === vez?.slot_id && pendenteDaVez}
        titulo={<span className="dado">{formatarPeriodo(s.period_start, s.period_end)}</span>}
        meta={
          <>
            <span>
              prazo <Data valor={s.due_date} />
            </span>
            {s.submitted_at ? (
              <span>
                enviado <Data valor={s.submitted_at} fuso={fuso} />
              </span>
            ) : null}
          </>
        }
        status={<StatusTag prazo={situacao} />}
      />
    );
  };

  return (
    <Pagina
      titulo="Prazos e relatórios"
      trilha={[
        meu ? { rotulo: 'Meus planos', para: '/planos' } : { rotulo: 'Início', para: '/' },
        { rotulo: 'Plano', para: `/planos/${id}` },
        { rotulo: 'Prazos' },
      ]}
      contexto={
        <>
          {draft.title.trim() || 'Plano sem título'}
          {meta.researcher?.full_name ? ` · ${meta.researcher.full_name}` : ''}
        </>
      }
    >
      {aviso ? (
        <div className="mb-6">
          <Aviso tom="sucesso">{aviso}</Aviso>
        </div>
      ) : null}

      {lista.length === 0 ? (
        <EmptyState
          titulo="Nenhum prazo gerado para este plano ainda."
          descricao="Os prazos são criados quando a coordenação homologa o plano."
          acao={
            <LinkButton variante="secundario" to={`/planos/${id}`}>
              Ver o plano
            </LinkButton>
          }
        />
      ) : (
        <>
          {meu && vez && situacaoDaVez && pendenteDaVez ? (
            <Panel
              tom="vez"
              as="div"
              className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="flex flex-wrap items-center gap-2 font-semibold text-tinta">
                  Relatório da vez <StatusTag prazo={situacaoDaVez} />
                </p>
                <p className="dado mt-1 text-texto text-tinta">
                  {formatarPeriodo(vez.period_start, vez.period_end)} · prazo{' '}
                  <Data valor={vez.due_date} />
                </p>
              </div>
              <LinkButton
                variante="vez"
                icone={<ArrowRight size={16} />}
                to={`/planos/${id}/relatorios/${vez.slot_id}`}
              >
                {situacaoDaVez === 'ajuste' ? 'Corrigir e reenviar' : 'Escrever relatório'}
              </LinkButton>
            </Panel>
          ) : null}

          <GradeDePrazos
            prazos={lista}
            hoje={hoje}
            linkPara={(s) => `/planos/${id}/relatorios/${s.slot_id}`}
          />

          <Section titulo={`Prazos até hoje (${iniciados.length})`}>
            <ResourceList rotulo="Prazos até hoje">{iniciados.map(linha)}</ResourceList>
          </Section>
          {futuros.length > 0 ? (
            <Section titulo={`Próximos prazos (${futuros.length})`}>
              <ResourceList rotulo="Próximos prazos">{futuros.map(linha)}</ResourceList>
            </Section>
          ) : null}
        </>
      )}
    </Pagina>
  );
}
