import type { ReactNode } from 'react';
import { ProgressBar } from '../../components/ui';
import { mesesDaVigencia } from './cronograma';
import { CATEGORIA_LABEL, type PlanDraft } from './planTypes';
import { ScheduleGrid } from './ScheduleGrid';
import { formatarData } from '../../lib/formatos';

function dataOuPendente(iso: string): string {
  return iso ? formatarData(iso) : 'não informado';
}

function Bloco({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={`ver-aba-${n}`}
      className="border-t border-linha pt-5 first:border-t-0 first:pt-0"
    >
      <h2 id={`ver-aba-${n}`} className="text-texto-destaque font-bold">
        {n}. {titulo}
      </h2>
      <div className="mt-3 flex flex-col gap-3 text-texto-pequeno leading-relaxed">{children}</div>
    </section>
  );
}

function Campo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <p className="text-texto-meta font-semibold tracking-wide text-tinta-suave uppercase">
        {rotulo}
      </p>
      <p className="mt-0.5 whitespace-pre-line">
        {valor.trim() || <span className="text-tinta-suave">Não preenchido</span>}
      </p>
    </div>
  );
}

/** Visualização só de leitura do plano inteiro (também serve de prévia "como vai ficar"). */
export function PlanView({
  draft,
  projectLabel,
  extraPorAba,
  progressoPorAtividade,
}: {
  draft: PlanDraft;
  projectLabel: string;
  extraPorAba?: (aba: number) => ReactNode;
  progressoPorAtividade?: Record<string, number>;
}) {
  const especificos = draft.objectives.filter((o) => o.type === 'SPECIFIC_OBJECTIVE');
  const resultados = draft.objectives.filter((o) => o.type === 'EXPECTED_RESULT');
  const meses = mesesDaVigencia(draft.start_date, draft.end_date);
  const objetivoDe = (id: string | null) => especificos.findIndex((o) => o.id === id);

  return (
    <div className="flex flex-col gap-6">
      <Bloco n={1} titulo="Dados institucionais">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Projeto guarda-chuva" valor={projectLabel} />
          <Campo rotulo="Edital" valor={draft.call_notice} />
          <Campo rotulo="Tipo de bolsa" valor={draft.grant_type} />
          <Campo rotulo="Grande área" valor={draft.knowledge_area} />
          <Campo
            rotulo="Vigência"
            valor={`${dataOuPendente(draft.start_date)} a ${dataOuPendente(draft.end_date)}`}
          />
        </div>
        {extraPorAba?.(1)}
      </Bloco>
      <Bloco n={2} titulo="Fundamentação">
        <Campo rotulo="Título" valor={draft.title} />
        <Campo rotulo="Resumo" valor={draft.summary} />
        <Campo rotulo="Introdução" valor={draft.introduction} />
        <Campo rotulo="Justificativa" valor={draft.justification} />
        {extraPorAba?.(2)}
      </Bloco>
      <Bloco n={3} titulo="Escopo e metas">
        <Campo rotulo="Objetivo geral" valor={draft.general_objective} />
        <div>
          <p className="text-texto-meta font-semibold tracking-wide text-tinta-suave uppercase">
            Objetivos específicos
          </p>
          <ol className="mt-1 list-decimal pl-5">
            {especificos.map((o) => (
              <li key={o.id}>{o.description}</li>
            ))}
          </ol>
        </div>
        <div>
          <p className="text-texto-meta font-semibold tracking-wide text-tinta-suave uppercase">
            Resultados esperados
          </p>
          <ul className="mt-1 list-disc pl-5">
            {resultados.map((o) => (
              <li key={o.id}>{o.description}</li>
            ))}
          </ul>
        </div>
        {extraPorAba?.(3)}
      </Bloco>
      <Bloco n={4} titulo="Metodologia">
        <ol className="flex flex-col gap-2">
          {draft.steps.map((s, i) => (
            <li key={s.id}>
              <p className="font-semibold">
                Etapa {i + 1}: {s.title}
                {objetivoDe(s.objective_id) >= 0 ? (
                  <span className="font-normal text-tinta-suave">
                    {' '}
                    (objetivo {objetivoDe(s.objective_id) + 1})
                  </span>
                ) : null}
              </p>
              {s.description ? <p className="whitespace-pre-line">{s.description}</p> : null}
            </li>
          ))}
        </ol>
        {extraPorAba?.(4)}
      </Bloco>
      <Bloco n={5} titulo="Cronograma">
        <ScheduleGrid
          meses={meses}
          atividades={draft.activities}
          onChange={() => undefined}
          readOnly
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left">
            <caption className="sr-only">Atividades do cronograma</caption>
            <thead className="text-texto-meta text-tinta-suave">
              <tr>
                <th className="py-1 pr-3">Atividade</th>
                <th className="py-1 pr-3">Categoria</th>
                <th className="py-1 pr-3">Meses</th>
                {progressoPorAtividade ? <th className="py-1 pr-3">Progresso validado</th> : null}
              </tr>
            </thead>
            <tbody>
              {draft.activities.map((a) => {
                const pct = progressoPorAtividade?.[a.id] ?? 0;
                return (
                  <tr key={a.id} className="border-t border-linha">
                    <td className="py-2 pr-3">{a.title}</td>
                    <td className="py-2 pr-3">{CATEGORIA_LABEL[a.category]}</td>
                    <td className="py-2 pr-3">
                      {a.start_month === a.end_month
                        ? `mês ${a.start_month}`
                        : `meses ${a.start_month} a ${a.end_month}`}
                    </td>
                    {progressoPorAtividade ? (
                      <td className="min-w-[140px] py-2 pr-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1">
                            <ProgressBar value={pct} label={`Progresso validado de ${a.title}`} />
                          </div>
                          <span className="font-mono text-texto-meta font-semibold text-tinta">
                            {pct}%
                          </span>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {extraPorAba?.(5)}
      </Bloco>
      <Bloco n={6} titulo="Referências">
        <ol className="list-decimal pl-5">
          {draft.references.map((r) => (
            <li key={r.id} className="whitespace-pre-line">
              {r.citation}
            </li>
          ))}
        </ol>
        {extraPorAba?.(6)}
      </Bloco>
    </div>
  );
}
