import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Carregando,
  DataTable,
  ErrorState,
  Pagina,
  Pagination,
  Panel,
  Section,
  StatusTag,
} from '../../components';
import { IconeStatus } from '../../components/StatusTag';
import { ACADEMIC_LEVEL_LABEL } from '../../lib/academicLevel';
import {
  formatarDataHora,
  formatarNumero,
  formatarPercentual,
  nomeDoFuso,
} from '../../lib/formatos';
import type { AcademicLevel } from '../../types/domain';
import {
  useIsPlatformAdmin,
  usePlatformErrors,
  usePlatformFeedback,
  usePlatformOverview,
  type PlatformLabSummary,
} from './adminApi';

const PAGE_SIZE = 20;

const KIND_LABEL: Record<string, string> = {
  OPINIAO: 'Opinião',
  PROBLEMA: 'Problema',
  EXCLUSAO: 'Pedido de exclusão',
};

const SIGLA_NIVEL: Record<string, string> = {
  IC: 'IC',
  MESTRADO: 'M',
  DOUTORADO: 'D',
  POSDOC: 'PD',
  OUTRO: 'O',
};

/** Barra de uso com marcas em 70% (atenção) e 90% (crítico). */
function UsoDoLimite({
  rotulo,
  usadoMb,
  limiteMb,
  pct,
}: {
  rotulo: string;
  usadoMb: number;
  limiteMb: number;
  pct: number;
}) {
  const v = Math.max(0, Math.min(100, pct));
  const faixa =
    pct > 90
      ? {
          texto: 'Crítico',
          icone: 'XCircle' as const,
          barra: 'bg-atrasado-solido',
          cor: 'text-atrasado-texto',
        }
      : pct >= 70
        ? {
            texto: 'Atenção',
            icone: 'CircleDashed' as const,
            barra: 'bg-ajuste-solido',
            cor: 'text-ajuste-texto',
          }
        : {
            texto: 'Normal',
            icone: 'CheckCircle' as const,
            barra: 'bg-petroleo',
            cor: 'text-petroleo-link',
          };
  return (
    <Panel as="div" className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-texto-pequeno font-medium text-tinta">{rotulo}</h3>
        <span className={`flex items-center gap-1.5 text-texto-meta font-medium ${faixa.cor}`}>
          <IconeStatus nome={faixa.icone} size={16} />
          {faixa.texto}
        </span>
      </div>
      <p className="text-tinta">
        <span className="dado text-numero-grande font-medium">{formatarNumero(usadoMb)}</span>{' '}
        <span className="text-texto-pequeno text-tinta-suave">
          de <span className="dado">{formatarNumero(limiteMb)}</span> MB
        </span>
      </p>
      <div className="relative pt-1 pb-4">
        <div
          role="meter"
          aria-label={`${rotulo}: uso do limite gratuito`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(v)}
          aria-valuetext={`${formatarPercentual(pct)} do limite gratuito`}
          className="h-2 w-full overflow-hidden rounded-pilula bg-gelo-3"
        >
          <div className={`h-full rounded-pilula ${faixa.barra}`} style={{ width: `${v}%` }} />
        </div>
        {[70, 90].map((marca) => (
          <span
            key={marca}
            aria-hidden="true"
            className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
            style={{ left: `${marca}%` }}
          >
            <span className="h-4 w-px bg-linha-forte" />
            <span className="dado text-texto-meta leading-4 text-tinta-suave">{marca}%</span>
          </span>
        ))}
      </div>
      <p className="text-texto-meta text-tinta-suave">
        <span className="dado">{formatarPercentual(pct)}</span> do limite gratuito
      </p>
    </Panel>
  );
}

function resumoDeNiveis(lab: PlatformLabSummary): string {
  const partes = Object.entries(SIGLA_NIVEL)
    .filter(([nivel]) => lab.membros_por_nivel[nivel])
    .map(([nivel, sigla]) => `${sigla}\u00a0${lab.membros_por_nivel[nivel]}`);
  return partes.length ? partes.join(' · ') : '0';
}

function tituloDosNiveis(lab: PlatformLabSummary): string {
  return Object.keys(SIGLA_NIVEL)
    .filter((nivel) => lab.membros_por_nivel[nivel])
    .map(
      (nivel) =>
        `${ACADEMIC_LEVEL_LABEL[nivel as AcademicLevel] ?? nivel}: ${lab.membros_por_nivel[nivel]}`,
    )
    .join(', ');
}

export function AdminPage() {
  const isAdmin = useIsPlatformAdmin();
  const [feedbackOffset, setFeedbackOffset] = useState(0);
  const [errorsOffset, setErrorsOffset] = useState(0);

  const habilitado = isAdmin.data === true;
  const overview = usePlatformOverview(habilitado);
  const feedback = usePlatformFeedback(PAGE_SIZE, feedbackOffset, habilitado);
  const errors = usePlatformErrors(PAGE_SIZE, errorsOffset, habilitado);

  if (isAdmin.isLoading) return <Carregando forma="pagina" rotulo="Verificando acesso…" />;
  if (isAdmin.data !== true) return <Navigate to="/" replace />;

  if (overview.isLoading)
    return <Carregando forma="pagina" rotulo="Carregando o painel da plataforma…" />;
  if (overview.error || !overview.data) {
    return (
      <Pagina titulo="Painel da plataforma">
        <ErrorState
          titulo="Não foi possível carregar os dados da plataforma."
          erro={overview.error}
          onRetry={() => void overview.refetch()}
        />
      </Pagina>
    );
  }

  const dados = overview.data;
  const dbLimitMb = Math.round(dados.limites.banco_bytes / (1024 * 1024));
  const bucketLimitMb = Math.round(dados.limites.bucket_bytes / (1024 * 1024));

  return (
    <Pagina
      titulo="Painel da plataforma"
      contexto="Visão agregada do piloto, limites do plano gratuito, opiniões e registros técnicos de erro."
    >
      <section aria-labelledby="uso-recursos">
        <h2 id="uso-recursos" className="sr-only">
          Uso de recursos e totais
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          <UsoDoLimite
            rotulo="Banco de dados"
            usadoMb={dados.totais.banco_mb}
            limiteMb={dbLimitMb}
            pct={dados.totais.banco_pct}
          />
          <UsoDoLimite
            rotulo="Bucket de imagens"
            usadoMb={dados.totais.bucket_mb}
            limiteMb={bucketLimitMb}
            pct={dados.totais.bucket_pct}
          />
          <Panel as="div" className="flex flex-col gap-2">
            <h3 className="text-texto-pequeno font-medium text-tinta">Usuários e laboratórios</h3>
            <p className="dado text-numero-grande font-medium text-tinta">
              {formatarNumero(dados.totais.usuarios)}
            </p>
            <p className="text-texto-meta text-tinta-suave">
              {dados.totais.usuarios === 1 ? 'usuário' : 'usuários'} em{' '}
              <span className="dado">{formatarNumero(dados.totais.laboratorios)}</span>{' '}
              {dados.totais.laboratorios === 1 ? 'laboratório' : 'laboratórios'}
            </p>
          </Panel>
          <Panel as="div" className="flex flex-col gap-2">
            <h3 className="text-texto-pequeno font-medium text-tinta">Último batimento do robô</h3>
            {dados.ultimo_heartbeat ? (
              <>
                <p className="dado text-texto-destaque font-medium text-tinta">
                  {formatarDataHora(dados.ultimo_heartbeat.criado_em)}
                </p>
                <p className="text-texto-meta text-tinta-suave">
                  Origem: <span className="dado">{dados.ultimo_heartbeat.origem}</span>
                </p>
              </>
            ) : (
              <>
                <p className="text-texto-destaque font-medium text-tinta">Sem registro</p>
                <StatusTag situacao="neutro" rotulo="Aguardando execução" icone="HourglassMedium" />
              </>
            )}
          </Panel>
        </div>
      </section>

      <Section titulo={`Laboratórios (${dados.laboratorios.length})`}>
        <DataTable
          legenda="Laboratórios da plataforma"
          linhas={dados.laboratorios}
          chave={(l) => l.id}
          vazio={
            <p className="text-texto-pequeno text-tinta-suave">
              Nenhum laboratório cadastrado ainda.
            </p>
          }
          colunas={[
            { chave: 'nome', titulo: 'Laboratório', principal: true, render: (l) => l.nome },
            { chave: 'fuso', prioridade: 3, titulo: 'Fuso', render: (l) => nomeDoFuso(l.fuso) },
            {
              chave: 'membros',
              prioridade: 2,
              titulo: 'Membros por nível',
              render: (l) => (
                <span className="dado" title={tituloDosNiveis(l) || undefined}>
                  {resumoDeNiveis(l)}
                </span>
              ),
            },
            {
              chave: 'aprovados',
              titulo: 'Planos aprovados',
              numerico: true,
              render: (l) => formatarNumero(l.planos_por_status.APPROVED ?? 0),
            },
            {
              chave: 'vencidos',
              titulo: 'Prazos vencidos (4 semanas)',
              numerico: true,
              render: (l) => formatarNumero(l.prazos_4s_vencidos),
            },
            {
              chave: 'no-prazo',
              titulo: 'Entregues no prazo',
              numerico: true,
              render: (l) => formatarNumero(l.prazos_4s_no_prazo),
            },
            {
              chave: 'pendentes',
              titulo: 'Pendentes > 72 h',
              numerico: true,
              render: (l) => formatarNumero(l.pendentes_revisao_72h),
            },
            {
              chave: 'bucket',
              prioridade: 3,
              titulo: 'Imagens (MB)',
              numerico: true,
              render: (l) => formatarNumero(l.bucket_mb),
            },
          ]}
        />
      </Section>

      <div className="grid grid-cols-1 gap-x-10 lg:grid-cols-2">
        <Section titulo={`Opiniões e pedidos (${feedback.data?.total ?? 0})`}>
          {feedback.isLoading ? (
            <Carregando rotulo="Carregando mensagens…" linhas={3} />
          ) : feedback.error ? (
            <ErrorState
              compacto
              titulo="Não foi possível carregar as mensagens."
              erro={feedback.error}
              onRetry={() => void feedback.refetch()}
            />
          ) : (feedback.data?.items ?? []).length === 0 ? (
            <p className="text-texto-pequeno text-tinta-suave">Nenhuma mensagem registrada.</p>
          ) : (
            <>
              <ul className="divide-y divide-linha border-y border-linha">
                {(feedback.data?.items ?? []).map((item) => (
                  <li key={item.id} className="py-3 text-texto-pequeno">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <p className="font-medium text-tinta">
                        {KIND_LABEL[item.kind] ?? item.kind} · {item.user_name ?? 'Usuário'}
                      </p>
                      <p className="dado text-texto-meta text-tinta-suave">
                        {formatarDataHora(item.created_at)}
                      </p>
                    </div>
                    <p className="mt-0.5 text-texto-meta text-tinta-suave">
                      {item.lab_name ? `${item.lab_name} · ` : ''}
                      <span className="dado">{item.page}</span>
                    </p>
                    <p className="medida mt-1.5 whitespace-pre-wrap text-tinta">{item.message}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-3">
                <Pagination
                  rotulo="Páginas de opiniões"
                  total={feedback.data?.total ?? 0}
                  limite={PAGE_SIZE}
                  deslocamento={feedbackOffset}
                  onMudar={setFeedbackOffset}
                />
              </div>
            </>
          )}
        </Section>

        <Section titulo={`Erros de cliente (${errors.data?.total ?? 0})`}>
          {errors.isLoading ? (
            <Carregando rotulo="Carregando registros…" linhas={3} />
          ) : errors.error ? (
            <ErrorState
              compacto
              titulo="Não foi possível carregar os registros."
              erro={errors.error}
              onRetry={() => void errors.refetch()}
            />
          ) : (errors.data?.items ?? []).length === 0 ? (
            <p className="text-texto-pequeno text-tinta-suave">Nenhum erro registrado.</p>
          ) : (
            <>
              <ul className="divide-y divide-linha border-y border-linha">
                {(errors.data?.items ?? []).map((item) => (
                  <li key={item.id} className="py-3 text-texto-pequeno">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <p className="dado font-medium text-tinta">{item.page}</p>
                      <p className="dado text-texto-meta text-tinta-suave">
                        {formatarDataHora(item.created_at)}
                      </p>
                    </div>
                    <p className="dado mt-1 text-texto-meta wrap-break-word text-tinta">
                      {item.message}
                    </p>
                    <p
                      className="mt-1 truncate text-texto-meta text-tinta-suave"
                      title={item.user_agent}
                    >
                      Versão <span className="dado">{item.app_version || '—'}</span> ·{' '}
                      {item.user_agent}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="mt-3">
                <Pagination
                  rotulo="Páginas de erros"
                  total={errors.data?.total ?? 0}
                  limite={PAGE_SIZE}
                  deslocamento={errorsOffset}
                  onMudar={setErrorsOffset}
                />
              </div>
            </>
          )}
        </Section>
      </div>
    </Pagina>
  );
}
