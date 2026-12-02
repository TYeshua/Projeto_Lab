import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Loading,
  PageHeader,
  PlanStatusBadge,
  SelectField,
  TextAreaField,
} from '../../components/ui';
import { ApprovePanel } from './ApprovePanel';
import { CommentsList } from './CommentsList';
import { useAddComment, useComments, usePlan, useRequestRevision } from './planApi';
import { CAMPOS_POR_ABA, TABS } from './planTypes';
import { PlanView } from './PlanView';
import { usePlanRole } from './usePlanRole';

export function PlanReviewPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const plano = usePlan(id);
  const papel = usePlanRole(plano.data?.meta);
  const comentarios = useComments(id);
  const adicionar = useAddComment(id);
  const pedirAjustes = useRequestRevision(id);
  const [aba, setAba] = useState(1);
  const [campo, setCampo] = useState('');
  const [texto, setTexto] = useState('');
  const [acao, setAcao] = useState<'nenhuma' | 'ajustes' | 'aprovar'>('nenhuma');
  const [motivo, setMotivo] = useState('');

  if (plano.isLoading || papel.carregando) return <Loading />;
  if (plano.error || !plano.data) {
    return (
      <main className="p-6">
        <Alert tone="error">{plano.error?.message ?? 'Plano não encontrado.'}</Alert>
      </main>
    );
  }
  const { meta, draft } = plano.data;
  if (!(papel.coordenador || papel.revisor) || papel.dono)
    return <Navigate to={`/planos/${id}`} replace />;

  const projectLabel = meta.project ? `${meta.project.code} · ${meta.project.title}` : '';
  const podeComentar = meta.status === 'SUBMITTED' || meta.status === 'NEEDS_REVISION';
  const podeDecidir = papel.coordenador && meta.status === 'SUBMITTED';
  const lista = comentarios.data ?? [];

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <PageHeader
        title={draft.title.trim() || 'Plano sem título'}
        subtitle={`${meta.researcher?.full_name ?? ''} · ${projectLabel}`}
      />
      <div className="mb-6">
        <PlanStatusBadge status={meta.status} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="min-w-0">
          <PlanView
            draft={draft}
            projectLabel={projectLabel}
            extraPorAba={(n) => {
              const daAba = lista.filter((c) => c.tab === n);
              return daAba.length > 0 ? (
                <div className="mt-2">
                  <CommentsList comentarios={daAba} podeResolver={false} />
                </div>
              ) : null;
            }}
          />
        </Card>

        <div className="flex flex-col gap-6 lg:sticky lg:top-4 lg:self-start">
          {podeDecidir ? (
            <Card>
              <h2 className="text-base font-bold">Decisão do coordenador</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant={acao === 'ajustes' ? 'primary' : 'secondary'}
                  onClick={() => setAcao('ajustes')}
                  aria-expanded={acao === 'ajustes'}
                >
                  Pedir ajustes
                </Button>
                <Button
                  variant={acao === 'aprovar' ? 'primary' : 'secondary'}
                  onClick={() => setAcao('aprovar')}
                  aria-expanded={acao === 'aprovar'}
                >
                  Aprovar
                </Button>
              </div>
              {acao === 'ajustes' ? (
                <form
                  className="mt-4 flex flex-col gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    pedirAjustes.mutate(motivo, {
                      onSuccess: () =>
                        navigate(`/planos/${id}`, {
                          state: { aviso: 'Ajustes pedidos ao pesquisador.' },
                        }),
                    });
                  }}
                >
                  <TextAreaField
                    id="motivo-ajustes"
                    label="O que precisa ser ajustado"
                    hint="Esse comentário geral aparece para o pesquisador, junto com os comentários por campo."
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    maxLength={2000}
                  />
                  {pedirAjustes.error ? (
                    <Alert tone="error">{pedirAjustes.error.message}</Alert>
                  ) : null}
                  <Button type="submit" disabled={!motivo.trim() || pedirAjustes.isPending}>
                    Enviar pedido de ajustes
                  </Button>
                </form>
              ) : null}
              {acao === 'aprovar' ? (
                <div className="mt-4">
                  <ApprovePanel
                    planId={id}
                    startDate={draft.start_date}
                    endDate={draft.end_date}
                    onAprovado={(v) =>
                      navigate(`/planos/${id}`, {
                        state: { aviso: `Plano homologado (versão ${v}).` },
                      })
                    }
                  />
                </div>
              ) : null}
            </Card>
          ) : null}

          {podeComentar ? (
            <Card>
              <h2 className="text-base font-bold">Comentar um campo</h2>
              <form
                className="mt-3 flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  adicionar.mutate(
                    { tab: aba, field: campo || null, body: texto },
                    {
                      onSuccess: () => {
                        setTexto('');
                      },
                    },
                  );
                }}
              >
                <SelectField
                  id="comentario-aba"
                  label="Aba"
                  value={aba}
                  onChange={(e) => {
                    setAba(Number(e.target.value));
                    setCampo('');
                  }}
                >
                  {TABS.map((t) => (
                    <option key={t.n} value={t.n}>
                      {t.n}. {t.titulo}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  id="comentario-campo"
                  label="Campo"
                  value={campo}
                  onChange={(e) => setCampo(e.target.value)}
                >
                  <option value="">A aba inteira</option>
                  {(CAMPOS_POR_ABA[aba] ?? []).map((c) => (
                    <option key={c.campo} value={c.campo}>
                      {c.rotulo}
                    </option>
                  ))}
                </SelectField>
                <TextAreaField
                  id="comentario-texto"
                  label="Comentário"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  maxLength={2000}
                />
                {adicionar.error ? <Alert tone="error">{adicionar.error.message}</Alert> : null}
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={!texto.trim() || adicionar.isPending}
                >
                  Adicionar comentário
                </Button>
              </form>
            </Card>
          ) : (
            <Alert tone="info">
              Este plano não está em revisão no momento; não é possível comentar.
            </Alert>
          )}
        </div>
      </div>
    </main>
  );
}
