import { Link, useLocation } from 'react-router-dom';
import { Alert, Card, LinkButton, Loading, PageHeader } from '../../components/ui';
import { useReviewQueue } from './reportApi';
import { diasDesde, enviadoComAtraso, formatarDataBr } from './reportUtils';

export function ReviewQueuePage() {
  const location = useLocation();
  const aviso = (location.state as { aviso?: string } | null)?.aviso;
  const fila = useReviewQueue();

  if (fila.isLoading) return <Loading />;
  if (fila.error) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <Alert tone="error">{fila.error.message}</Alert>
      </main>
    );
  }

  const itens = fila.data ?? [];

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      {aviso ? (
        <div className="mb-4">
          <Alert tone="success">{aviso}</Alert>
        </div>
      ) : null}

      <PageHeader
        title="Fila de revisão"
        subtitle="Relatórios aguardando sua validação nos planos que você supervisiona (mais antigos primeiro)."
      />

      <Card>
        {itens.length === 0 ? (
          <div className="py-6 text-center">
            <p className="text-lg font-bold text-ink">Fila vazia</p>
            <p className="mt-1 text-sm text-muted">
              Não há relatórios aguardando revisão no momento.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {itens.map((item) => {
              const dias = diasDesde(item.submitted_at);
              const atrasado = enviadoComAtraso(item.submitted_at, item.slot?.due_date);
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/revisoes/${item.id}`}
                        className="text-base font-bold text-accent hover:underline"
                      >
                        {item.researcher?.full_name ?? 'Pesquisador(a)'}
                      </Link>
                      {item.resubmitted_at ? (
                        <span className="inline-flex items-center rounded-full bg-warn-soft px-2.5 py-0.5 text-xs font-semibold text-warn-ink">
                          Reenviado
                        </span>
                      ) : null}
                      {atrasado ? (
                        <span className="inline-flex items-center rounded-full bg-[#C2410C] px-2.5 py-0.5 text-xs font-semibold text-white">
                          × Atrasado
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-sm text-ink break-words">
                      {item.plan?.title ?? 'Plano de trabalho'}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {item.slot
                        ? `Período ${formatarDataBr(item.slot.period_start)} a ${formatarDataBr(item.slot.period_end)} · `
                        : ''}
                      {dias === 0 ? 'Enviado hoje' : dias === 1 ? 'Há 1 dia' : `Há ${dias} dias`}
                    </p>
                  </div>

                  <LinkButton to={`/revisoes/${item.id}`}>Revisar</LinkButton>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </main>
  );
}
