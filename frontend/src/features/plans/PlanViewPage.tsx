import { useLocation, useParams } from 'react-router-dom';
import {
  Aviso,
  Carregando,
  Data,
  ErrorState,
  GradeDePrazos,
  LinkButton,
  Pagina,
  ResourceList,
  ResourceRow,
  Section,
  StatusTag,
  Sumario,
} from '../../components';
import { CheckCircle, FileText } from '../../components/icones';
import { formatarPeriodo, formatarNumero } from '../../lib/formatos';
import { useAuth } from '../auth/AuthContext';
import { BolsasDoPlano } from '../bolsas/BolsasDoPlano';
import { MandarMensagem } from '../mensagens/MandarMensagem';
import { useActivityProgress, useReportSlots } from '../reports/reportApi';
import { CienciaDoPlano } from './CienciaDoPlano';
import { PainelDaCoordenacao } from './PainelDaCoordenacao';
import { PlanoEmAndamento } from './PlanoEmAndamento';
import { hojeIsoLocal, situacaoDoPrazo } from '../reports/reportUtils';
import {
  ehEncarregadoDoPlano,
  equipeDoPlano,
  rotuloEquipe,
  usePlan,
  useUpcomingSlots,
} from './planApi';
import { PlanTeamPanel } from './PlanTeamPanel';
import { PlanView } from './PlanView';
import { TABS } from './planTypes';
import { StatusChangeCard } from './StatusChangeCard';
import { usePlanRole } from './usePlanRole';

const FREQUENCIA: Record<string, string> = {
  WEEKLY: 'semanal',
  BIWEEKLY: 'quinzenal',
  MONTHLY: 'mensal',
};
const DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

export function PlanViewPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const aviso = (location.state as { aviso?: string } | null)?.aviso;
  const plano = usePlan(id);
  const papel = usePlanRole(plano.data?.meta);
  const prazos = useUpcomingSlots(id, plano.data?.meta.status);
  const temRelatorios =
    plano.data?.meta.status === 'APPROVED' ||
    plano.data?.meta.status === 'SUSPENDED' ||
    plano.data?.meta.status === 'COMPLETED';
  const slots = useReportSlots(id, temRelatorios);
  const progresso = useActivityProgress(id, temRelatorios);
  // Os próximos prazos e a lista de todos os prazos (o calendário) vêm de consultas separadas.
  const prazosCarregando =
    Boolean(plano.data?.meta.report_frequency) &&
    (prazos.isLoading || (temRelatorios && slots.isLoading));

  if (plano.isLoading) return <Carregando forma="pagina" rotulo="Carregando o plano…" />;
  if (plano.error || !plano.data) {
    return (
      <Pagina titulo="Plano de trabalho">
        <ErrorState
          titulo="Não foi possível abrir o plano."
          erro={plano.error}
          orientacao="Confira se o link está certo e se você participa deste projeto."
          onRetry={() => void plano.refetch()}
        />
      </Pagina>
    );
  }
  const { meta, draft } = plano.data;
  const projectLabel = meta.project ? `${meta.project.code} · ${meta.project.title}` : '';
  const podeEditar = papel.dono && (meta.status === 'DRAFT' || meta.status === 'NEEDS_REVISION');
  const podeRevisar =
    papel.supervisiona && (meta.status === 'SUBMITTED' || meta.status === 'NEEDS_REVISION');
  const podeMudarSituacao =
    papel.supervisiona &&
    (meta.status === 'APPROVED' ||
      meta.status === 'SUSPENDED' ||
      (papel.comoCoordenacao && (meta.status === 'COMPLETED' || meta.status === 'CANCELLED')));
  const meu = ehEncarregadoDoPlano(meta, user?.id);
  const equipe = equipeDoPlano(meta);
  const podeGerenciarEquipe = papel.administra || podeEditar;

  const hoje = hojeIsoLocal(new Date(), meta.project?.lab?.timezone);
  const todosSlots = slots.data ?? [];
  const enviados = todosSlots
    .filter((s) => s.report_id !== null)
    .sort((a, b) => b.period_start.localeCompare(a.period_start))
    .slice(0, 5);

  return (
    <Pagina
      titulo={draft.title.trim() || 'Plano sem título'}
      tituloDaAba="Plano de trabalho"
      trilha={[
        meu ? { rotulo: 'Meus planos', para: '/planos' } : { rotulo: 'Início', para: '/' },
        { rotulo: 'Plano' },
      ]}
      aoLado={<StatusTag plano={meta.status} />}
      contexto={
        <>
          {rotuloEquipe(meta)} ·{' '}
          <span className="dado text-sobre-petroleo" translate="no">
            {meta.project?.code}
          </span>{' '}
          {meta.project?.title}
        </>
      }
      atalhos={
        <LinkButton
          variante="secundario"
          sobreFaixa
          to={`/planos/${id}/tarefas`}
          icone={<CheckCircle size={18} />}
        >
          Tarefas
        </LinkButton>
      }
      acoes={
        <>
          {/* Fase 2B (H4): falar com quem é responsável pelo plano. */}
          {meta.researcher_id && meta.researcher_id !== user?.id ? (
            <MandarMensagem pessoaId={meta.researcher_id} labId={meta.project?.lab_id} sobreFaixa />
          ) : null}
          {temRelatorios ? (
            <LinkButton
              variante="secundario"
              sobreFaixa
              to={`/planos/${id}/relatorio-geral`}
              icone={<FileText size={18} />}
            >
              Relatório geral
            </LinkButton>
          ) : null}
        </>
      }
      acaoPrincipal={
        <>
          {podeEditar ? (
            <LinkButton variante="vez" to={`/planos/${id}/editar`}>
              Editar plano
            </LinkButton>
          ) : null}
          {papel.comoCoordenacao ? (
            <LinkButton
              variante={podeRevisar ? 'secundario' : 'vez'}
              sobreFaixa={podeRevisar}
              to={`/planos/${id}/editar`}
            >
              Editar como coordenação
            </LinkButton>
          ) : null}
          {podeRevisar ? (
            <LinkButton variante="vez" to={`/planos/${id}/revisar`}>
              Revisar plano
            </LinkButton>
          ) : null}
        </>
      }
    >
      {/* Em telas largas, o sumário em galhos acompanha a leitura ao lado do plano. */}
      <div className="min-[90rem]:grid min-[90rem]:grid-cols-[minmax(0,1fr)_12rem] min-[90rem]:gap-12">
        <div className="min-w-0">
          {aviso ? (
            <div className="mb-6">
              <Aviso tom="sucesso">{aviso}</Aviso>
            </div>
          ) : null}
          {meu ? <CienciaDoPlano planId={id} /> : null}

          {meta.report_frequency && prazos.data ? (
            <Section
              primeira
              id="plano-relatorios"
              titulo="Relatórios"
              descricao={
                <>
                  Frequência {FREQUENCIA[meta.report_frequency]}
                  {meta.due_weekday !== null ? `, prazo na ${DIAS[meta.due_weekday]}` : ''}
                  {meta.due_day_of_month !== null ? `, prazo no dia ${meta.due_day_of_month}` : ''}
                  {meta.require_image ? ' · imagem obrigatória' : ''} ·{' '}
                  <span className="dado">{formatarNumero(prazos.data.total)}</span> relatórios
                  previstos.
                  {prazos.data.proximos.length > 0 ? (
                    <>
                      {' '}
                      Próximos prazos:{' '}
                      {prazos.data.proximos.map((p, i) => (
                        <span key={p.due_date}>
                          {i > 0 ? ', ' : ''}
                          <Data valor={p.due_date} />
                        </span>
                      ))}
                      .
                    </>
                  ) : null}
                </>
              }
              acao={
                <LinkButton variante="secundario" to={`/planos/${id}/relatorios`}>
                  Ver todos os prazos
                </LinkButton>
              }
            >
              <PlanoEmAndamento
                planId={id}
                inicio={draft.start_date || null}
                atividades={draft.activities}
                declarado={progresso.data?.declarado ?? {}}
              />
              {todosSlots.length > 0 ? (
                <div className="mb-6">
                  <GradeDePrazos
                    prazos={todosSlots}
                    hoje={hoje}
                    linkPara={(s) => `/planos/${id}/relatorios/${s.slot_id}`}
                  />
                </div>
              ) : null}
              {enviados.length > 0 ? (
                <ResourceList rotulo="Últimos relatórios enviados">
                  {enviados.map((s) => (
                    <ResourceRow
                      key={s.slot_id}
                      para={`/planos/${id}/relatorios/${s.slot_id}`}
                      titulo={
                        <span className="dado">
                          {formatarPeriodo(s.period_start, s.period_end)}
                        </span>
                      }
                      meta={
                        s.submitted_at ? (
                          <span>
                            enviado{' '}
                            <Data valor={s.submitted_at} fuso={meta.project?.lab?.timezone} />
                          </span>
                        ) : null
                      }
                      status={<StatusTag prazo={situacaoDoPrazo(s, hoje)} />}
                    />
                  ))}
                </ResourceList>
              ) : (
                <p className="text-texto-pequeno text-tinta-suave">
                  Nenhum relatório enviado ainda.
                </p>
              )}
            </Section>
          ) : prazosCarregando ? (
            // Reserva o lugar da seção enquanto os prazos carregam: sem isso, ela aparece depois
            // e empurra o plano inteiro para baixo (deslocamento medido pelos robôs).
            <Section primeira id="plano-relatorios" titulo="Relatórios">
              <div className="min-h-72">
                <Carregando forma="lista" linhas={4} rotulo="Carregando os prazos do plano…" />
              </div>
            </Section>
          ) : null}

          {/* O resto do plano espera os prazos: quando a seção Relatórios crescia de uma vez, ela
              empurrava o plano inteiro para fora da tela, sobretudo no celular (medido pelos
              robôs). Os prazos chegam em uma fração de segundo. */}
          {prazosCarregando ? null : (
            <>
              {papel.comoCoordenacao ? (
                <div id="plano-coordenacao" className="mt-10">
                  <PainelDaCoordenacao
                    meta={meta}
                    inicio={draft.start_date}
                    fim={draft.end_date}
                    alteracoesPendentes={papel.alteracoesPendentes}
                  />
                </div>
              ) : null}
              {podeMudarSituacao ? (
                <div id="plano-situacao" className="mt-10">
                  <StatusChangeCard
                    planId={id}
                    status={meta.status}
                    comoCoordenacao={papel.comoCoordenacao}
                  />
                </div>
              ) : null}

              {equipe.length > 1 || podeGerenciarEquipe ? (
                <div id="plano-equipe" className="mt-8">
                  <PlanTeamPanel meta={meta} podeGerenciar={podeGerenciarEquipe} />
                </div>
              ) : null}

              <Section
                titulo="Plano de trabalho"
                primeira={!(meta.report_frequency && prazos.data)}
              >
                <PlanView
                  draft={draft}
                  projectLabel={projectLabel}
                  progressoPorAtividade={temRelatorios ? progresso.data?.map : undefined}
                  declaradoPorAtividade={temRelatorios ? progresso.data?.declarado : undefined}
                  equipe={equipe}
                />
              </Section>
              {/* Bolsa é de uma pessoa: o plano que aguarda o convite ainda não tem. */}
              {meta.researcher_id ? (
                <div id="plano-bolsas">
                  <BolsasDoPlano
                    planId={id}
                    researcherId={meta.researcher_id}
                    modalidadeDoPlano={draft.grant_modality}
                    administra={papel.administra}
                    fuso={meta.project?.lab?.timezone}
                  />
                </div>
              ) : null}
            </>
          )}
        </div>
        <aside aria-label="Sumário do plano" className="hidden min-[90rem]:block">
          <div className="sticky top-8">
            <Sumario
              grupos={[
                {
                  rotulo: 'Acompanhamento',
                  itens: [
                    { id: 'plano-relatorios', rotulo: 'Relatórios' },
                    { id: 'plano-situacao', rotulo: 'Situação do plano' },
                    { id: 'plano-equipe', rotulo: 'Equipe' },
                    { id: 'plano-bolsas', rotulo: 'Bolsas' },
                  ],
                },
                {
                  rotulo: 'Plano de trabalho',
                  itens: TABS.map((t) => ({ id: `ver-aba-${t.n}`, rotulo: `${t.n}. ${t.titulo}` })),
                },
              ]}
            />
          </div>
        </aside>
      </div>
    </Pagina>
  );
}
