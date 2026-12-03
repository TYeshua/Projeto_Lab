import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import {
  AcademicLevelBadge,
  Alert,
  Button,
  Card,
  LinkButton,
  PageHeader,
  SelectField,
  TextField,
} from '../../components/ui';
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL, academicLevelLabel } from '../../lib/academicLevel';
import { engineClient } from '../../lib/engineClient';
import type { AcademicLevel } from '../../types/domain';
import type { PilotMetricsResult } from '../../types/engine';
import { useLab, useLabProjects } from '../lab/labApi';
import { hojeIsoLocal } from '../reports/reportUtils';
import { usePilotFacts } from './pilotApi';
import {
  LEVEL_TABLE_HEADERS,
  RESEARCHER_TABLE_HEADERS,
  buildPilotCsv,
  buildTsvTable,
  downloadCsvFile,
  levelRowsForExport,
  researcherRowsForExport,
} from './pilotCsv';
import { formatarDuracao, formatarHoras, formatarPercentual } from '../../lib/formatos';

function isoDiasAtras(baseIso: string, dias: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() - dias);
  return dt.toISOString().slice(0, 10);
}

function StatusMeta({ atingiu }: { atingiu: boolean | null }) {
  if (atingiu === true) {
    return (
      <span className="inline-flex items-center rounded-pilula bg-petroleo-tint px-2.5 py-0.5 text-texto-meta font-semibold text-petroleo-link">
        ✓ Meta atingida
      </span>
    );
  }
  if (atingiu === false) {
    return (
      <span className="inline-flex items-center rounded-pilula bg-ajuste-solido px-2.5 py-0.5 text-texto-meta font-semibold text-ajuste-texto">
        ▲ Abaixo da meta
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-pilula bg-gelo px-2.5 py-0.5 text-texto-meta font-semibold text-tinta-suave">
      — Poucos dados
    </span>
  );
}

export function PilotMetricsPage() {
  const { labId = '' } = useParams();
  const lab = useLab(labId);
  const projetos = useLabProjects(labId);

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

  const [avisoCopia, setAvisoCopia] = useState<string | null>(null);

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
      if ('erro' in res) {
        throw new Error(res.erro.mensagem);
      }
      return res;
    },
  });

  async function copiar(titulo: string, headers: readonly string[], rows: string[][]) {
    try {
      await navigator.clipboard.writeText(buildTsvTable(headers, rows));
      setAvisoCopia(`Tabela "${titulo}" copiada para a área de transferência.`);
    } catch {
      setAvisoCopia('Não foi possível copiar automaticamente. Use o botão "Baixar CSV".');
    }
  }

  const semPermissao = fatos.error && /coordenação|permissão|42501/i.test(fatos.error.message);

  if (semPermissao) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader title="Métricas do piloto" />
        <Alert tone="error">
          Sem permissão: apenas a coordenação ou vice-coordenação deste laboratório pode ver as
          métricas do piloto.
        </Alert>
        <div className="mt-4">
          <LinkButton variant="secondary" to="/">
            Voltar ao início
          </LinkButton>
        </div>
      </main>
    );
  }

  const metricas = calculo.data ?? null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Métricas do piloto"
        subtitle={
          lab.data
            ? `${lab.data.name} · Fuso: ${lab.data.timezone} · Hoje local: ${fatos.data?.hoje ?? hojePadrao}`
            : 'Acompanhamento de entregas, tempo de preenchimento, revisão e cadastro.'
        }
        actions={
          <LinkButton variant="secondary" to={`/lab/${labId}`}>
            Voltar ao laboratório
          </LinkButton>
        }
      />

      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <TextField
            id="piloto-de"
            label="De"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
          <TextField
            id="piloto-ate"
            label="Até"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
          <SelectField
            id="piloto-projeto"
            label="Projeto"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">Todos os projetos</option>
            {(projetos.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.title}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="piloto-nivel"
            label="Nível acadêmico"
            value={level}
            onChange={(e) => setLevel(e.target.value as AcademicLevel | '')}
          >
            <option value="">Todos os níveis</option>
            {ACADEMIC_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {ACADEMIC_LEVEL_LABEL[lvl]}
              </option>
            ))}
          </SelectField>
        </div>
      </Card>

      {fatos.error ? (
        <div className="mt-6">
          <Alert tone="error">{fatos.error.message}</Alert>
        </div>
      ) : null}

      {avisoCopia ? (
        <div className="mt-4">
          <Alert tone="success">{avisoCopia}</Alert>
        </div>
      ) : null}

      {fatos.isLoading || calculo.isLoading ? (
        <section
          aria-busy="true"
          aria-label="Calculando métricas do piloto"
          className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-36 animate-pulse rounded-painel border border-linha bg-gelo-superficie p-5"
            >
              <div className="h-4 w-2/3 rounded-selo bg-gelo" />
              <div className="mt-4 h-8 w-1/2 rounded-selo bg-gelo" />
              <div className="mt-3 h-4 w-3/4 rounded-selo bg-gelo" />
            </div>
          ))}
        </section>
      ) : null}

      {calculo.error && fatos.data ? (
        <section className="mt-6 flex flex-col gap-4">
          <Alert tone="warning">
            Não foi possível calcular as métricas agora. Abaixo estão os fatos brutos retornados
            pelo banco ({fatos.data.prazos.length} prazo(s) e {fatos.data.planos.length} plano(s)).
          </Alert>
          <Card>
            <h2 className="text-texto-destaque font-bold">Fatos brutos do período</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-texto-pequeno">
                <thead>
                  <tr className="border-b border-linha text-tinta-suave">
                    <th className="py-2 pr-3">Pesquisador</th>
                    <th className="py-2 pr-3">Nível</th>
                    <th className="py-2 pr-3">Vencimento</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Data envio local</th>
                    <th className="py-2">Tempo (s)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
                  {fatos.data.prazos.map((p) => (
                    <tr key={p.slot_id}>
                      <td className="py-2 pr-3 font-medium">{p.pesquisador_nome}</td>
                      <td className="py-2 pr-3">{academicLevelLabel(p.nivel)}</td>
                      <td className="py-2 pr-3">{p.vencimento}</td>
                      <td className="py-2 pr-3">{p.status ?? 'Sem envio'}</td>
                      <td className="py-2 pr-3">{p.enviado_data_local ?? '—'}</td>
                      <td className="py-2">{p.tempo_preenchimento_s ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </section>
      ) : null}

      {metricas ? (
        <div className="mt-6 flex flex-col gap-6">
          <section
            aria-label="Resumo das métricas"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Card>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-texto-pequeno font-semibold text-tinta-suave">
                  Entregues no prazo
                </h2>
                <StatusMeta atingiu={metricas.entregues_no_prazo.atingiu} />
              </div>
              <p className="mt-3 text-titulo-pagina font-bold text-tinta">
                {formatarPercentual(metricas.entregues_no_prazo.valor, 1)}
              </p>
              <p className="mt-1 text-texto-meta text-tinta-suave">
                Meta: ≥ {metricas.entregues_no_prazo.meta}% · {metricas.entregues_no_prazo.no_prazo}{' '}
                de {metricas.entregues_no_prazo.n} esperado(s)
              </p>
            </Card>

            <Card>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-texto-pequeno font-semibold text-tinta-suave">
                  Tempo de preenchimento
                </h2>
                <StatusMeta atingiu={metricas.tempo_preenchimento.atingiu} />
              </div>
              <p className="mt-3 text-titulo-pagina font-bold text-tinta">
                {formatarDuracao(metricas.tempo_preenchimento.valor)}
              </p>
              <p className="mt-1 text-texto-meta text-tinta-suave">
                Meta: ≤ {metricas.tempo_preenchimento.meta} s · P75:{' '}
                {formatarDuracao(metricas.tempo_preenchimento.p75)} · n=
                {metricas.tempo_preenchimento.n}
              </p>
            </Card>

            <Card>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-texto-pequeno font-semibold text-tinta-suave">
                  Tempo de revisão
                </h2>
                <StatusMeta atingiu={metricas.tempo_revisao.atingiu} />
              </div>
              <p className="mt-3 text-titulo-pagina font-bold text-tinta">
                {formatarHoras(metricas.tempo_revisao.valor)}
              </p>
              <p className="mt-1 text-texto-meta text-tinta-suave">
                Meta: ≤ {metricas.tempo_revisao.meta} h · n={metricas.tempo_revisao.n} · Pendentes
                &gt; 72 h: <strong>{metricas.tempo_revisao.pendentes_72h}</strong>
              </p>
            </Card>

            <Card>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-texto-pequeno font-semibold text-tinta-suave">
                  Desistência no cadastro
                </h2>
                <StatusMeta atingiu={metricas.desistencia_cadastro.atingiu} />
              </div>
              <p className="mt-3 text-titulo-pagina font-bold text-tinta">
                {formatarPercentual(metricas.desistencia_cadastro.valor, 1)}
              </p>
              <p className="mt-1 text-texto-meta text-tinta-suave">
                Meta: nenhuma aba &gt; {metricas.desistencia_cadastro.meta}% ·{' '}
                {metricas.desistencia_cadastro.parados_total} parado(s) de{' '}
                {metricas.desistencia_cadastro.n} plano(s)
              </p>
            </Card>
          </section>

          <Card>
            <h2 className="text-texto font-bold">Rascunhos parados há 7 dias ou mais por aba</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {metricas.desistencia_cadastro.por_aba.map((a) => (
                <div
                  key={a.aba}
                  className="rounded-controle border border-linha bg-gelo p-3 text-texto-pequeno"
                >
                  <p className="font-semibold text-tinta">Aba {a.aba}</p>
                  <p className="mt-1 text-texto-destaque font-bold">
                    {formatarPercentual(a.pct, 1)}
                  </p>
                  <p className="text-texto-meta text-tinta-suave">{a.parados} parado(s)</p>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-texto-destaque font-bold">Por nível acadêmico</h2>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() =>
                    void copiar(
                      'Por nível',
                      LEVEL_TABLE_HEADERS,
                      levelRowsForExport(metricas.por_nivel),
                    )
                  }
                >
                  Copiar tabela
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    downloadCsvFile(
                      `piloto-por-nivel-${fromDate}-a-${toDate}.csv`,
                      buildPilotCsv(LEVEL_TABLE_HEADERS, levelRowsForExport(metricas.por_nivel)),
                    )
                  }
                >
                  Baixar CSV
                </Button>
              </div>
            </div>
            {metricas.por_nivel.length === 0 ? (
              <p className="mt-3 text-texto-pequeno text-tinta-suave">
                Nenhum dado encontrado para os filtros atuais.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-texto-pequeno">
                  <thead>
                    <tr className="border-b border-linha text-tinta-suave">
                      <th className="py-2 pr-3">Nível</th>
                      <th className="py-2 pr-3">Esperados</th>
                      <th className="py-2 pr-3">No prazo</th>
                      <th className="py-2 pr-3">Taxa</th>
                      <th className="py-2 pr-3">Preench. (med.)</th>
                      <th className="py-2 pr-3">Revisão (med.)</th>
                      <th className="py-2 pr-3">Pend. &gt; 72h</th>
                      <th className="py-2">Planos (parados)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-linha">
                    {metricas.por_nivel.map((row) => (
                      <tr key={row.nivel}>
                        <td className="py-2.5 pr-3">
                          <AcademicLevelBadge
                            level={
                              row.nivel === 'NAO_INFORMADO' ? null : (row.nivel as AcademicLevel)
                            }
                          />
                        </td>
                        <td className="py-2.5 pr-3">{row.esperados}</td>
                        <td className="py-2.5 pr-3">{row.no_prazo}</td>
                        <td className="py-2.5 pr-3 font-semibold">
                          {formatarPercentual(row.entregues_no_prazo_pct, 1)}
                        </td>
                        <td className="py-2.5 pr-3">
                          {formatarDuracao(row.tempo_preenchimento_mediana_s)}
                        </td>
                        <td className="py-2.5 pr-3">
                          {formatarHoras(row.tempo_revisao_mediana_h)}
                        </td>
                        <td className="py-2.5 pr-3">{row.pendentes_72h}</td>
                        <td className="py-2.5">
                          {row.planos_criados} ({row.planos_parados_7d})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-texto-destaque font-bold">Por pesquisador(a)</h2>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() =>
                    void copiar(
                      'Por pesquisador',
                      RESEARCHER_TABLE_HEADERS,
                      researcherRowsForExport(metricas.por_pesquisador),
                    )
                  }
                >
                  Copiar tabela
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    downloadCsvFile(
                      `piloto-por-pesquisador-${fromDate}-a-${toDate}.csv`,
                      buildPilotCsv(
                        RESEARCHER_TABLE_HEADERS,
                        researcherRowsForExport(metricas.por_pesquisador),
                      ),
                    )
                  }
                >
                  Baixar CSV
                </Button>
              </div>
            </div>
            {metricas.por_pesquisador.length === 0 ? (
              <p className="mt-3 text-texto-pequeno text-tinta-suave">
                Nenhum prazo encontrado no período.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-texto-pequeno">
                  <thead>
                    <tr className="border-b border-linha text-tinta-suave">
                      <th className="py-2 pr-3">Pesquisador(a)</th>
                      <th className="py-2 pr-3">Nível</th>
                      <th className="py-2 pr-3">Esperados</th>
                      <th className="py-2 pr-3">No prazo</th>
                      <th className="py-2 pr-3">Taxa</th>
                      <th className="py-2 pr-3">Preench. (med.)</th>
                      <th className="py-2 pr-3">Revisão (med.)</th>
                      <th className="py-2">Pend. &gt; 72h</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-linha">
                    {metricas.por_pesquisador.map((row) => (
                      <tr key={row.pesquisador_id || row.pesquisador_nome}>
                        <td className="py-2.5 pr-3 font-medium">{row.pesquisador_nome}</td>
                        <td className="py-2.5 pr-3">
                          <AcademicLevelBadge
                            level={
                              row.nivel === 'NAO_INFORMADO' ? null : (row.nivel as AcademicLevel)
                            }
                          />
                        </td>
                        <td className="py-2.5 pr-3">{row.esperados}</td>
                        <td className="py-2.5 pr-3">{row.no_prazo}</td>
                        <td className="py-2.5 pr-3 font-semibold">
                          {formatarPercentual(row.entregues_no_prazo_pct, 1)}
                        </td>
                        <td className="py-2.5 pr-3">
                          {formatarDuracao(row.tempo_preenchimento_mediana_s)}
                        </td>
                        <td className="py-2.5 pr-3">
                          {formatarHoras(row.tempo_revisao_mediana_h)}
                        </td>
                        <td className="py-2.5">{row.pendentes_72h}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </main>
  );
}
