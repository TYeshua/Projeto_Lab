import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Alert, Button, Card, Loading, PageHeader } from '../../components/ui';
import {
  useIsPlatformAdmin,
  usePlatformErrors,
  usePlatformFeedback,
  usePlatformOverview,
} from './adminApi';
import { formatarDataHora } from '../../lib/formatos';

const PAGE_SIZE = 20;

const KIND_LABEL: Record<string, string> = {
  OPINIAO: 'Opinião',
  PROBLEMA: 'Problema',
  EXCLUSAO: 'Pedido de exclusão',
};

function UsageStatus({ pct }: { pct: number }) {
  if (pct > 90) {
    return (
      <span className="inline-flex items-center rounded-pilula bg-atrasado-tint px-2.5 py-0.5 text-texto-meta font-semibold text-atrasado-texto">
        ■ Crítico
      </span>
    );
  }
  if (pct >= 70) {
    return (
      <span className="inline-flex items-center rounded-pilula bg-ajuste-solido px-2.5 py-0.5 text-texto-meta font-semibold text-ajuste-texto">
        ▲ Atenção
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-pilula bg-petroleo-tint px-2.5 py-0.5 text-texto-meta font-semibold text-petroleo-link">
      ● Normal
    </span>
  );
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
            <h2 className="text-texto-pequeno font-semibold text-tinta-suave">Banco de dados</h2>
            <UsageStatus pct={dados.totais.banco_pct} />
          </div>
          <p className="mt-3 text-titulo-secao font-bold text-tinta">
            {dados.totais.banco_mb} MB / {dbLimitMb} MB
          </p>
          <p className="mt-1 text-texto-meta text-tinta-suave">
            {dados.totais.banco_pct}% do limite gratuito
          </p>
        </Card>

        <Card>
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-texto-pequeno font-semibold text-tinta-suave">Bucket de imagens</h2>
            <UsageStatus pct={dados.totais.bucket_pct} />
          </div>
          <p className="mt-3 text-titulo-secao font-bold text-tinta">
            {dados.totais.bucket_mb} MB / {bucketLimitMb} MB
          </p>
          <p className="mt-1 text-texto-meta text-tinta-suave">
            {dados.totais.bucket_pct}% do limite gratuito
          </p>
        </Card>

        <Card>
          <h2 className="text-texto-pequeno font-semibold text-tinta-suave">
            Usuários e laboratórios
          </h2>
          <p className="mt-3 text-titulo-secao font-bold text-tinta">
            {dados.totais.usuarios} usuário(s)
          </p>
          <p className="mt-1 text-texto-meta text-tinta-suave">
            {dados.totais.laboratorios} laboratório(s)
          </p>
        </Card>

        <Card>
          <h2 className="text-texto-pequeno font-semibold text-tinta-suave">
            Último batimento do robô
          </h2>
          <p className="mt-3 text-texto-destaque font-bold text-tinta">
            {dados.ultimo_heartbeat
              ? formatarDataHora(dados.ultimo_heartbeat.criado_em)
              : 'Sem registro'}
          </p>
          <p className="mt-1 text-texto-meta text-tinta-suave">
            {dados.ultimo_heartbeat
              ? `Origem: ${dados.ultimo_heartbeat.origem}`
              : 'Aguardando execução'}
          </p>
        </Card>
      </section>

      <section className="mt-6">
        <Card>
          <h2 className="text-texto-destaque font-bold">
            Laboratórios ({dados.laboratorios.length})
          </h2>
          {dados.laboratorios.length === 0 ? (
            <p className="mt-3 text-texto-pequeno text-tinta-suave">
              Nenhum laboratório cadastrado ainda.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-texto-pequeno">
                <thead>
                  <tr className="border-b border-linha text-tinta-suave">
                    <th className="py-2 pr-3">Laboratório</th>
                    <th className="py-2 pr-3">Fuso</th>
                    <th className="py-2 pr-3">Membros (nível)</th>
                    <th className="py-2 pr-3">Planos aprovados</th>
                    <th className="py-2 pr-3">Prazos 4s (no prazo)</th>
                    <th className="py-2 pr-3">Pend. &gt; 72h</th>
                    <th className="py-2">Bucket (MB)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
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
                        <td className="py-2.5 pr-3 text-texto-meta text-tinta-suave">{lab.fuso}</td>
                        <td className="py-2.5 pr-3 text-texto-meta">{resumoNiveis || '0'}</td>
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
            <h2 className="text-texto-destaque font-bold">
              Opiniões e pedidos ({feedback.data?.total ?? 0})
            </h2>
          </div>
          {feedback.isLoading ? (
            <p className="mt-3 text-texto-pequeno text-tinta-suave">Carregando mensagens…</p>
          ) : (feedback.data?.items ?? []).length === 0 ? (
            <p className="mt-3 text-texto-pequeno text-tinta-suave">Nenhuma mensagem registrada.</p>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-linha">
                {(feedback.data?.items ?? []).map((item) => (
                  <li key={item.id} className="py-3 text-texto-pequeno">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-tinta">
                        {KIND_LABEL[item.kind] ?? item.kind} · {item.user_name ?? 'Usuário'}
                      </span>
                      <span className="text-texto-meta text-tinta-suave">
                        {formatarDataHora(item.created_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-texto-meta text-tinta-suave">
                      {item.lab_name ? `${item.lab_name} · ` : ''}Rota: {item.page}
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap text-tinta">{item.message}</p>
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
                <span className="text-texto-meta text-tinta-suave">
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
            <h2 className="text-texto-destaque font-bold">
              Erros de cliente ({errors.data?.total ?? 0})
            </h2>
          </div>
          {errors.isLoading ? (
            <p className="mt-3 text-texto-pequeno text-tinta-suave">Carregando registros…</p>
          ) : (errors.data?.items ?? []).length === 0 ? (
            <p className="mt-3 text-texto-pequeno text-tinta-suave">Nenhum erro registrado.</p>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-linha">
                {(errors.data?.items ?? []).map((item) => (
                  <li key={item.id} className="py-3 text-texto-pequeno">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-tinta">{item.page}</span>
                      <span className="text-texto-meta text-tinta-suave">
                        {formatarDataHora(item.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 break-words text-tinta">{item.message}</p>
                    <p className="mt-1 text-texto-meta text-tinta-suave">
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
                <span className="text-texto-meta text-tinta-suave">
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
