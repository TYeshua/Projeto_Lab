import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  Aviso,
  BarraProgresso,
  Button,
  Carregando,
  Data,
  Dialog,
  EmptyState,
  IconeStatus,
  ErrorState,
  FilterBar,
  GradeDePrazos,
  LevelTag,
  LinkButton,
  Pagina,
  Pagination,
  Panel,
  ResourceList,
  ResourceRow,
  Section,
  StatusTag,
} from '../../components';
import { ArrowRight, Plus } from '../../components/icones';
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL } from '../../lib/academicLevel';
import { engineClient } from '../../lib/engineClient';
import { formatarPercentual, formatarPeriodo, hojeNoFuso } from '../../lib/formatos';
import type { AcademicLevel } from '../../types/domain';
import { isEngineError } from '../../types/engine';
import { useAuth } from '../auth/AuthContext';
import {
  useLabProjects,
  useMyLabs,
  useMyMemberships,
  useMyMentees,
  useProjectMembers,
} from '../lab/labApi';
import {
  ehEncarregadoDoPlano,
  rotuloEquipe,
  usePlan,
  useSupervisedPlanIds,
  useVisiblePlans,
  type LoadedPlan,
} from '../plans/planApi';
import { CATEGORIA_LABEL } from '../plans/planTypes';
import { useActivityProgress, useReportSlots, useReviewQueuePage } from '../reports/reportApi';
import { escolherPrazoDaVez, hojeIsoLocal, situacaoDoPrazo } from '../reports/reportUtils';
import { laboratoriosDaPessoa, TODOS, useEscopoDeLab } from '../../shell/escopoDeLab';
import { agruparContextosPorLab, type LabHomeContext } from './homeGrouping';
import { LinhaDaFila } from '../reports/LinhaDaFila';
import { NewPlanForm } from './NewPlanForm';
import { LinhaDeOrientando } from './OrientandosPage';
import { Ajuda } from '../ajuda/Ajuda';

const DIA_MS = 86_400_000;

function diasAte(hoje: string, data: string): number {
  return Math.round((Date.parse(`${data}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / DIA_MS);
}

function textoDoPrazo(hoje: string, vencimento: string): string {
  const d = diasAte(hoje, vencimento);
  if (d === 0) return 'vence hoje';
  if (d === 1) return 'vence amanhã';
  if (d > 1) return `vence em ${d} dias`;
  return d === -1 ? 'venceu ontem' : `venceu há ${-d} dias`;
}

// ---------------------------------------------------------------- relatório da vez

function PainelDaVez({ plano, comLab = false }: { plano: LoadedPlan; comLab?: boolean }) {
  const { meta } = plano;
  // A lista traz o plano em resumo; as atividades vêm do plano completo.
  const completo = usePlan(meta.id);
  const draft = completo.data?.draft ?? plano.draft;
  const fuso = meta.project?.lab?.timezone;
  const prazos = useReportSlots(meta.id);
  const progresso = useActivityProgress(meta.id);
  const hoje = hojeIsoLocal(new Date(), fuso);
  const vez = prazos.data ? escolherPrazoDaVez(prazos.data, hoje) : null;
  const situacao = vez ? situacaoDoPrazo(vez, hoje) : null;
  const linkDoPrazo = vez
    ? `/planos/${meta.id}/relatorios/${vez.slot_id}`
    : `/planos/${meta.id}/relatorios`;
  const pendente = situacao === 'aberto' || situacao === 'atrasado' || situacao === 'ajuste';

  if (prazos.isLoading)
    return <Carregando forma="painel" rotulo="Carregando o relatório da vez…" />;
  if (prazos.error) {
    return (
      <ErrorState
        titulo="Não foi possível carregar os prazos do plano."
        erro={prazos.error}
        onRetry={() => void prazos.refetch()}
      />
    );
  }

  return (
    <section aria-labelledby={`vez-${meta.id}`} className="flex flex-col gap-6">
      {vez && situacao ? (
        <Panel
          tom="vez"
          as="div"
          className="flex flex-col gap-4 sm:p-6 lg:flex-row lg:items-end lg:justify-between"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 id={`vez-${meta.id}`} className="text-titulo-secao font-semibold text-tinta">
                Relatório da vez
              </h2>
              <StatusTag prazo={situacao} />
            </div>
            <p className="dado mt-3 text-texto-destaque text-tinta">
              {formatarPeriodo(vez.period_start, vez.period_end)}
            </p>
            <p className="mt-1 text-texto-pequeno text-tinta-suave">
              Prazo <Data valor={vez.due_date} className="text-tinta" />,{' '}
              {textoDoPrazo(hoje, vez.due_date)}
              {' · '}
              {comLab && meta.project?.lab?.name ? `${meta.project.lab.name} · ` : ''}
              <span className="dado" translate="no">
                {meta.project?.code}
              </span>{' '}
              {draft.title.trim() || 'Plano sem título'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {pendente ? (
              <LinkButton variante="vez" to={linkDoPrazo} icone={<ArrowRight size={16} />}>
                {situacao === 'ajuste' ? 'Corrigir e reenviar' : 'Escrever relatório'}
              </LinkButton>
            ) : (
              <LinkButton variante="secundario" to={linkDoPrazo}>
                Ver prazo
              </LinkButton>
            )}
          </div>
        </Panel>
      ) : (
        <h2 id={`vez-${meta.id}`} className="sr-only">
          Plano {draft.title}
        </h2>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-texto font-semibold text-tinta">Prazos do plano</h3>
            <LinkButton variante="discreto" to={`/planos/${meta.id}/relatorios`}>
              Todos os prazos
            </LinkButton>
          </div>
          {prazos.data && prazos.data.length > 0 ? (
            <GradeDePrazos
              prazos={prazos.data}
              hoje={hoje}
              linkPara={(p) => `/planos/${meta.id}/relatorios/${p.slot_id}`}
              rotulo={`Prazos do plano ${draft.title}`}
            />
          ) : (
            <p className="text-texto-pequeno text-tinta-suave">
              Os prazos aparecem depois da homologação.
            </p>
          )}
        </div>
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-texto font-semibold text-tinta">Progresso validado</h3>
            <StatusTag plano={meta.status} />
          </div>
          {completo.isLoading ? (
            <Carregando forma="lista" linhas={3} rotulo="Carregando as atividades do plano…" />
          ) : null}
          <ul className="flex flex-col gap-3">
            {draft.activities.map((a) => (
              <li key={a.id}>
                <div className="mb-1 flex items-baseline justify-between gap-3 text-texto-pequeno">
                  <span className="min-w-0 truncate text-tinta">{a.title}</span>
                  <span className="shrink-0 text-texto-meta text-tinta-suave">
                    {CATEGORIA_LABEL[a.category]}
                  </span>
                </div>
                <BarraProgresso
                  valor={progresso.data?.map[a.id] ?? 0}
                  label={`Progresso validado de ${a.title}`}
                  mostrarValor
                />
                {progresso.data?.declarado[a.id] ? (
                  <span className="text-texto-meta text-tinta-suave">
                    inclui {progresso.data.declarado[a.id]}% declarado na adesão
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          <LinkButton variante="discreto" to={`/planos/${meta.id}`} className="mt-3 -ml-4">
            Ver plano
          </LinkButton>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- plano em edição

function PlanoEmEdicao({ plano, comLab = false }: { plano: LoadedPlan; comLab?: boolean }) {
  const { meta } = plano;
  // A completude é calculada sobre o plano inteiro (a lista traz só o resumo).
  const completo = usePlan(meta.id);
  const draft = completo.data?.draft ?? plano.draft;
  const statusMotor = useSyncExternalStore(
    (cb) => engineClient.subscribe(cb),
    () => engineClient.status,
  );
  const [completude, setCompletude] = useState<number | null>(null);
  useEffect(() => {
    if (!completo.data) return;
    let ativo = true;
    engineClient
      .call('validar_plano', draft as unknown as Record<string, unknown>)
      .then((r) => {
        if (ativo && !isEngineError(r)) setCompletude(r.completude);
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [draft, completo.data]);
  const ajustes = meta.status === 'NEEDS_REVISION';
  return (
    <Panel
      tom="superficie"
      as="section"
      className="flex flex-col gap-4 sm:p-6"
      aria-label={`Plano ${draft.title}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-texto-meta text-tinta-suave">
            {comLab && meta.project?.lab?.name ? `${meta.project.lab.name} · ` : ''}
            <span className="dado" translate="no">
              {meta.project?.code}
            </span>
          </p>
          <h2 className="text-titulo-secao font-semibold wrap-break-word text-tinta">
            {draft.title.trim() || 'Plano sem título'}
          </h2>
        </div>
        <StatusTag plano={meta.status} />
      </div>
      <div className="max-w-md">
        <div className="mb-1 flex justify-between text-texto-meta text-tinta-suave">
          <span>Completude</span>
          <span className="dado">
            {completude === null
              ? statusMotor === 'error'
                ? '—'
                : 'calculando…'
              : formatarPercentual(completude)}
          </span>
        </div>
        <BarraProgresso valor={completude ?? 0} label={`Completude do plano ${draft.title}`} />
      </div>
      <div className="flex flex-wrap gap-2">
        <LinkButton variante="vez" to={`/planos/${meta.id}/editar`}>
          {ajustes ? 'Fazer ajustes' : 'Continuar'}
        </LinkButton>
        <LinkButton variante="secundario" to={`/planos/${meta.id}`}>
          Ver plano
        </LinkButton>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- fila (supervisão)

function ResumoDaFila() {
  const fila = useReviewQueuePage({ limit: 50, offset: 0 });
  const [agora] = useState(() => Date.now());
  const itens = fila.data?.items ?? [];
  const mais72h = itens.filter((i) => agora - Date.parse(i.submitted_at) > 72 * 3_600_000).length;
  const reenviados = itens.filter((i) => Boolean(i.resubmitted_at)).length;
  const total = fila.data?.total ?? 0;

  return (
    <Section
      titulo="Revisões"
      primeira
      acao={
        <LinkButton variante="secundario" to="/revisoes">
          Ver fila completa
        </LinkButton>
      }
    >
      {fila.isLoading ? (
        <Carregando forma="lista" linhas={3} rotulo="Carregando a fila…" />
      ) : fila.error ? (
        <ErrorState
          titulo="Não foi possível carregar a fila."
          erro={fila.error}
          onRetry={() => void fila.refetch()}
        />
      ) : (
        <>
          <dl className="mb-5 grid grid-cols-3 gap-3 sm:max-w-xl">
            {(
              [
                ['Aguardando revisão', total],
                ['Há mais de 72 h', mais72h],
                ['Reenviados', reenviados],
              ] as const
            ).map(([rotulo, valor]) => {
              // A meta do piloto é revisar em até 72 h: acima disso o número fica em "Atrasado".
              const alerta = rotulo === 'Há mais de 72 h' && valor > 0;
              return (
                <div
                  key={rotulo}
                  className={`rounded-painel border px-3 py-3 ${
                    alerta ? 'border-atrasado-texto/40 bg-atrasado-tint' : 'border-linha'
                  }`}
                >
                  <dt
                    className={`flex items-center gap-1 text-texto-meta ${
                      alerta ? 'font-medium text-atrasado-texto' : 'text-tinta-suave'
                    }`}
                  >
                    {alerta ? <IconeStatus nome="XCircle" size={14} /> : null}
                    {rotulo}
                  </dt>
                  <dd
                    className={`dado mt-1 text-numero-grande font-medium ${
                      alerta ? 'text-atrasado-texto' : 'text-tinta'
                    }`}
                  >
                    {valor}
                  </dd>
                </div>
              );
            })}
          </dl>
          {itens.length === 0 ? (
            <EmptyState
              titulo="Nenhum relatório aguardando sua revisão."
              descricao="Quando alguém dos planos que você acompanha enviar um relatório, ele aparece aqui."
            />
          ) : (
            <ResourceList rotulo="Os 5 relatórios mais antigos da fila">
              {itens.slice(0, 5).map((i, n) => (
                <LinhaDaFila key={i.id} item={i} destaque={n === 0} />
              ))}
            </ResourceList>
          )}
        </>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------- laboratório (coordenação)

function ContagemDePedidos({
  labId,
  projectId,
  code,
}: {
  labId: string;
  projectId: string;
  code: string;
}) {
  const membros = useProjectMembers(projectId);
  const pendentes = (membros.data ?? []).filter((m) => m.status === 'PENDING').length;
  if (pendentes === 0) return null;
  return (
    <ResourceRow
      para={`/lab/${labId}/projetos/${projectId}`}
      destaque
      titulo={`${pendentes} ${pendentes === 1 ? 'pedido de entrada' : 'pedidos de entrada'}`}
      contexto={
        <>
          no projeto <span className="dado">{code}</span>
        </>
      }
      status={<StatusTag situacao="aguardando" rotulo="Aprovar membros" />}
    />
  );
}

function BlocoDoLaboratorio({ grupo }: { grupo: LabHomeContext }) {
  const projetos = useLabProjects(grupo.labId);
  const aguardando = grupo.planosCoordenacao.filter((p) => p.meta.status === 'SUBMITTED');
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <LinkButton variante="secundario" to={`/lab/${grupo.labId}`}>
          Gerenciar laboratório
        </LinkButton>
        <LinkButton variante="discreto" to={`/lab/${grupo.labId}/piloto`}>
          Métricas do piloto
        </LinkButton>
      </div>
      <div>
        <h3 className="mb-3 text-texto font-semibold text-tinta">
          Aguardando homologação ({aguardando.length})
        </h3>
        {aguardando.length === 0 ? (
          <p className="text-texto-pequeno text-tinta-suave">Nenhum plano esperando sua decisão.</p>
        ) : (
          <ResourceList rotulo="Planos aguardando homologação">
            {aguardando.map((p) => (
              <ResourceRow
                key={p.meta.id}
                para={`/planos/${p.meta.id}/revisar`}
                destaque
                titulo={p.draft.title.trim() || 'Plano sem título'}
                contexto={
                  <>
                    {rotuloEquipe(p.meta)} · <span className="dado">{p.meta.project?.code}</span>
                  </>
                }
                aoLadoDoTitulo={<LevelTag level={p.meta.researcher?.academic_level} />}
                status={<StatusTag plano={p.meta.status} />}
              />
            ))}
          </ResourceList>
        )}
      </div>
      <ul aria-label="Pedidos de entrada nos projetos" className="empty:hidden">
        {(projetos.data ?? []).map((p) => (
          <ContagemDePedidos key={p.id} labId={grupo.labId} projectId={p.id} code={p.code} />
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- listas de planos

const POR_PAGINA = 10;

function ListaDePlanos({
  titulo,
  descricao,
  planos,
  link,
  vazio,
}: {
  titulo: string;
  descricao?: string;
  planos: LoadedPlan[];
  link: (p: LoadedPlan) => string;
  vazio: string;
}) {
  const [busca, setBusca] = useState('');
  const [projetoId, setProjetoId] = useState('');
  const [nivel, setNivel] = useState<AcademicLevel | ''>('');
  const [desloc, setDesloc] = useState(0);

  const projetos = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const p of planos) {
      if (p.meta.project) {
        mapa.set(p.meta.project.id, `${p.meta.project.code} · ${p.meta.project.title}`);
      }
    }
    return [...mapa.entries()]
      .map(([valor, rotulo]) => ({ valor, rotulo }))
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo));
  }, [planos]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return planos.filter((p) => {
      if (projetoId && p.meta.project_id !== projetoId) return false;
      if (nivel && p.meta.researcher?.academic_level !== nivel) return false;
      if (!q) return true;
      return (
        (p.meta.researcher?.full_name ?? '').toLowerCase().includes(q) ||
        (p.draft.title ?? '').toLowerCase().includes(q)
      );
    });
  }, [planos, busca, projetoId, nivel]);

  const mudar = (f: () => void) => {
    f();
    setDesloc(0);
  };
  const idBase = titulo.toLowerCase().replace(/\W+/g, '-');

  return (
    <div>
      <h3 className="text-texto font-semibold text-tinta">
        {titulo} ({planos.length})
      </h3>
      {descricao ? <p className="mt-1 text-texto-pequeno text-tinta-suave">{descricao}</p> : null}
      {planos.length > POR_PAGINA ? (
        <div className="mt-4">
          <FilterBar
            busca={{
              id: `busca-${idBase}`,
              rotulo: 'Buscar por nome',
              placeholder: 'Pesquisador(a) ou título…',
              valor: busca,
              onChange: (v) => mudar(() => setBusca(v)),
            }}
            filtros={[
              {
                id: `projeto-${idBase}`,
                rotulo: 'Projeto',
                todos: 'Todos os projetos',
                valor: projetoId,
                opcoes: projetos,
                onChange: (v) => mudar(() => setProjetoId(v)),
              },
              {
                id: `nivel-${idBase}`,
                rotulo: 'Nível',
                todos: 'Todos os níveis',
                valor: nivel,
                opcoes: ACADEMIC_LEVELS.map((l) => ({ valor: l, rotulo: ACADEMIC_LEVEL_LABEL[l] })),
                onChange: (v) => mudar(() => setNivel(v as AcademicLevel | '')),
              },
            ]}
          />
        </div>
      ) : null}
      <div className="mt-4">
        {planos.length === 0 ? (
          <p className="text-texto-pequeno text-tinta-suave">{vazio}</p>
        ) : filtrados.length === 0 ? (
          <p className="text-texto-pequeno text-tinta-suave">
            Nenhum plano corresponde aos filtros.
          </p>
        ) : (
          <>
            <ResourceList rotulo={titulo}>
              {filtrados.slice(desloc, desloc + POR_PAGINA).map((p) => (
                <ResourceRow
                  key={p.meta.id}
                  para={link(p)}
                  titulo={p.draft.title.trim() || 'Plano sem título'}
                  contexto={
                    <>
                      {rotuloEquipe(p.meta)} · <span className="dado">{p.meta.project?.code}</span>
                    </>
                  }
                  aoLadoDoTitulo={<LevelTag level={p.meta.researcher?.academic_level} />}
                  status={<StatusTag plano={p.meta.status} />}
                />
              ))}
            </ResourceList>
            {filtrados.length > POR_PAGINA ? (
              <Pagination
                total={filtrados.length}
                limite={POR_PAGINA}
                deslocamento={desloc}
                onMudar={setDesloc}
              />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

function MeusPlanos({ grupo }: { grupo: LabHomeContext }) {
  const [novo, setNovo] = useState(false);
  const outros = grupo.meusPlanos.filter(
    (p) => !['APPROVED', 'DRAFT', 'NEEDS_REVISION'].includes(p.meta.status),
  );
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-texto font-semibold text-tinta">Meus planos</h3>
        {grupo.projetosPesquisador.length > 0 ? (
          <Button variante="secundario" icone={<Plus size={16} />} onClick={() => setNovo(true)}>
            Novo plano
          </Button>
        ) : null}
      </div>
      {grupo.meusPlanos.length === 0 ? (
        <p className="mt-2 text-texto-pequeno text-tinta-suave">
          Você ainda não tem planos neste laboratório. Use “Novo plano” para começar.
        </p>
      ) : outros.length > 0 ? (
        <ResourceList rotulo="Outros planos" className="mt-3">
          {outros.map((p) => (
            <ResourceRow
              key={p.meta.id}
              para={`/planos/${p.meta.id}`}
              titulo={p.draft.title.trim() || 'Plano sem título'}
              contexto={<span className="dado">{p.meta.project?.code}</span>}
              status={<StatusTag plano={p.meta.status} />}
            />
          ))}
        </ResourceList>
      ) : (
        <p className="mt-2 text-texto-pequeno text-tinta-suave">
          Seus planos em andamento aparecem no topo desta página.
        </p>
      )}
      <Dialog aberto={novo} onFechar={() => setNovo(false)} titulo="Novo plano de trabalho">
        <NewPlanForm projetos={grupo.projetosPesquisador} planosAnteriores={grupo.meusPlanos} />
      </Dialog>
    </div>
  );
}

/** Fase 2B (H2): o papel da pessoa neste laboratório, com os nomes de sempre. */
export function descreverPapeis(grupo: LabHomeContext): string {
  const papeis: string[] = [];
  if (grupo.isLabAdmin) papeis.push(grupo.isTitular ? 'Coordenação' : 'Vice-coordenação');
  if (grupo.projetosPesquisador.length > 0 || grupo.meusPlanos.length > 0) papeis.push('Bolsista');
  if (grupo.projetosColaborador.length > 0) papeis.push('Colaborador');
  if (grupo.projetosRevisor.length > 0) papeis.push('Supervisor');
  if (grupo.orientandos.length > 0) papeis.push('Orientação');
  if (grupo.pendentes.length > 0) papeis.push('Pedido pendente');
  return papeis.join(' · ') || 'Membro';
}

/** Colaborador: sem plano, trabalha nos quadros de tarefas, nas demandas e na agenda. */
function Colaboracao({ grupo }: { grupo: LabHomeContext }) {
  return (
    <div>
      <h3 className="mb-1 text-texto font-semibold text-tinta">Onde você colabora</h3>
      <p className="medida mb-2 text-texto-pequeno text-tinta-suave">
        Como colaborador(a), você participa das tarefas, das demandas e da agenda, sem plano de
        trabalho nem relatório periódico.
      </p>
      <ul className="flex flex-col gap-2">
        {grupo.projetosColaborador.map((p) => (
          <li key={p.id}>
            <Link
              to={`/lab/${grupo.labId}/projetos/${p.id}/tarefas`}
              className="font-medium text-petroleo-link underline-offset-2 hover:underline"
            >
              Tarefas de {p.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GrupoDoLaboratorio({ grupo }: { grupo: LabHomeContext }) {
  const emRevisao = (p: LoadedPlan) =>
    p.meta.status === 'SUBMITTED' || p.meta.status === 'NEEDS_REVISION';
  const temPesquisa = grupo.projetosPesquisador.length > 0 || grupo.meusPlanos.length > 0;
  return (
    <Section titulo={grupo.labName} descricao={descreverPapeis(grupo)}>
      <div className="flex flex-col gap-8">
        {grupo.pendentes.map((p) => (
          <Aviso key={p.membership_id} tom="info">
            Pedido de entrada em <strong>{p.project_title}</strong> ({p.lab_name}) aguardando
            aprovação do coordenador.
          </Aviso>
        ))}
        {grupo.isLabAdmin ? <BlocoDoLaboratorio grupo={grupo} /> : null}
        {grupo.orientandos.length > 0 ? (
          <div>
            <h3 className="mb-2 text-texto font-semibold text-tinta">
              Meus orientandos ({grupo.orientandos.length})
            </h3>
            <ul aria-label="Orientandos" className="border-y border-linha">
              {grupo.orientandos.map((m) => (
                <LinhaDeOrientando key={m.mentorship_id} m={m} />
              ))}
            </ul>
          </div>
        ) : null}
        {grupo.planosAcompanhados.length > 0 ? (
          <ListaDePlanos
            titulo="Planos que você acompanha"
            descricao="Como supervisor(a) do projeto ou orientador(a) designado(a). Os que pedem sua revisão aparecem primeiro."
            planos={grupo.planosAcompanhados}
            link={(p) => (emRevisao(p) ? `/planos/${p.meta.id}/revisar` : `/planos/${p.meta.id}`)}
            vazio="Nenhum plano."
          />
        ) : null}
        {grupo.isLabAdmin ? (
          <ListaDePlanos
            titulo="Todos os planos"
            planos={grupo.planosCoordenacao}
            link={(p) => `/planos/${p.meta.id}`}
            vazio="Nenhum plano ainda. Convide pesquisadores pela página do laboratório."
          />
        ) : null}
        {temPesquisa ? <MeusPlanos grupo={grupo} /> : null}
        {grupo.projetosColaborador.length > 0 ? <Colaboracao grupo={grupo} /> : null}
        <p className="text-texto-pequeno">
          <Link
            to={`/lab/${grupo.labId}/atividades`}
            className="font-medium text-petroleo-link underline-offset-2 hover:underline"
          >
            Atividades do laboratório
          </Link>{' '}
          <span className="text-tinta-suave">
            · tarefas de organização e apoio, fora dos planos
          </span>
        </p>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- página

export function HomePage() {
  const { user } = useAuth();
  const labs = useMyLabs();
  const memberships = useMyMemberships();
  const planos = useVisiblePlans();
  const supervisionados = useSupervisedPlanIds();
  const orientandos = useMyMentees();
  const escopo = useEscopoDeLab(
    laboratoriosDaPessoa(user?.id ?? '', labs.data ?? [], memberships.data ?? []),
  );

  const carregando =
    labs.isLoading ||
    memberships.isLoading ||
    planos.isLoading ||
    supervisionados.isLoading ||
    orientandos.isLoading;
  const erro =
    labs.error ?? memberships.error ?? planos.error ?? supervisionados.error ?? orientandos.error;

  if (carregando) return <Carregando forma="pagina" rotulo="Carregando o início…" />;
  if (erro) {
    return (
      <Pagina titulo="Início">
        <ErrorState
          titulo="Não foi possível carregar o início."
          erro={erro}
          onRetry={() => {
            void labs.refetch();
            void memberships.refetch();
            void planos.refetch();
            void supervisionados.refetch();
            void orientandos.refetch();
          }}
        />
      </Pagina>
    );
  }

  const meusLabs = labs.data ?? [];
  const vinculos = memberships.data ?? [];
  if (meusLabs.length === 0 && vinculos.length === 0) return <Navigate to="/comecar" replace />;

  const todosOsGrupos = agruparContextosPorLab({
    userId: user?.id ?? '',
    labs: meusLabs,
    memberships: vinculos,
    planos: planos.data ?? [],
    supervisedPlanIds: new Set(supervisionados.data ?? []),
    mentees: orientandos.data ?? [],
  });
  // Fase 2B (H2): "Todos os laboratórios" ou o escolhido no topo da navegação.
  const naEscolha = escopo === TODOS ? null : escopo;
  const grupos = naEscolha ? todosOsGrupos.filter((g) => g.labId === naEscolha) : todosOsGrupos;
  const variosLabs = todosOsGrupos.length > 1;
  const meus = (planos.data ?? []).filter(
    (p) =>
      ehEncarregadoDoPlano(p.meta, user?.id) &&
      (!naEscolha || p.meta.project?.lab_id === naEscolha),
  );
  const homologados = meus.filter((p) => p.meta.status === 'APPROVED');
  const emEdicao = meus.filter(
    (p) => p.meta.status === 'DRAFT' || p.meta.status === 'NEEDS_REVISION',
  );
  const supervisiona = (supervisionados.data ?? []).length > 0;

  return (
    <Pagina
      titulo="Início"
      aoLado={<Ajuda chave="inicio" nome="Início" sobreFaixa />}
      contexto={
        <>
          <Data valor={hojeNoFuso()} className="text-sobre-petroleo" /> ·{' '}
          {grupos.map((g) => g.labName).join(' · ')}
        </>
      }
    >
      <div className="flex flex-col gap-10">
        {homologados.map((p) => (
          <PainelDaVez key={p.meta.id} plano={p} comLab={variosLabs} />
        ))}
        {emEdicao.map((p) => (
          <PlanoEmEdicao key={p.meta.id} plano={p} comLab={variosLabs} />
        ))}
        {supervisiona ? <ResumoDaFila /> : null}
      </div>
      {grupos.map((g) => (
        <GrupoDoLaboratorio key={g.labId} grupo={g} />
      ))}
    </Pagina>
  );
}
