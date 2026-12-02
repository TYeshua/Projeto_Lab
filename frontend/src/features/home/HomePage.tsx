import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  LinkButton,
  Loading,
  PageHeader,
  PlanStatusBadge,
  ProgressBar,
} from '../../components/ui';
import { engineClient } from '../../lib/engineClient';
import { isEngineError } from '../../types/engine';
import { displayName, useAuth } from '../auth/AuthContext';
import { useMyLabs, useMyMemberships } from '../lab/labApi';
import { useSupervisedPlanIds, useVisiblePlans, type LoadedPlan } from '../plans/planApi';
import { useReportSlots } from '../reports/reportApi';
import {
  escolherPrazoDaVez,
  formatarDataBr,
  hojeIsoLocal,
  situacaoDoPrazo,
} from '../reports/reportUtils';
import { SlotStatusBadge } from '../reports/SlotStatusBadge';
import { NewPlanForm } from './NewPlanForm';

export function HomePage() {
  const { user } = useAuth();
  const labs = useMyLabs();
  const memberships = useMyMemberships();
  const planos = useVisiblePlans();
  const supervisionados = useSupervisedPlanIds();

  if (labs.isLoading || memberships.isLoading || planos.isLoading || supervisionados.isLoading)
    return <Loading />;
  const erro = labs.error ?? memberships.error ?? planos.error ?? supervisionados.error;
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

  const todos = planos.data ?? [];
  const labIds = new Set(meusLabs.map((l) => l.id));
  const idsSupervisionados = new Set(supervisionados.data ?? []);
  const meus = todos.filter((p) => p.meta.researcher_id === user?.id);
  const doCoordenador = todos.filter(
    (p) => p.meta.project && labIds.has(p.meta.project.lab_id) && p.meta.researcher_id !== user?.id,
  );
  const emRevisao = (p: LoadedPlan) =>
    p.meta.status === 'SUBMITTED' || p.meta.status === 'NEEDS_REVISION';
  // Planos acompanhados como revisor(a) do projeto ou orientador(a) designado(a), fora dos laboratórios que coordeno.
  const acompanhados = todos
    .filter((p) => idsSupervisionados.has(p.meta.id) && !labIds.has(p.meta.project?.lab_id ?? ''))
    .sort((a, b) => Number(emRevisao(b)) - Number(emRevisao(a)));
  const pesquisadorAtivo = vinculos.filter((v) => v.role === 'RESEARCHER' && v.status === 'ACTIVE');
  const pendentes = vinculos.filter((v) => v.status === 'PENDING');

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <PageHeader
        title={`Olá, ${displayName(user).split(' ')[0] ?? ''}`}
        subtitle="Seus planos de trabalho e o que precisa da sua atenção."
      />

      {pendentes.length > 0 ? (
        <div className="mb-6 flex flex-col gap-2">
          {pendentes.map((p) => (
            <Alert key={p.membership_id} tone="info">
              Pedido de entrada em <strong>{p.project_title}</strong> ({p.lab_name}) aguardando
              aprovação do coordenador.
            </Alert>
          ))}
        </div>
      ) : null}

      {meusLabs.length > 0 ? <CoordinatorSection planos={doCoordenador} /> : null}

      {acompanhados.length > 0 ? (
        <Card className="mb-6">
          <h2 className="text-lg font-bold">Planos que você acompanha</h2>
          <p className="mt-1 text-sm text-muted">
            Como revisor(a) do projeto ou orientador(a) designado(a). Os que pedem sua revisão
            aparecem primeiro.
          </p>
          <PlanTable
            planos={acompanhados}
            link={(p) => (emRevisao(p) ? `/planos/${p.meta.id}/revisar` : `/planos/${p.meta.id}`)}
          />
        </Card>
      ) : null}

      {pesquisadorAtivo.length > 0 || meus.length > 0 ? (
        <ResearcherSection
          planos={meus}
          projetos={pesquisadorAtivo.map((v) => ({
            id: v.project_id,
            label: `${v.project_code} · ${v.project_title}`,
          }))}
        />
      ) : null}
    </main>
  );
}

function CoordinatorSection({ planos }: { planos: LoadedPlan[] }) {
  const aguardando = planos.filter((p) => p.meta.status === 'SUBMITTED');
  const porProjeto = useMemo(() => {
    const mapa = new Map<string, { label: string; planos: LoadedPlan[] }>();
    for (const p of planos) {
      const chave = p.meta.project_id;
      const label = p.meta.project ? `${p.meta.project.code} · ${p.meta.project.title}` : chave;
      const grupo = mapa.get(chave) ?? { label, planos: [] };
      grupo.planos.push(p);
      mapa.set(chave, grupo);
    }
    return [...mapa.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [planos]);

  return (
    <section aria-labelledby="titulo-coordenacao" className="mb-8 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-coordenacao" className="text-xl font-bold">
          Coordenação
        </h2>
        <LinkButton variant="secondary" to="/lab">
          Laboratório, projetos e convites
        </LinkButton>
      </div>
      <Card>
        <h3 className="text-lg font-bold">Aguardando homologação ({aguardando.length})</h3>
        {aguardando.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nenhum plano esperando sua decisão.</p>
        ) : null}
        {aguardando.length > 0 ? (
          <PlanTable planos={aguardando} link={(p) => `/planos/${p.meta.id}/revisar`} />
        ) : null}
      </Card>
      <Card>
        <h3 className="text-lg font-bold">Todos os planos</h3>
        {porProjeto.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            Nenhum plano ainda. Convide pesquisadores pela página do laboratório.
          </p>
        ) : null}
        {porProjeto.map((g) => (
          <div key={g.label} className="mt-4">
            <p className="text-sm font-semibold text-muted">{g.label}</p>
            <PlanTable planos={g.planos} link={(p) => `/planos/${p.meta.id}`} />
          </div>
        ))}
      </Card>
    </section>
  );
}

function PlanTable({ planos, link }: { planos: LoadedPlan[]; link: (p: LoadedPlan) => string }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {planos.map((p) => (
        <li key={p.meta.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0">
            <Link to={link(p)} className="font-semibold text-accent">
              {p.draft.title.trim() || 'Plano sem título'}
            </Link>
            <p className="text-sm text-muted">{p.meta.researcher?.full_name ?? ''}</p>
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
    <section aria-labelledby="titulo-meus-planos" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-meus-planos" className="text-xl font-bold">
          Meus planos
        </h2>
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
        <p className="text-sm text-muted">Você ainda não tem planos. Clique em "Novo plano".</p>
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

  const hoje = hojeIsoLocal();
  const prazoDaVez = aprovado && slots.data ? escolherPrazoDaVez(slots.data, hoje) : null;
  const situacaoDaVez = prazoDaVez ? situacaoDoPrazo(prazoDaVez, hoje) : null;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-muted">{meta.project?.code}</p>
          <h3 className="text-base font-bold break-words">
            {draft.title.trim() || 'Plano sem título'}
          </h3>
        </div>
        <PlanStatusBadge status={meta.status} />
      </div>
      {editavel ? (
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>Completude</span>
            <span>
              {completude === null
                ? engineStatus === 'error'
                  ? '—'
                  : 'calculando…'
                : `${completude.toLocaleString('pt-BR')}%`}
            </span>
          </div>
          <ProgressBar value={completude ?? 0} label={`Completude do plano ${draft.title}`} />
        </div>
      ) : null}
      {aprovado && prazoDaVez && situacaoDaVez ? (
        <div className="mt-4 rounded-xl border border-line bg-paper p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold tracking-wide text-muted uppercase">Relatório da vez</p>
            <SlotStatusBadge situacao={situacaoDaVez} />
          </div>
          <p className="mt-1.5 text-sm font-semibold text-ink">
            Período {formatarDataBr(prazoDaVez.period_start)} a{' '}
            {formatarDataBr(prazoDaVez.period_end)}
          </p>
          <p className="text-xs text-muted">Prazo: {formatarDataBr(prazoDaVez.due_date)}</p>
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
