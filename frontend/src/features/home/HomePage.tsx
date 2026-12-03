import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  AcademicLevelBadge,
  Alert,
  Button,
  Card,
  LinkButton,
  Loading,
  PageHeader,
  PlanStatusBadge,
  ProgressBar,
  SelectField,
  TextField,
} from '../../components/ui';
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL } from '../../lib/academicLevel';
import { engineClient } from '../../lib/engineClient';
import type { AcademicLevel, MenteeSummary } from '../../types/domain';
import { isEngineError } from '../../types/engine';
import { displayName, useAuth } from '../auth/AuthContext';
import { useMyLabs, useMyMemberships, useMyMentees } from '../lab/labApi';
import { useSupervisedPlanIds, useVisiblePlans, type LoadedPlan } from '../plans/planApi';
import { useReportSlots } from '../reports/reportApi';
import { escolherPrazoDaVez, hojeIsoLocal, situacaoDoPrazo } from '../reports/reportUtils';
import { SlotStatusBadge } from '../reports/SlotStatusBadge';
import { agruparContextosPorLab, type LabHomeContext } from './homeGrouping';
import { NewPlanForm } from './NewPlanForm';
import { formatarData, formatarPercentual } from '../../lib/formatos';

export function HomePage() {
  const { user } = useAuth();
  const labs = useMyLabs();
  const memberships = useMyMemberships();
  const planos = useVisiblePlans();
  const supervisionados = useSupervisedPlanIds();
  const orientandos = useMyMentees();

  if (
    labs.isLoading ||
    memberships.isLoading ||
    planos.isLoading ||
    supervisionados.isLoading ||
    orientandos.isLoading
  ) {
    return <Loading />;
  }
  const erro =
    labs.error ?? memberships.error ?? planos.error ?? supervisionados.error ?? orientandos.error;
  if (erro) {
    return (
      <main className="p-6">
        <Alert tone="error">{erro.message}</Alert>
      </main>
    );
  }

  const meusLabs = labs.data ?? [];
  const vinculos = memberships.data ?? [];
  if (meusLabs.length === 0 && vinculos.length === 0) return <Navigate to="/comecar" replace />;

  const grupos = agruparContextosPorLab({
    userId: user?.id ?? '',
    labs: meusLabs,
    memberships: vinculos,
    planos: planos.data ?? [],
    supervisedPlanIds: new Set(supervisionados.data ?? []),
    mentees: orientandos.data ?? [],
  });

  const multiplosLabs = grupos.length > 1;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <PageHeader
        title={`Olá, ${displayName(user).split(' ')[0] ?? ''}`}
        subtitle="Seus planos de trabalho e o que precisa da sua atenção."
      />

      {multiplosLabs ? (
        <div className="flex flex-col gap-8">
          {grupos.map((grupo) => (
            <section
              key={grupo.labId}
              aria-labelledby={`lab-titulo-${grupo.labId}`}
              className="rounded-painel border border-linha bg-gelo-superficie p-4 sm:p-6"
            >
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-linha pb-3">
                <div>
                  <h2
                    id={`lab-titulo-${grupo.labId}`}
                    className="text-titulo-secao font-bold text-tinta"
                  >
                    {grupo.labName}
                  </h2>
                  <p className="text-texto-meta text-tinta-suave">
                    {descreverPapeisNoLab(grupo)} · Fuso: {grupo.labTimezone}
                  </p>
                </div>
                {grupo.isLabAdmin ? (
                  <LinkButton variant="secondary" to={`/lab/${grupo.labId}`}>
                    Gerenciar laboratório
                  </LinkButton>
                ) : null}
              </div>
              <LabHomeBlocks grupo={grupo} ocultarBotaoGerenciar />
            </section>
          ))}
        </div>
      ) : grupos[0] ? (
        <LabHomeBlocks grupo={grupos[0]} />
      ) : null}
    </main>
  );
}

function descreverPapeisNoLab(grupo: LabHomeContext): string {
  const papeis: string[] = [];
  if (grupo.isLabAdmin) papeis.push(grupo.isTitular ? 'Coordenação' : 'Vice-coordenação');
  if (grupo.orientandos.length > 0) papeis.push('Orientação');
  if (grupo.planosAcompanhados.length > 0 && grupo.orientandos.length === 0) papeis.push('Revisão');
  if (grupo.projetosPesquisador.length > 0 || grupo.meusPlanos.length > 0) {
    papeis.push('Pesquisador(a)');
  }
  if (grupo.pendentes.length > 0) papeis.push('Pedido pendente');
  return papeis.join(' · ') || 'Membro';
}

function LabHomeBlocks({
  grupo,
  ocultarBotaoGerenciar = false,
}: {
  grupo: LabHomeContext;
  ocultarBotaoGerenciar?: boolean;
}) {
  const emRevisao = (p: LoadedPlan) =>
    p.meta.status === 'SUBMITTED' || p.meta.status === 'NEEDS_REVISION';

  return (
    <div className="flex flex-col gap-6">
      {grupo.pendentes.length > 0 ? (
        <div className="flex flex-col gap-2">
          {grupo.pendentes.map((p) => (
            <Alert key={p.membership_id} tone="info">
              Pedido de entrada em <strong>{p.project_title}</strong> ({p.lab_name}) aguardando
              aprovação do coordenador.
            </Alert>
          ))}
        </div>
      ) : null}

      {grupo.isLabAdmin ? (
        <CoordinatorSection
          labId={grupo.labId}
          planos={grupo.planosCoordenacao}
          ocultarBotaoGerenciar={ocultarBotaoGerenciar}
        />
      ) : null}

      {grupo.orientandos.length > 0 ? <MenteesSection orientandos={grupo.orientandos} /> : null}

      {grupo.planosAcompanhados.length > 0 ? (
        <SupervisedPlansSection
          title="Planos que você acompanha"
          subtitle="Como revisor(a) do projeto ou orientador(a) designado(a). Os que pedem sua revisão aparecem primeiro."
          planos={grupo.planosAcompanhados}
          link={(p) => (emRevisao(p) ? `/planos/${p.meta.id}/revisar` : `/planos/${p.meta.id}`)}
        />
      ) : null}

      {grupo.projetosPesquisador.length > 0 || grupo.meusPlanos.length > 0 ? (
        <ResearcherSection planos={grupo.meusPlanos} projetos={grupo.projetosPesquisador} />
      ) : null}
    </div>
  );
}

function CoordinatorSection({
  labId,
  planos,
  ocultarBotaoGerenciar,
}: {
  labId: string;
  planos: LoadedPlan[];
  ocultarBotaoGerenciar: boolean;
}) {
  const aguardando = planos.filter((p) => p.meta.status === 'SUBMITTED');

  return (
    <section aria-label="Coordenação" className="flex flex-col gap-6">
      {!ocultarBotaoGerenciar ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-titulo-secao font-bold">Coordenação</h2>
          <LinkButton variant="secondary" to={`/lab/${labId}`}>
            Gerenciar laboratório
          </LinkButton>
        </div>
      ) : null}
      <Card>
        <h3 className="text-texto-destaque font-bold">
          Aguardando homologação ({aguardando.length})
        </h3>
        {aguardando.length === 0 ? (
          <p className="mt-2 text-texto-pequeno text-tinta-suave">
            Nenhum plano esperando sua decisão.
          </p>
        ) : (
          <PlanTable planos={aguardando} link={(p) => `/planos/${p.meta.id}/revisar`} />
        )}
      </Card>
      <SupervisedPlansSection
        title={`Todos os planos (${planos.length})`}
        subtitle="Filtre por nome, projeto ou nível acadêmico."
        planos={planos}
        emptyText="Nenhum plano ainda. Convide pesquisadores pela página do laboratório."
        link={(p) => `/planos/${p.meta.id}`}
      />
    </section>
  );
}

function SupervisedPlansSection({
  title,
  subtitle,
  planos,
  emptyText = 'Nenhum plano encontrado.',
  link,
}: {
  title: string;
  subtitle: string;
  planos: LoadedPlan[];
  emptyText?: string;
  link: (p: LoadedPlan) => string;
}) {
  const [busca, setBusca] = useState('');
  const [projetoId, setProjetoId] = useState('');
  const [nivel, setNivel] = useState<AcademicLevel | ''>('');
  const [ordem, setOrdem] = useState<'recente' | 'atrasado'>('recente');

  const projetos = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const p of planos) {
      if (p.meta.project) {
        mapa.set(p.meta.project.id, `${p.meta.project.code} · ${p.meta.project.title}`);
      }
    }
    return [...mapa.entries()]
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [planos]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const list = planos.filter((p) => {
      if (projetoId && p.meta.project_id !== projetoId) return false;
      if (nivel && p.meta.researcher?.academic_level !== nivel) return false;
      if (q) {
        const nome = (p.meta.researcher?.full_name ?? '').toLowerCase();
        const titulo = (p.draft.title ?? '').toLowerCase();
        if (!nome.includes(q) && !titulo.includes(q)) return false;
      }
      return true;
    });
    if (ordem === 'atrasado') {
      return [...list].sort((a, b) => a.meta.updated_at.localeCompare(b.meta.updated_at));
    }
    return list;
  }, [planos, busca, projetoId, nivel, ordem]);

  return (
    <Card>
      <h3 className="text-texto-destaque font-bold">{title}</h3>
      <p className="mt-1 text-texto-pequeno text-tinta-suave">{subtitle}</p>

      {planos.length > 0 ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <TextField
            id={`filtro-busca-${title}`}
            label="Buscar por nome"
            placeholder="Pesquisador(a) ou título"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          <SelectField
            id={`filtro-proj-${title}`}
            label="Projeto"
            value={projetoId}
            onChange={(e) => setProjetoId(e.target.value)}
          >
            <option value="">Todos os projetos</option>
            {projetos.map((proj) => (
              <option key={proj.id} value={proj.id}>
                {proj.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            id={`filtro-nivel-${title}`}
            label="Nível"
            value={nivel}
            onChange={(e) => setNivel(e.target.value as AcademicLevel | '')}
          >
            <option value="">Todos os níveis</option>
            {ACADEMIC_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {ACADEMIC_LEVEL_LABEL[lvl]}
              </option>
            ))}
          </SelectField>
          <SelectField
            id={`filtro-ordem-${title}`}
            label="Ordenar por"
            value={ordem}
            onChange={(e) => setOrdem(e.target.value as 'recente' | 'atrasado')}
          >
            <option value="recente">Mais recente</option>
            <option value="atrasado">Mais atrasado primeiro</option>
          </SelectField>
        </div>
      ) : null}

      {planos.length === 0 ? (
        <p className="mt-3 text-texto-pequeno text-tinta-suave">{emptyText}</p>
      ) : filtrados.length === 0 ? (
        <p className="mt-3 text-texto-pequeno text-tinta-suave">
          Nenhum plano corresponde aos filtros.
        </p>
      ) : (
        <PlanTable planos={filtrados} link={link} />
      )}
    </Card>
  );
}

function MenteesSection({ orientandos }: { orientandos: MenteeSummary[] }) {
  return (
    <Card>
      <h3 className="text-texto-destaque font-bold">Meus orientandos ({orientandos.length})</h3>
      <p className="mt-1 text-texto-pequeno text-tinta-suave">
        Acompanhe o plano e a situação do relatório da vez de quem você orienta.
      </p>
      <ul className="mt-3 divide-y divide-linha">
        {orientandos.map((m) => (
          <MenteeRow key={m.mentorship_id} mentee={m} />
        ))}
      </ul>
    </Card>
  );
}

function MenteeRow({ mentee }: { mentee: MenteeSummary }) {
  const aprovado = mentee.plan?.status === 'APPROVED';
  const slots = useReportSlots(mentee.plan?.id, Boolean(aprovado));
  const hoje = hojeIsoLocal(new Date(), mentee.lab_timezone);
  const prazoDaVez = aprovado && slots.data ? escolherPrazoDaVez(slots.data, hoje) : null;
  const situacaoDaVez = prazoDaVez ? situacaoDoPrazo(prazoDaVez, hoje) : null;

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-tinta">{mentee.mentee_name}</span>
          <AcademicLevelBadge level={mentee.mentee_level} />
        </div>
        <p className="mt-0.5 text-texto-pequeno text-tinta-suave">
          {mentee.project_code} ·{' '}
          {mentee.plan ? (
            <Link
              to={
                mentee.plan.status === 'SUBMITTED' || mentee.plan.status === 'NEEDS_REVISION'
                  ? `/planos/${mentee.plan.id}/revisar`
                  : `/planos/${mentee.plan.id}`
              }
              className="font-semibold text-petroleo-link hover:underline"
            >
              {mentee.plan.title.trim() || 'Plano sem título'}
            </Link>
          ) : (
            'Sem plano criado ainda'
          )}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {mentee.plan ? <PlanStatusBadge status={mentee.plan.status} /> : null}
        {situacaoDaVez && prazoDaVez && mentee.plan ? (
          <Link to={`/planos/${mentee.plan.id}/relatorios/${prazoDaVez.slot_id}`}>
            <SlotStatusBadge situacao={situacaoDaVez} />
          </Link>
        ) : null}
      </div>
    </li>
  );
}

function PlanTable({ planos, link }: { planos: LoadedPlan[]; link: (p: LoadedPlan) => string }) {
  return (
    <ul className="mt-3 divide-y divide-linha">
      {planos.map((p) => (
        <li key={p.meta.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0">
            <Link to={link(p)} className="font-semibold text-petroleo-link hover:underline">
              {p.draft.title.trim() || 'Plano sem título'}
            </Link>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-texto-pequeno text-tinta-suave">
              <span>{p.meta.researcher?.full_name ?? ''}</span>
              <AcademicLevelBadge level={p.meta.researcher?.academic_level} />
              {p.meta.project ? <span>· {p.meta.project.code}</span> : null}
            </div>
          </div>
          <PlanStatusBadge status={p.meta.status} />
        </li>
      ))}
    </ul>
  );
}

function ResearcherSection({
  planos,
  projetos,
}: {
  planos: LoadedPlan[];
  projetos: { id: string; label: string }[];
}) {
  const [novo, setNovo] = useState(false);
  return (
    <section aria-label="Meus planos" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-titulo-secao font-bold">Meus planos</h3>
        {projetos.length > 0 ? (
          <Button onClick={() => setNovo((v) => !v)} aria-expanded={novo}>
            {novo ? 'Cancelar' : 'Novo plano'}
          </Button>
        ) : null}
      </div>
      {novo ? (
        <Card>
          <NewPlanForm projetos={projetos} planosAnteriores={planos} />
        </Card>
      ) : null}
      {planos.length === 0 && !novo ? (
        <p className="text-texto-pequeno text-tinta-suave">
          Você ainda não tem planos. Clique em &ldquo;Novo plano&rdquo;.
        </p>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2">
        {planos.map((p) => (
          <MyPlanCard key={p.meta.id} plano={p} />
        ))}
      </div>
    </section>
  );
}

function MyPlanCard({ plano }: { plano: LoadedPlan }) {
  const { meta, draft } = plano;
  const editavel = meta.status === 'DRAFT' || meta.status === 'NEEDS_REVISION';
  const aprovado = meta.status === 'APPROVED';
  const slots = useReportSlots(meta.id, aprovado);
  const engineStatus = useSyncExternalStore(
    (cb) => engineClient.subscribe(cb),
    () => engineClient.status,
  );
  const [completude, setCompletude] = useState<number | null>(null);

  useEffect(() => {
    if (!editavel) return;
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
  }, [draft, editavel]);

  const hoje = hojeIsoLocal(new Date(), meta.project?.lab?.timezone);
  const prazoDaVez = aprovado && slots.data ? escolherPrazoDaVez(slots.data, hoje) : null;
  const situacaoDaVez = prazoDaVez ? situacaoDoPrazo(prazoDaVez, hoje) : null;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-texto-meta text-tinta-suave">{meta.project?.code}</p>
          <h4 className="text-texto font-bold break-words">
            {draft.title.trim() || 'Plano sem título'}
          </h4>
        </div>
        <PlanStatusBadge status={meta.status} />
      </div>
      {editavel ? (
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-texto-meta text-tinta-suave">
            <span>Completude</span>
            <span>
              {completude === null
                ? engineStatus === 'error'
                  ? '—'
                  : 'calculando…'
                : formatarPercentual(completude)}
            </span>
          </div>
          <ProgressBar value={completude ?? 0} label={`Completude do plano ${draft.title}`} />
        </div>
      ) : null}
      {aprovado && prazoDaVez && situacaoDaVez ? (
        <div className="mt-4 rounded-painel border border-linha bg-gelo p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-texto-meta font-bold tracking-wide text-tinta-suave uppercase">
              Relatório da vez
            </p>
            <SlotStatusBadge situacao={situacaoDaVez} />
          </div>
          <p className="mt-1.5 text-texto-pequeno font-semibold text-tinta">
            Período {formatarData(prazoDaVez.period_start)} a {formatarData(prazoDaVez.period_end)}
          </p>
          <p className="text-texto-meta text-tinta-suave">
            Prazo: {formatarData(prazoDaVez.due_date)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {situacaoDaVez === 'aberto' ||
            situacaoDaVez === 'atrasado' ||
            situacaoDaVez === 'ajuste' ? (
              <LinkButton to={`/planos/${meta.id}/relatorios/${prazoDaVez.slot_id}`}>
                {situacaoDaVez === 'ajuste' ? 'Corrigir e reenviar' : 'Escrever relatório'}
              </LinkButton>
            ) : (
              <LinkButton
                variant="secondary"
                to={`/planos/${meta.id}/relatorios/${prazoDaVez.slot_id}`}
              >
                Ver prazo
              </LinkButton>
            )}
            <LinkButton variant="secondary" to={`/planos/${meta.id}/relatorios`}>
              Todos os prazos
            </LinkButton>
          </div>
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {editavel ? (
          <LinkButton to={`/planos/${meta.id}/editar`}>
            {meta.status === 'NEEDS_REVISION' ? 'Fazer ajustes' : 'Continuar'}
          </LinkButton>
        ) : null}
        <LinkButton variant="secondary" to={`/planos/${meta.id}`}>
          Ver plano
        </LinkButton>
      </div>
    </Card>
  );
}
