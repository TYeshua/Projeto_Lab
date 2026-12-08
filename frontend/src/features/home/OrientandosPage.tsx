import { Link } from 'react-router-dom';
import {
  Carregando,
  EmptyState,
  ErrorState,
  GradeDePrazos,
  LevelTag,
  Pagina,
  StatusTag,
} from '../../components';
import type { MenteeSummary } from '../../types/domain';
import { useMyMentees } from '../lab/labApi';
import { useReportSlots } from '../reports/reportApi';
import { hojeIsoLocal } from '../reports/reportUtils';

/** Uma linha por orientando: nome, nível, plano e a grade compacta com o resumo em texto. */
export function LinhaDeOrientando({ m }: { m: MenteeSummary }) {
  const aprovado = m.plan?.status === 'APPROVED' || m.plan?.status === 'COMPLETED';
  const prazos = useReportSlots(m.plan?.id, aprovado);
  const hoje = hojeIsoLocal(new Date(), m.lab_timezone);
  const emRevisao = m.plan?.status === 'SUBMITTED' || m.plan?.status === 'NEEDS_REVISION';
  return (
    <li className="grid gap-3 border-b border-linha py-4 last:border-b-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/pessoas/${m.mentee_id}`}
            className="font-medium text-tinta underline-offset-2 hover:text-petroleo-link hover:underline"
          >
            {m.mentee_name}
          </Link>
          <LevelTag level={m.mentee_level} />
        </div>
        <p className="mt-0.5 truncate text-texto-pequeno text-tinta-suave">
          <span className="dado" translate="no">
            {m.project_code}
          </span>
          {' · '}
          {m.plan ? (
            <Link
              to={emRevisao ? `/planos/${m.plan.id}/revisar` : `/planos/${m.plan.id}`}
              className="text-petroleo-link underline-offset-2 hover:underline"
            >
              {m.plan.title.trim() || 'Plano sem título'}
            </Link>
          ) : (
            'Sem plano criado ainda'
          )}
        </p>
      </div>
      <div className="flex flex-col items-start gap-2 md:items-end">
        {m.plan ? <StatusTag plano={m.plan.status} /> : null}
        {aprovado && prazos.data && prazos.data.length > 0 ? (
          <GradeDePrazos prazos={prazos.data} hoje={hoje} variante="compacta" />
        ) : null}
      </div>
    </li>
  );
}

export function OrientandosPage() {
  const orientandos = useMyMentees();
  const lista = orientandos.data ?? [];
  return (
    <Pagina
      titulo="Meus orientandos"
      contexto={
        orientandos.data
          ? `${lista.length} ${lista.length === 1 ? 'pessoa' : 'pessoas'}`
          : undefined
      }
    >
      {orientandos.isLoading ? (
        <Carregando rotulo="Carregando seus orientandos…" />
      ) : orientandos.error ? (
        <ErrorState
          titulo="Não foi possível carregar seus orientandos."
          erro={orientandos.error}
          onRetry={() => void orientandos.refetch()}
        />
      ) : lista.length === 0 ? (
        <EmptyState
          titulo="Você não orienta ninguém ainda."
          descricao="A coordenação do laboratório designa as orientações na página do projeto."
        />
      ) : (
        <ul aria-label="Orientandos" className="border-y border-linha">
          {lista.map((m) => (
            <LinhaDeOrientando key={m.mentorship_id} m={m} />
          ))}
        </ul>
      )}
    </Pagina>
  );
}
