import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import {
  Aviso,
  BarraProgresso,
  Carregando,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  FilterBar,
  LevelTag,
  LinkButton,
  MetricTile,
  Pagina,
  ResourceList,
  Section,
  Skeleton,
  StatusTag,
  TextField,
  useToast,
  type Coluna,
} from '../../components';
import { Copy, DownloadSimple } from '../../components/icones';
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL } from '../../lib/academicLevel';
import { engineClient } from '../../lib/engineClient';
import {
  formatarData,
  formatarDataHora,
  formatarDuracao,
  formatarHoras,
  formatarNumero,
  formatarPercentual,
  nomeDoFuso,
} from '../../lib/formatos';
import { STATUS_RELATORIO } from '../../components/status';
import type { AcademicLevel, ReportStatus } from '../../types/domain';
import type { PilotMetricsResult } from '../../types/engine';
import { useLab, useLabProjects } from '../lab/labApi';
import { hojeIsoLocal } from '../reports/reportUtils';
import { useLabFeedback, usePilotFacts } from './pilotApi';
import {
  LEVEL_TABLE_HEADERS,
  RESEARCHER_TABLE_HEADERS,
  buildPilotCsv,
  buildTsvTable,
  downloadCsvFile,
  levelRowsForExport,
  researcherRowsForExport,
} from './pilotCsv';
import { Ajuda } from '../ajuda/Ajuda';

type LinhaNivel = PilotMetricsResult['por_nivel'][number];
type LinhaPesquisador = PilotMetricsResult['por_pesquisador'][number];

function isoDiasAtras(baseIso: string, dias: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() - dias);
  return dt.toISOString().slice(0, 10);
}

function nivelDaLinha(nivel: string): AcademicLevel | null {
  return nivel === 'NAO_INFORMADO' ? null : (nivel as AcademicLevel);
}

const COLUNAS_NIVEL: Coluna<LinhaNivel>[] = [
  {
    chave: 'nivel',
    titulo: 'Nível',
    principal: true,
    render: (r) => <LevelTag level={nivelDaLinha(r.nivel)} />,
  },
  {
    chave: 'esperados',
    titulo: 'Esperados',
    numerico: true,
    render: (r) => formatarNumero(r.esperados),
  },
  {
    chave: 'no-prazo',
    titulo: 'No prazo',
    numerico: true,
    render: (r) => formatarNumero(r.no_prazo),
  },
  {
    chave: 'taxa',
    titulo: 'Taxa',
    numerico: true,
    render: (r) => formatarPercentual(r.entregues_no_prazo_pct, 1),
  },
  {
    chave: 'preenchimento',
    titulo: 'Preenchimento (mediana)',
    numerico: true,
    render: (r) => formatarDuracao(r.tempo_preenchimento_mediana_s),
  },
  {
    chave: 'revisao',
    prioridade: 3,
    titulo: 'Revisão (mediana)',
    numerico: true,
    render: (r) => formatarHoras(r.tempo_revisao_mediana_h),
  },
  {
    chave: 'pend',
    prioridade: 3,
    titulo: 'Pendentes > 72 h',
    numerico: true,
    render: (r) => formatarNumero(r.pendentes_72h),
  },
  {
    chave: 'planos',
    prioridade: 3,
    titulo: 'Planos (parados)',
    numerico: true,
    render: (r) => `${formatarNumero(r.planos_criados)} (${formatarNumero(r.planos_parados_7d)})`,
  },
];

const COLUNAS_PESQUISADOR: Coluna<LinhaPesquisador>[] = [
  { chave: 'nome', titulo: 'Pesquisador(a)', principal: true, render: (r) => r.pesquisador_nome },
  { chave: 'nivel', titulo: 'Nível', render: (r) => <LevelTag level={nivelDaLinha(r.nivel)} /> },
  {
    chave: 'esperados',
    titulo: 'Esperados',
    numerico: true,
    render: (r) => formatarNumero(r.esperados),
  },
  {
    chave: 'no-prazo',
    titulo: 'No prazo',
    numerico: true,
    render: (r) => formatarNumero(r.no_prazo),
  },
  {
    chave: 'taxa',
    titulo: 'Taxa',
    numerico: true,
    render: (r) => formatarPercentual(r.entregues_no_prazo_pct, 1),
  },
  {
    chave: 'preenchimento',
    titulo: 'Preenchimento (mediana)',
    numerico: true,
    render: (r) => formatarDuracao(r.tempo_preenchimento_mediana_s),
  },
  {
    chave: 'revisao',
    prioridade: 3,
    titulo: 'Revisão (mediana)',
    numerico: true,
    render: (r) => formatarHoras(r.tempo_revisao_mediana_h),
  },
  {
    chave: 'pend',
    prioridade: 3,
    titulo: 'Pendentes > 72 h',
    numerico: true,
    render: (r) => formatarNumero(r.pendentes_72h),
  },
];

export function PilotMetricsPage() {
  const { labId = '' } = useParams();
  const lab = useLab(labId);
  const projetos = useLabProjects(labId);
  const toast = useToast();

  const hojePadrao = useMemo(
    () => hojeIsoLocal(new Date(), lab.data?.timezone ?? 'America/Belem'),
    [lab.data?.timezone],
  );
  const [fromDate, setFromDate] = useState(() => isoDiasAtras(hojeIsoLocal(), 28));
  const [toDate, setToDate] = useState(() => hojeIsoLocal());
  const [projectId, setProjectId] = useState('');
  const [level, setLevel] = useState<AcademicLevel | ''>('');

  const fatos = usePilotFacts({
    labId,
    from: fromDate,
    to: toDate,
    projectId: projectId || null,
    level: level || null,
  });

  const calculo = useQuery({
    queryKey: [
      'pilot-metrics-calc',
      labId,
      fromDate,
      toDate,
      projectId,
      level,
      fatos.dataUpdatedAt,
    ],
    enabled: Boolean(fatos.data),
    retry: false,
    queryFn: async (): Promise<PilotMetricsResult> => {
      const res = await engineClient.call('metricas_piloto', fatos.data!);
      if ('erro' in res) throw new Error(res.erro.mensagem);
      return res;
    },
  });

  async function copiar(headers: readonly string[], rows: string[][]) {
    try {
      await navigator.clipboard.writeText(buildTsvTable(headers, rows));
      toast.mostrar('Tabela copiada. Cole numa planilha.');
    } catch {
      toast.mostrar('Não foi possível copiar. Use "Baixar CSV".');
    }
  }

  const trilha = [
    { rotulo: 'Laboratórios', para: '/lab' },
    { rotulo: lab.data?.name ?? 'Laboratório', para: `/lab/${labId}` },
    { rotulo: 'Métricas do piloto' },
  ];

  const semPermissao = fatos.error && /coordenação|permissão|42501/i.test(fatos.error.message);
  if (semPermissao) {
    return (
      <Pagina titulo="Métricas do piloto" largura="estreita">
        <EmptyState
          titulo="Sem permissão para ver estas métricas."
          descricao="Apenas a coordenação ou vice-coordenação deste laboratório pode ver as métricas do piloto."
          acao={
            <LinkButton variante="secundario" to="/">
              Voltar ao início
            </LinkButton>
          }
        />
      </Pagina>
    );
  }

  const metricas = calculo.data ?? null;
  const calculando = fatos.isLoading || calculo.isLoading;

  return (
    <Pagina
      titulo="Métricas do piloto"
      aoLado={<Ajuda chave="metricas" nome="Métricas do piloto" sobreFaixa />}
      trilha={trilha}
      contexto={
        lab.data ? (
          <>
            {lab.data.name} · {nomeDoFuso(lab.data.timezone)} · hoje é{' '}
            <span className="dado">{formatarData(fatos.data?.hoje ?? hojePadrao)}</span>
          </>
        ) : (
          'Entregas no prazo, tempo de preenchimento, revisão e cadastro.'
        )
      }
    >
      <FilterBar
        filtros={[
          {
            id: 'piloto-projeto',
            rotulo: 'Projeto',
            todos: 'Todos os projetos',
            valor: projectId,
            opcoes: (projetos.data ?? []).map((p) => ({
              valor: p.id,
              rotulo: `${p.code} · ${p.title}`,
            })),
            onChange: setProjectId,
          },
          {
            id: 'piloto-nivel',
            rotulo: 'Nível acadêmico',
            todos: 'Todos os níveis',
            valor: level,
            opcoes: ACADEMIC_LEVELS.map((l) => ({ valor: l, rotulo: ACADEMIC_LEVEL_LABEL[l] })),
            onChange: (v) => setLevel(v as AcademicLevel | ''),
          },
        ]}
        extra={
          <div className="grid w-full grid-cols-2 gap-3 sm:w-auto">
            <TextField
              id="piloto-de"
              label="De"
              type="date"
              value={fromDate}
              max={toDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <TextField
              id="piloto-ate"
              label="Até"
              type="date"
              value={toDate}
              min={fromDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
        }
      />

      {fatos.error ? (
        <div className="mt-6">
          <ErrorState
            titulo="Não foi possível carregar os dados do período."
            erro={fatos.error}
            onRetry={() => void fatos.refetch()}
          />
        </div>
      ) : null}

      {calculando && !fatos.error ? (
        <section aria-busy="true" aria-label="Calculando métricas do piloto" className="mt-8">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            {[1, 2, 3, 4].map((n) => (
              <Skeleton key={n} className="h-40 rounded-painel" />
            ))}
          </div>
        </section>
      ) : null}

      {calculo.error && fatos.data ? (
        <Section
          titulo="Fatos do período"
          descricao={
            <>
              <span className="dado">{fatos.data.prazos.length}</span>{' '}
              {fatos.data.prazos.length === 1 ? 'prazo' : 'prazos'} e{' '}
              <span className="dado">{fatos.data.planos.length}</span>{' '}
              {fatos.data.planos.length === 1 ? 'plano' : 'planos'} no período, direto do banco.
            </>
          }
          acao={
            <Button variante="secundario" onClick={() => void calculo.refetch()}>
              Tentar de novo
            </Button>
          }
        >
          <Aviso tom="atencao" titulo="O cálculo das métricas não carregou agora.">
            Os números por meta aparecem quando ele voltar. Enquanto isso, os dados brutos do
            período estão abaixo.
          </Aviso>
          <div className="mt-4">
            <DataTable
              legenda="Fatos brutos do período"
              linhas={fatos.data.prazos}
              chave={(p) => p.slot_id}
              colunas={[
                {
                  chave: 'nome',
                  titulo: 'Pesquisador(a)',
                  principal: true,
                  render: (p) => p.pesquisador_nome,
                },
                {
                  chave: 'nivel',
                  prioridade: 3,
                  titulo: 'Nível',
                  render: (p) => <LevelTag level={nivelDaLinha(p.nivel ?? 'NAO_INFORMADO')} />,
                },
                {
                  chave: 'venc',
                  titulo: 'Vencimento',
                  render: (p) => formatarData(p.vencimento),
                },
                {
                  chave: 'status',
                  titulo: 'Situação',
                  render: (p) => <SituacaoDoPrazo status={p.status} />,
                },
                {
                  chave: 'envio',
                  prioridade: 3,
                  titulo: 'Enviado em',
                  render: (p) => (p.enviado_data_local ? formatarData(p.enviado_data_local) : '—'),
                },
                {
                  chave: 'tempo',
                  prioridade: 3,
                  titulo: 'Preenchimento',
                  numerico: true,
                  render: (p) =>
                    p.tempo_preenchimento_s == null
                      ? '—'
                      : formatarDuracao(p.tempo_preenchimento_s),
                },
              ]}
            />
          </div>
        </Section>
      ) : null}

      {metricas ? (
        <>
          <section aria-labelledby="resumo-piloto" className="mt-8">
            <h2 id="resumo-piloto" className="sr-only">
              Resumo do período
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
              <MetricTile
                rotulo="Entregues no prazo"
                valor={formatarPercentual(metricas.entregues_no_prazo.valor, 1)}
                meta={`Meta: ≥ ${metricas.entregues_no_prazo.meta}%`}
                atingiu={metricas.entregues_no_prazo.atingiu}
                n={metricas.entregues_no_prazo.n}
                detalhe={`${formatarNumero(metricas.entregues_no_prazo.no_prazo)} no prazo`}
              />
              <MetricTile
                rotulo="Tempo de preenchimento"
                valor={formatarDuracao(metricas.tempo_preenchimento.valor)}
                meta={`Meta: ≤ ${formatarDuracao(metricas.tempo_preenchimento.meta)}`}
                atingiu={metricas.tempo_preenchimento.atingiu}
                n={metricas.tempo_preenchimento.n}
                detalhe={`P75 ${formatarDuracao(metricas.tempo_preenchimento.p75)}`}
              />
              <MetricTile
                rotulo="Tempo de revisão"
                valor={formatarHoras(metricas.tempo_revisao.valor)}
                meta={`Meta: ≤ ${metricas.tempo_revisao.meta} h`}
                atingiu={metricas.tempo_revisao.atingiu}
                n={metricas.tempo_revisao.n}
                detalhe={`${formatarNumero(metricas.tempo_revisao.pendentes_72h)} pendentes >\u00a072\u00a0h`}
              />
              <MetricTile
                rotulo="Desistência no cadastro"
                valor={formatarPercentual(metricas.desistencia_cadastro.valor, 1)}
                meta={`Meta: nenhuma parte > ${metricas.desistencia_cadastro.meta}%`}
                atingiu={metricas.desistencia_cadastro.atingiu}
                n={metricas.desistencia_cadastro.n}
                detalhe={`${formatarNumero(metricas.desistencia_cadastro.parados_total)} parados`}
              />
            </div>
          </section>

          <Section
            titulo="Rascunhos parados há 7 dias ou mais"
            descricao="Em que parte do plano as pessoas pararam de preencher."
          >
            <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              {metricas.desistencia_cadastro.por_aba.map((a) => (
                <li key={a.aba} className="flex flex-col gap-1.5">
                  <p className="flex items-baseline justify-between gap-2 text-texto-pequeno">
                    <span className="font-medium text-tinta">Parte {a.aba}</span>
                    <span className="text-texto-meta text-tinta-suave">
                      <span className="dado">{a.parados}</span>{' '}
                      {a.parados === 1 ? 'parado' : 'parados'}
                    </span>
                  </p>
                  <BarraProgresso
                    valor={a.pct ?? 0}
                    label={`Parte ${a.aba}: parados`}
                    mostrarValor
                  />
                </li>
              ))}
            </ul>
          </Section>

          <Section
            titulo="Por nível"
            acao={
              <BotoesDeExportar
                aoCopiar={() =>
                  void copiar(LEVEL_TABLE_HEADERS, levelRowsForExport(metricas.por_nivel))
                }
                aoBaixar={() =>
                  downloadCsvFile(
                    `piloto-por-nivel-${fromDate}-a-${toDate}.csv`,
                    buildPilotCsv(LEVEL_TABLE_HEADERS, levelRowsForExport(metricas.por_nivel)),
                  )
                }
              />
            }
          >
            <DataTable
              legenda="Métricas por nível acadêmico"
              linhas={metricas.por_nivel}
              chave={(r) => r.nivel}
              colunas={COLUNAS_NIVEL}
              vazio={
                <p className="text-texto-pequeno text-tinta-suave">
                  Nenhum dado para os filtros atuais.
                </p>
              }
            />
          </Section>

          <Section
            titulo="Por pesquisador(a)"
            acao={
              <BotoesDeExportar
                aoCopiar={() =>
                  void copiar(
                    RESEARCHER_TABLE_HEADERS,
                    researcherRowsForExport(metricas.por_pesquisador),
                  )
                }
                aoBaixar={() =>
                  downloadCsvFile(
                    `piloto-por-pesquisador-${fromDate}-a-${toDate}.csv`,
                    buildPilotCsv(
                      RESEARCHER_TABLE_HEADERS,
                      researcherRowsForExport(metricas.por_pesquisador),
                    ),
                  )
                }
              />
            }
          >
            <DataTable
              legenda="Métricas por pesquisador"
              linhas={metricas.por_pesquisador}
              chave={(r) => r.pesquisador_id || r.pesquisador_nome}
              colunas={COLUNAS_PESQUISADOR}
              vazio={
                <p className="text-texto-pequeno text-tinta-suave">Nenhum prazo no período.</p>
              }
            />
          </Section>
        </>
      ) : null}

      <OpinioesRecebidas labId={labId} />
    </Pagina>
  );
}

function OpinioesRecebidas({ labId }: { labId: string }) {
  const opinioes = useLabFeedback(labId);
  const lista = opinioes.data ?? [];
  return (
    <Section
      titulo="Opiniões recebidas"
      descricao="Mensagens enviadas pelo botão “Dar opinião” por pessoas deste laboratório."
    >
      {opinioes.isLoading ? (
        <Carregando rotulo="Carregando opiniões…" linhas={2} />
      ) : opinioes.error ? (
        <ErrorState
          compacto
          titulo="Não foi possível carregar as opiniões."
          erro={opinioes.error}
          onRetry={() => void opinioes.refetch()}
        />
      ) : lista.length === 0 ? (
        <p className="text-texto-pequeno text-tinta-suave">Nenhuma opinião recebida ainda.</p>
      ) : (
        <ResourceList rotulo="Opiniões recebidas">
          {lista.map((o) => (
            <li key={o.id} className="border-b border-linha py-3 last:border-b-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-texto-pequeno font-medium text-tinta">
                  {o.kind === 'PROBLEMA' ? 'Problema' : 'Opinião'} ·{' '}
                  {o.user?.full_name ?? 'Pessoa do laboratório'}
                </p>
                <p className="dado text-texto-meta text-tinta-suave">
                  {formatarDataHora(o.created_at)}
                </p>
              </div>
              <p className="medida mt-1 text-texto-pequeno whitespace-pre-wrap text-tinta">
                {o.message}
              </p>
            </li>
          ))}
        </ResourceList>
      )}
    </Section>
  );
}

function BotoesDeExportar({ aoCopiar, aoBaixar }: { aoCopiar: () => void; aoBaixar: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variante="secundario" icone={<Copy size={16} />} onClick={aoCopiar}>
        Copiar tabela
      </Button>
      <Button variante="secundario" icone={<DownloadSimple size={16} />} onClick={aoBaixar}>
        Baixar CSV
      </Button>
    </div>
  );
}

function SituacaoDoPrazo({ status }: { status: string | null }) {
  if (!status) return <StatusTag situacao="neutro" rotulo="Sem envio" icone="CircleDashed" />;
  if (status in STATUS_RELATORIO) return <StatusTag relatorio={status as ReportStatus} />;
  return <span className="dado">{status}</span>;
}
