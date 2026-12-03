import type { ReactNode } from 'react';
import { BarraProgresso, DataTable } from '../../components';
import { formatarData } from '../../lib/formatos';
import type { PlanTeamMember } from '../../types/domain';
import { mesesDaVigencia } from './cronograma';
import { CATEGORIA_LABEL, type ActivityDraft, type PlanDraft } from './planTypes';
import { ScheduleGrid } from './ScheduleGrid';

function dataOuPendente(iso: string): string {
  return iso ? formatarData(iso) : 'não informado';
}

function Parte({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={`ver-aba-${n}`}
      className="border-t border-linha pt-6 first:border-t-0 first:pt-0"
    >
      <h3 id={`ver-aba-${n}`} className="text-texto-destaque font-semibold text-tinta">
        {n}. {titulo}
      </h3>
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </section>
  );
}

/** Lista de resumo (padrão GOV.UK): chave à esquerda, valor à direita, divisórias finas. */
function Resumo({ children }: { children: ReactNode }) {
  return <dl className="border-t border-linha">{children}</dl>;
}

function Linha({
  rotulo,
  valor,
  dado = false,
}: {
  rotulo: string;
  valor: ReactNode;
  dado?: boolean;
}) {
  const vazio = typeof valor === 'string' && !valor.trim();
  return (
    <div className="grid gap-1 border-b border-linha py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
      <dt className="text-texto-pequeno text-tinta-suave">{rotulo}</dt>
      <dd
        className={`medida text-texto whitespace-pre-line text-tinta ${dado ? 'dado' : ''} ${
          vazio ? 'text-tinta-suave' : ''
        }`}
      >
        {vazio ? 'Não preenchido' : valor}
      </dd>
    </div>
  );
}

function meses(a: ActivityDraft): string {
  return a.start_month === a.end_month ? `mês ${a.start_month}` : `${a.start_month}–${a.end_month}`;
}

/** Visualização só de leitura do plano inteiro (também serve de prévia "como vai ficar"). */
export function PlanView({
  draft,
  projectLabel,
  extraPorAba,
  progressoPorAtividade,
  equipe,
}: {
  draft: PlanDraft;
  projectLabel: string;
  extraPorAba?: (aba: number) => ReactNode;
  progressoPorAtividade?: Record<string, number>;
  equipe?: PlanTeamMember[];
}) {
  const especificos = draft.objectives.filter((o) => o.type === 'SPECIFIC_OBJECTIVE');
  const resultados = draft.objectives.filter((o) => o.type === 'EXPECTED_RESULT');
  const mesesDoPlano = mesesDaVigencia(draft.start_date, draft.end_date);
  const objetivoDe = (id: string | null) => especificos.findIndex((o) => o.id === id);
  const compartilhado = (equipe?.length ?? 0) > 1;
  const mapaEquipe = new Map((equipe ?? []).map((m) => [m.user_id, m.full_name]));
  const responsaveisDaAtividade = (a: ActivityDraft) => {
    const ids = a.assignee_ids ?? [];
    if (ids.length === 0) return 'Toda a equipe';
    return ids.map((uid) => mapaEquipe.get(uid) ?? 'Integrante').join(', ');
  };

  return (
    <div className="flex flex-col gap-8">
      <Parte n={1} titulo="Dados institucionais">
        <Resumo>
          <Linha rotulo="Projeto guarda-chuva" valor={projectLabel} />
          {compartilhado && equipe ? (
            <Linha rotulo="Equipe encarregada" valor={equipe.map((m) => m.full_name).join(' · ')} />
          ) : null}
          <Linha rotulo="Edital" valor={draft.call_notice} />
          <Linha rotulo="Tipo de bolsa" valor={draft.grant_type} />
          <Linha rotulo="Grande área" valor={draft.knowledge_area} />
          <Linha
            rotulo="Vigência"
            dado
            valor={`${dataOuPendente(draft.start_date)} a ${dataOuPendente(draft.end_date)}`}
          />
        </Resumo>
        {extraPorAba?.(1)}
      </Parte>
      <Parte n={2} titulo="Fundamentação">
        <Resumo>
          <Linha rotulo="Título" valor={draft.title} />
          <Linha rotulo="Resumo" valor={draft.summary} />
          <Linha rotulo="Introdução" valor={draft.introduction} />
          <Linha rotulo="Justificativa" valor={draft.justification} />
        </Resumo>
        {extraPorAba?.(2)}
      </Parte>
      <Parte n={3} titulo="Escopo e metas">
        <Resumo>
          <Linha rotulo="Objetivo geral" valor={draft.general_objective} />
          <Linha
            rotulo="Objetivos específicos"
            valor={
              especificos.length ? (
                <ol className="list-decimal pl-5">
                  {especificos.map((o) => (
                    <li key={o.id}>{o.description}</li>
                  ))}
                </ol>
              ) : (
                ''
              )
            }
          />
          <Linha
            rotulo="Resultados esperados"
            valor={
              resultados.length ? (
                <ul className="list-disc pl-5">
                  {resultados.map((o) => (
                    <li key={o.id}>{o.description}</li>
                  ))}
                </ul>
              ) : (
                ''
              )
            }
          />
        </Resumo>
        {extraPorAba?.(3)}
      </Parte>
      <Parte n={4} titulo="Metodologia">
        <ol className="medida flex flex-col gap-3">
          {draft.steps.map((s, i) => (
            <li key={s.id}>
              <p className="font-medium text-tinta">
                Etapa {i + 1}: {s.title}
                {objetivoDe(s.objective_id) >= 0 ? (
                  <span className="font-normal text-tinta-suave">
                    {' '}
                    (objetivo {objetivoDe(s.objective_id) + 1})
                  </span>
                ) : null}
              </p>
              {s.description ? (
                <p className="mt-0.5 whitespace-pre-line text-tinta-suave">{s.description}</p>
              ) : null}
            </li>
          ))}
        </ol>
        {extraPorAba?.(4)}
      </Parte>
      <Parte n={5} titulo="Cronograma">
        <ScheduleGrid
          meses={mesesDoPlano}
          atividades={draft.activities}
          onChange={() => undefined}
          readOnly
        />
        <DataTable
          legenda="Atividades do cronograma"
          chave={(a) => a.id}
          linhas={draft.activities}
          colunas={[
            { chave: 'titulo', titulo: 'Atividade', principal: true, render: (a) => a.title },
            ...(compartilhado
              ? [
                  {
                    chave: 'responsaveis',
                    titulo: 'Responsáveis',
                    render: responsaveisDaAtividade,
                  },
                ]
              : []),
            { chave: 'categoria', titulo: 'Categoria', render: (a) => CATEGORIA_LABEL[a.category] },
            { chave: 'meses', titulo: 'Meses', numerico: true, render: meses },
            ...(progressoPorAtividade
              ? [
                  {
                    chave: 'progresso',
                    titulo: 'Progresso validado',
                    render: (a: ActivityDraft) => (
                      <div className="min-w-36">
                        <BarraProgresso
                          valor={progressoPorAtividade[a.id] ?? 0}
                          label={`Progresso validado de ${a.title}`}
                          mostrarValor
                        />
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />
        {extraPorAba?.(5)}
      </Parte>
      <Parte n={6} titulo="Referências">
        <ol className="medida flex list-decimal flex-col gap-2 pl-5">
          {draft.references.map((r) => (
            <li key={r.id} className="whitespace-pre-line">
              {r.citation}
            </li>
          ))}
        </ol>
        {extraPorAba?.(6)}
      </Parte>
    </div>
  );
}
