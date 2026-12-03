import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Alert, Button, Card, Loading, PageHeader } from '../../components/ui';
import {
  useIsPlatformAdmin,
  usePlatformErrors,
  usePlatformFeedback,
  usePlatformOverview,
} from './adminApi';

const PAGE_SIZE = 20;

const KIND_LABEL: Record<string, string> = {
  OPINIAO: 'Opinião',
  PROBLEMA: 'Problema',
  EXCLUSAO: 'Pedido de exclusão',
};

function UsageStatus({ pct }: { pct: number }) {
  if (pct > 90) {
    return (
      <span className="inline-flex items-center rounded-full bg-late-soft px-2.5 py-0.5 text-xs font-semibold text-late-ink">
        ■ Crítico
      </span>
    );
  }
  if (pct >= 70) {
    return (
      <span className="inline-flex items-center rounded-full bg-warn px-2.5 py-0.5 text-xs font-semibold text-warn-ink">
        ▲ Atenção
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-ok-soft px-2.5 py-0.5 text-xs font-semibold text-ok-ink">
      ● Normal
    </span>
  );
}

function formatDateTimeBr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(dt);
}

export function AdminPage() {
  const isAdmin = useIsPlatformAdmin();
  const [feedbackOffset, setFeedbackOffset] = useState(0);
  const [errorsOffset, setErrorsOffset] = useState(0);

  const habilitado = isAdmin.data === true;
  const overview = usePlatformOverview(habilitado);
  const feedback = usePlatformFeedback(PAGE_SIZE, feedbackOffset, habilitado);
  const errors = usePlatformErrors(PAGE_SIZE, errorsOffset, habilitado);

  if (isAdmin.isLoading) return <Loading label="Verificando acesso administrativo…" />;
  if (isAdmin.data !== true) {
    return <Navigate to="/" replace />;
  }

  if (overview.isLoading) return <Loading label="Carregando painel da plataforma…" />;
  if (overview.error || !overview.data) {
    return (
      <main className="mx-auto max-w-4xl p-6">
        <Alert tone="error">
          {overview.error?.message ?? 'Não foi possível carregar os dados da plataforma.'}
        </Alert>
      </main>
    );
  }

  const dados = overview.data;
  const dbLimitMb = Math.round(dados.limites.banco_bytes / (1024 * 1024));
  const bucketLimitMb = Math.round(dados.limites.bucket_bytes / (1024 * 1024));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Painel da plataforma"
        subtitle="Visão agregada do piloto, limites do plano gratuito, opiniões e registros técnicos de erro."
      />

      <section
        aria-label="Uso de recursos e totais"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Card>
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-sm font-semibold text-muted">Banco de dados</h2>
            <UsageStatus pct={dados.totais.banco_pct} />
          </div>
          <p className="mt-3 text-2xl font-bold text-ink">
            {dados.totais.banco_mb} MB / {dbLimitMb} MB
          </p>
          <p className="mt-1 text-xs text-muted">{dados.totais.banco_pct}% do limite gratuito</p>
        </Card>

        <Card>
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-sm font-semibold text-muted">Bucket de imagens</h2>
            <UsageStatus pct={dados.totais.bucket_pct} />
          </div>
          <p className="mt-3 text-2xl font-bold text-ink">
            {dados.totais.bucket_mb} MB / {bucketLimitMb} MB
          </p>
          <p className="mt-1 text-xs text-muted">{dados.totais.bucket_pct}% do limite gratuito</p>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold text-muted">Usuários e laboratórios</h2>
          <p className="mt-3 text-2xl font-bold text-ink">{dados.totais.usuarios} usuário(s)</p>
          <p className="mt-1 text-xs text-muted">{dados.totais.laboratorios} laboratório(s)</p>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold text-muted">Último batimento do robô</h2>
          <p className="mt-3 text-lg font-bold text-ink">
            {dados.ultimo_heartbeat
              ? formatDateTimeBr(dados.ultimo_heartbeat.criado_em)
              : 'Sem registro'}
          </p>
          <p className="mt-1 text-xs text-muted">
            {dados.ultimo_heartbeat
              ? `Origem: ${dados.ultimo_heartbeat.origem}`
              : 'Aguardando execução'}
          </p>
        </Card>
      </section>

      <section className="mt-6">
        <Card>
          <h2 className="text-lg font-bold">Laboratórios ({dados.laboratorios.length})</h2>
          {dados.laboratorios.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Nenhum laboratório cadastrado ainda.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-muted">
                    <th className="py-2 pr-3">Laboratório</th>
                    <th className="py-2 pr-3">Fuso</th>
                    <th className="py-2 pr-3">Membros (nível)</th>
                    <th className="py-2 pr-3">Planos aprovados</th>
                    <th className="py-2 pr-3">Prazos 4s (no prazo)</th>
                    <th className="py-2 pr-3">Pend. &gt; 72h</th>
                    <th className="py-2">Bucket (MB)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {dados.laboratorios.map((lab) => {
                    const n = lab.membros_por_nivel;
                    const resumoNiveis = [
                      n.IC ? `IC:${n.IC}` : null,
                      n.MESTRADO ? `M:${n.MESTRADO}` : null,
                      n.DOUTORADO ? `D:${n.DOUTORADO}` : null,
                      n.POSDOC ? `PD:${n.POSDOC}` : null,
                      n.OUTRO ? `O:${n.OUTRO}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <tr key={lab.id}>
                        <td className="py-2.5 pr-3 font-semibold">{lab.nome}</td>
                        <td className="py-2.5 pr-3 text-xs text-muted">{lab.fuso}</td>
                        <td className="py-2.5 pr-3 text-xs">{resumoNiveis || '0'}</td>
                        <td className="py-2.5 pr-3">{lab.planos_por_status.APPROVED ?? 0}</td>
                        <td className="py-2.5 pr-3">
                          {lab.prazos_4s_no_prazo} / {lab.prazos_4s_vencidos}
                        </td>
                        <td className="py-2.5 pr-3">{lab.pendentes_revisao_72h}</td>
                        <td className="py-2.5">{lab.bucket_mb}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Opiniões e pedidos ({feedback.data?.total ?? 0})</h2>
          </div>
          {feedback.isLoading ? (
            <p className="mt-3 text-sm text-muted">Carregando mensagens…</p>
          ) : (feedback.data?.items ?? []).length === 0 ? (
            <p className="mt-3 text-sm text-muted">Nenhuma mensagem registrada.</p>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-line">
                {(feedback.data?.items ?? []).map((item) => (
                  <li key={item.id} className="py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink">
                        {KIND_LABEL[item.kind] ?? item.kind} · {item.user_name ?? 'Usuário'}
                      </span>
                      <span className="text-xs text-muted">
                        {formatDateTimeBr(item.created_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {item.lab_name ? `${item.lab_name} · ` : ''}Rota: {item.page}
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap text-ink">{item.message}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-center justify-between gap-2">
                <Button
                  variant="secondary"
                  disabled={feedbackOffset === 0}
                  onClick={() => setFeedbackOffset((o) => Math.max(0, o - PAGE_SIZE))}
                >
                  Anterior
                </Button>
                <span className="text-xs text-muted">
                  Mostrando {feedbackOffset + 1}–
                  {Math.min(feedbackOffset + PAGE_SIZE, feedback.data?.total ?? 0)} de{' '}
                  {feedback.data?.total ?? 0}
                </span>
                <Button
                  variant="secondary"
                  disabled={feedbackOffset + PAGE_SIZE >= (feedback.data?.total ?? 0)}
                  onClick={() => setFeedbackOffset((o) => o + PAGE_SIZE)}
                >
                  Próxima
                </Button>
              </div>
            </>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Erros de cliente ({errors.data?.total ?? 0})</h2>
          </div>
          {errors.isLoading ? (
            <p className="mt-3 text-sm text-muted">Carregando registros…</p>
          ) : (errors.data?.items ?? []).length === 0 ? (
            <p className="mt-3 text-sm text-muted">Nenhum erro registrado.</p>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-line">
                {(errors.data?.items ?? []).map((item) => (
                  <li key={item.id} className="py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{item.page}</span>
                      <span className="text-xs text-muted">
                        {formatDateTimeBr(item.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 break-words text-ink">{item.message}</p>
                    <p className="mt-1 text-xs text-muted">
                      Versão: {item.app_version || '—'} · {item.user_agent.slice(0, 80)}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-center justify-between gap-2">
                <Button
                  variant="secondary"
                  disabled={errorsOffset === 0}
                  onClick={() => setErrorsOffset((o) => Math.max(0, o - PAGE_SIZE))}
                >
                  Anterior
                </Button>
                <span className="text-xs text-muted">
                  Mostrando {errorsOffset + 1}–
                  {Math.min(errorsOffset + PAGE_SIZE, errors.data?.total ?? 0)} de{' '}
                  {errors.data?.total ?? 0}
                </span>
                <Button
                  variant="secondary"
                  disabled={errorsOffset + PAGE_SIZE >= (errors.data?.total ?? 0)}
                  onClick={() => setErrorsOffset((o) => o + PAGE_SIZE)}
                >
                  Próxima
                </Button>
              </div>
            </>
          )}
        </Card>
      </section>
    </main>
  );
}
