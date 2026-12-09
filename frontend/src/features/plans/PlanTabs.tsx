import { useState, type ReactNode } from 'react';
import {
  Button,
  Checkbox,
  IconButton,
  SelectField,
  Tabs,
  TextAreaField,
  TextField,
} from '../../components';
import { ArrowDown, ArrowUp, Plus } from '../../components/icones';
import { ComentarioDoCampo } from './ComentarioDoCampo';
import type { ActivityCategory, ObjectiveType, PlanTeamMember } from '../../types/domain';
import { MODALIDADES, ROTULO_MODALIDADE } from '../../lib/bolsas';
import { mesesDaVigencia } from './cronograma';
import { atualizarItem, moverItem, proximaPosicao, removerItem, renumerar } from './listas';
import { CATEGORIA_LABEL, type ActivityDraft, type PlanDraft } from './planTypes';
import { ScheduleGrid } from './ScheduleGrid';
import { GanttCronograma } from './gantt/GanttCronograma';
import { excluirComFilhas, normalizarCronograma } from './hierarquia';
import { hojeIsoLocal } from '../reports/reportUtils';

export interface TabProps {
  draft: PlanDraft;
  onChange: (next: PlanDraft) => void;
  projectLabel: string;
  equipe?: PlanTeamMember[];
}

function novoId(): string {
  return crypto.randomUUID();
}

/**
 * Leva o foco (e a tela) ao campo do item que acabou de ser adicionado: sem isto, o item novo
 * aparecia lá embaixo e a pessoa precisava rolar para achá-lo.
 */
function focarNovo(idDoCampo: string) {
  requestAnimationFrame(() => document.getElementById(idDoCampo)?.focus());
}

/** Bloco com id `campo-<campo>` para o painel de verificação poder levar o foco até ele. */
function Secao({
  campo,
  titulo,
  dica,
  children,
}: {
  campo: string;
  titulo: string;
  dica?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={`campo-${campo}`}
      tabIndex={-1}
      aria-labelledby={`titulo-${campo}`}
      className="flex flex-col gap-3"
    >
      <div>
        <h3 id={`titulo-${campo}`} className="text-texto font-bold">
          {titulo}
        </h3>
        {dica ? <p className="text-texto-meta text-tinta-suave">{dica}</p> : null}
      </div>
      {children}
      <ComentarioDoCampo campo={campo} />
    </section>
  );
}

function BotoesItem({
  rotulo,
  onSubir,
  onDescer,
  onRemover,
}: {
  rotulo: string;
  onSubir: () => void;
  onDescer: () => void;
  onRemover: () => void;
}) {
  return (
    <div className="flex gap-1">
      <IconButton rotulo={`Subir ${rotulo}`} icone={<ArrowUp size={18} />} onClick={onSubir} />
      <IconButton rotulo={`Descer ${rotulo}`} icone={<ArrowDown size={18} />} onClick={onDescer} />
      <Button
        variante="discreto"
        className="px-3 text-atrasado-texto"
        aria-label={`Remover ${rotulo}`}
        onClick={onRemover}
      >
        Remover
      </Button>
    </div>
  );
}

export function TabDadosInstitucionais({ draft, onChange, projectLabel }: TabProps) {
  const set = (campo: keyof PlanDraft) => (e: { target: { value: string } }) =>
    onChange(
      campo === 'start_date'
        ? // Fase 2A (Bloco B): os meses das atividades acompanham o início da vigência.
          {
            ...draft,
            start_date: e.target.value,
            activities: normalizarCronograma(draft.activities, e.target.value, draft.end_date),
          }
        : { ...draft, [campo]: e.target.value },
    );
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <p className="text-texto-pequeno font-semibold">Projeto guarda-chuva</p>
        <p className="mt-1 rounded-controle bg-gelo px-3 py-2 text-texto-pequeno">{projectLabel}</p>
      </div>
      <TextField
        id="campo-call_notice"
        label="Edital"
        hint="Exemplo: Edital PIBIC 15/2026"
        value={draft.call_notice}
        onChange={set('call_notice')}
      />
      <ComentarioDoCampo campo="call_notice" />
      <SelectField
        id="campo-grant_modality"
        label="Modalidade da bolsa"
        value={draft.grant_modality}
        onChange={set('grant_modality')}
      >
        <option value="">Escolha a modalidade</option>
        {MODALIDADES.map((m) => (
          <option key={m} value={m}>
            {ROTULO_MODALIDADE[m]}
          </option>
        ))}
      </SelectField>
      <ComentarioDoCampo campo="grant_modality" />
      <TextField
        id="campo-grant_type"
        label="Observação sobre a bolsa (opcional)"
        hint="Exemplo: PIBIC/CNPq, edital 15/2026"
        value={draft.grant_type}
        onChange={set('grant_type')}
      />
      <ComentarioDoCampo campo="grant_type" />
      <div className="sm:col-span-2">
        <TextField
          id="campo-knowledge_area"
          label="Grande área"
          hint="Exemplo: Engenharias"
          value={draft.knowledge_area}
          onChange={set('knowledge_area')}
        />
        <ComentarioDoCampo campo="knowledge_area" />
      </div>
      <TextField
        id="campo-start_date"
        label="Início da vigência"
        type="date"
        value={draft.start_date}
        onChange={set('start_date')}
      />
      <ComentarioDoCampo campo="start_date" />
      <TextField
        id="campo-end_date"
        label="Fim da vigência"
        type="date"
        value={draft.end_date}
        onChange={set('end_date')}
        hint="Até 48 meses depois do início."
      />
      <ComentarioDoCampo campo="end_date" />
    </div>
  );
}

export function TabFundamentacao({ draft, onChange }: TabProps) {
  const set = (campo: keyof PlanDraft) => (e: { target: { value: string } }) =>
    onChange({ ...draft, [campo]: e.target.value });
  return (
    <div className="flex flex-col gap-5">
      <TextField
        id="campo-title"
        label="Título do plano"
        hint="Pelo menos 10 caracteres. Diga o que será feito, sem siglas."
        value={draft.title}
        onChange={set('title')}
      />
      <ComentarioDoCampo campo="title" />
      <TextAreaField
        id="campo-summary"
        label="Resumo"
        hint="Em poucas frases: o problema, o que você vai fazer e o resultado esperado."
        value={draft.summary}
        onChange={set('summary')}
        rows={5}
      />
      <ComentarioDoCampo campo="summary" />
      <TextAreaField
        id="campo-introduction"
        label="Introdução"
        hint="Contexto do tema e o que já se sabe sobre ele."
        value={draft.introduction}
        onChange={set('introduction')}
        rows={6}
      />
      <ComentarioDoCampo campo="introduction" />
      <TextAreaField
        id="campo-justification"
        label="Justificativa"
        hint="Por que este trabalho é importante agora."
        value={draft.justification}
        onChange={set('justification')}
        rows={5}
      />
      <ComentarioDoCampo campo="justification" />
    </div>
  );
}

export function TabEscopo({ draft, onChange }: TabProps) {
  const lista = (tipo: ObjectiveType) => draft.objectives.filter((o) => o.type === tipo);
  const adicionar = (tipo: ObjectiveType) => {
    const id = novoId();
    onChange({
      ...draft,
      objectives: [
        ...draft.objectives,
        { id, type: tipo, description: '', position: proximaPosicao(draft.objectives) },
      ],
    });
    focarNovo(`obj-${id}`);
  };
  const mover = (id: string, delta: -1 | 1) => {
    const alvo = draft.objectives.find((o) => o.id === id);
    if (!alvo) return;
    const doTipo = lista(alvo.type);
    const movidos = moverItem(doTipo, id, delta);
    const outros = draft.objectives.filter((o) => o.type !== alvo.type);
    const ordenados =
      alvo.type === 'SPECIFIC_OBJECTIVE' ? [...movidos, ...outros] : [...outros, ...movidos];
    onChange({ ...draft, objectives: renumerar(ordenados) });
  };

  const bloco = (
    tipo: ObjectiveType,
    campo: string,
    titulo: string,
    dica: string,
    rotuloItem: string,
  ) => (
    <Secao campo={campo} titulo={titulo} dica={dica}>
      {lista(tipo).length === 0 ? (
        <p className="text-texto-pequeno text-tinta-suave">Nenhum item ainda.</p>
      ) : null}
      <ol className="flex flex-col gap-3">
        {lista(tipo).map((o, i) => (
          <li
            key={o.id}
            className="flex flex-col gap-2 rounded-controle border border-linha p-3 sm:flex-row sm:items-start"
          >
            <div className="flex-1">
              <TextAreaField
                id={`obj-${o.id}`}
                label={`${rotuloItem} ${i + 1}`}
                rows={2}
                value={o.description}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    objectives: atualizarItem(draft.objectives, o.id, {
                      description: e.target.value,
                    }),
                  })
                }
              />
            </div>
            <BotoesItem
              rotulo={`${rotuloItem.toLowerCase()} ${i + 1}`}
              onSubir={() => mover(o.id, -1)}
              onDescer={() => mover(o.id, 1)}
              onRemover={() =>
                onChange({
                  ...draft,
                  objectives: removerItem(draft.objectives, o.id),
                  steps: draft.steps.map((s) =>
                    s.objective_id === o.id ? { ...s, objective_id: null } : s,
                  ),
                })
              }
            />
          </li>
        ))}
      </ol>
      <Button
        variante="secundario"
        className="self-start"
        icone={<Plus size={16} />}
        onClick={() => adicionar(tipo)}
      >
        Adicionar {rotuloItem.toLowerCase()}
      </Button>
    </Secao>
  );

  return (
    <div className="flex flex-col gap-8">
      <TextAreaField
        id="campo-general_objective"
        label="Objetivo geral"
        hint="Uma frase que resume o que o plano quer alcançar. Comece com um verbo no infinitivo."
        rows={3}
        value={draft.general_objective}
        onChange={(e) => onChange({ ...draft, general_objective: e.target.value })}
      />
      <ComentarioDoCampo campo="general_objective" />
      {bloco(
        'SPECIFIC_OBJECTIVE',
        'objectives',
        'Objetivos específicos',
        'Passos concretos para chegar ao objetivo geral. Comece cada um com um verbo no infinitivo.',
        'Objetivo',
      )}
      {bloco(
        'EXPECTED_RESULT',
        'expected_results',
        'Resultados esperados',
        'O que existirá no fim: um protótipo, um artigo, um conjunto de dados…',
        'Resultado',
      )}
    </div>
  );
}

export function TabMetodologia({ draft, onChange }: TabProps) {
  const especificos = draft.objectives.filter((o) => o.type === 'SPECIFIC_OBJECTIVE');
  return (
    <Secao
      campo="steps"
      titulo="Etapas da metodologia"
      dica="Cada etapa explica como um objetivo específico será alcançado."
    >
      {draft.steps.length === 0 ? (
        <p className="text-texto-pequeno text-tinta-suave">Nenhuma etapa ainda.</p>
      ) : null}
      <ol className="flex flex-col gap-3">
        {draft.steps.map((s, i) => (
          <li key={s.id} className="flex flex-col gap-3 rounded-controle border border-linha p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="text-texto-pequeno font-bold">Etapa {i + 1}</p>
              <BotoesItem
                rotulo={`etapa ${i + 1}`}
                onSubir={() => onChange({ ...draft, steps: moverItem(draft.steps, s.id, -1) })}
                onDescer={() => onChange({ ...draft, steps: moverItem(draft.steps, s.id, 1) })}
                onRemover={() =>
                  onChange({
                    ...draft,
                    steps: removerItem(draft.steps, s.id),
                    activities: draft.activities.map((a) =>
                      a.step_id === s.id ? { ...a, step_id: null } : a,
                    ),
                  })
                }
              />
            </div>
            <TextField
              id={`etapa-titulo-${s.id}`}
              label="Título da etapa"
              value={s.title}
              onChange={(e) =>
                onChange({
                  ...draft,
                  steps: atualizarItem(draft.steps, s.id, { title: e.target.value }),
                })
              }
            />
            <TextAreaField
              id={`etapa-desc-${s.id}`}
              label="Como será feita"
              rows={3}
              value={s.description}
              onChange={(e) =>
                onChange({
                  ...draft,
                  steps: atualizarItem(draft.steps, s.id, { description: e.target.value }),
                })
              }
            />
            <SelectField
              id={`etapa-obj-${s.id}`}
              label="Objetivo específico atendido"
              value={s.objective_id ?? ''}
              onChange={(e) =>
                onChange({
                  ...draft,
                  steps: atualizarItem(draft.steps, s.id, { objective_id: e.target.value || null }),
                })
              }
            >
              <option value="">Nenhum</option>
              {especificos.map((o, j) => (
                <option key={o.id} value={o.id}>
                  {j + 1}. {o.description.slice(0, 80) || 'Objetivo sem texto'}
                </option>
              ))}
            </SelectField>
          </li>
        ))}
      </ol>
      <Button
        variante="secundario"
        icone={<Plus size={16} />}
        className="self-start"
        onClick={() => {
          const id = novoId();
          onChange({
            ...draft,
            steps: [
              ...draft.steps,
              {
                id,
                objective_id: null,
                title: '',
                description: '',
                position: proximaPosicao(draft.steps),
              },
            ],
          });
          focarNovo(`etapa-titulo-${id}`);
        }}
      >
        Adicionar etapa
      </Button>
    </Secao>
  );
}

export function TabCronograma({ draft, onChange, equipe = [] }: TabProps) {
  // Fase 2A (Bloco B): a grade de meses continua e o Gantt fica na aba ao lado.
  const [visao, setVisao] = useState<'grade' | 'gantt'>('grade');
  return (
    <Secao
      campo="activities"
      titulo="Atividades do cronograma"
      dica={
        visao === 'grade'
          ? 'Clique e arraste na grade para marcar os meses de cada atividade, ou use os campos de mês.'
          : 'Monte etapas dentro de etapas, ligue atividades que dependem de outras e ajuste as datas na linha do tempo.'
      }
    >
      <Tabs
        rotulo="Visão do cronograma"
        idBase="visao-cronograma"
        abas={[
          { id: 'grade', rotulo: 'Grade' },
          { id: 'gantt', rotulo: 'Gantt' },
        ]}
        ativa={visao}
        onMudar={(v) => setVisao(v as 'grade' | 'gantt')}
      >
        <div className="pt-4">
          {visao === 'grade' ? (
            <GradeDoCronograma draft={draft} onChange={onChange} equipe={equipe} />
          ) : (
            <GanttCronograma
              atividades={draft.activities}
              dependencias={draft.dependencies}
              inicioVigencia={draft.start_date}
              fimVigencia={draft.end_date}
              hoje={hojeIsoLocal(new Date())}
              etapas={draft.steps}
              onChange={(activities, dependencies) =>
                onChange({ ...draft, activities, dependencies })
              }
            />
          )}
        </div>
      </Tabs>
    </Secao>
  );
}

function GradeDoCronograma({
  draft,
  onChange,
  equipe = [],
}: Pick<TabProps, 'draft' | 'onChange' | 'equipe'>) {
  const meses = mesesDaVigencia(draft.start_date, draft.end_date);
  const total = meses.length;
  // Plano com dois ou mais encarregados: cada atividade pode ter os seus.
  const compartilhado = equipe.length > 1;
  // Mudou o mês pela grade ou pelos campos: as datas passam a vir dos meses.
  const atualizar = (atividade: ActivityDraft) => {
    const anterior = draft.activities.find((a) => a.id === atividade.id);
    const mudouMes =
      anterior &&
      (anterior.start_month !== atividade.start_month ||
        anterior.end_month !== atividade.end_month);
    const base = mudouMes ? { ...atividade, start_date: null, end_date: null } : atividade;
    onChange({
      ...draft,
      activities: normalizarCronograma(
        atualizarItem(draft.activities, atividade.id, base),
        draft.start_date,
        draft.end_date,
      ),
    });
  };
  const alternarResponsavel = (atividade: ActivityDraft, userId: string) => {
    const atuais = atividade.assignee_ids ?? [];
    const proximos = atuais.includes(userId)
      ? atuais.filter((x) => x !== userId)
      : [...atuais, userId];
    atualizar({ ...atividade, assignee_ids: proximos });
  };

  return (
    <div className="flex flex-col gap-4">
      <ScheduleGrid meses={meses} atividades={draft.activities} onChange={atualizar} />
      <ol className="flex flex-col gap-3">
        {draft.activities.map((a, i) => (
          <li key={a.id} className="flex flex-col gap-3 rounded-controle border border-linha p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="text-texto-pequeno font-bold">Atividade {i + 1}</p>
              <BotoesItem
                rotulo={`atividade ${i + 1}`}
                onSubir={() =>
                  onChange({ ...draft, activities: moverItem(draft.activities, a.id, -1) })
                }
                onDescer={() =>
                  onChange({ ...draft, activities: moverItem(draft.activities, a.id, 1) })
                }
                onRemover={() => {
                  const r = excluirComFilhas(draft.activities, draft.dependencies, a.id);
                  onChange({ ...draft, activities: r.atividades, dependencies: r.dependencias });
                }}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                id={`ativ-titulo-${a.id}`}
                label="Título"
                value={a.title}
                onChange={(e) => atualizar({ ...a, title: e.target.value })}
              />
              <SelectField
                id={`ativ-cat-${a.id}`}
                label="Categoria"
                value={a.category}
                onChange={(e) => atualizar({ ...a, category: e.target.value as ActivityCategory })}
              >
                {(Object.keys(CATEGORIA_LABEL) as ActivityCategory[]).map((c) => (
                  <option key={c} value={c}>
                    {CATEGORIA_LABEL[c]}
                  </option>
                ))}
              </SelectField>
              <SelectField
                id={`ativ-etapa-${a.id}`}
                label="Etapa da metodologia"
                value={a.step_id ?? ''}
                onChange={(e) => atualizar({ ...a, step_id: e.target.value || null })}
              >
                <option value="">Nenhuma</option>
                {draft.steps.map((s, j) => (
                  <option key={s.id} value={s.id}>
                    {j + 1}. {s.title || 'Etapa sem título'}
                  </option>
                ))}
              </SelectField>
              <div className="grid grid-cols-2 gap-3">
                <MesSelect
                  id={`ativ-ini-${a.id}`}
                  label="Mês de início"
                  valor={a.start_month}
                  total={Math.max(total, a.end_month)}
                  meses={meses}
                  onChange={(m) =>
                    atualizar({ ...a, start_month: m, end_month: Math.max(m, a.end_month) })
                  }
                />
                <MesSelect
                  id={`ativ-fim-${a.id}`}
                  label="Mês de fim"
                  valor={a.end_month}
                  total={Math.max(total, a.end_month)}
                  meses={meses}
                  onChange={(m) =>
                    atualizar({ ...a, end_month: m, start_month: Math.min(m, a.start_month) })
                  }
                />
              </div>
            </div>
            {compartilhado ? (
              <fieldset className="rounded-controle border border-linha bg-gelo p-3">
                <legend className="px-1 text-texto-meta font-medium text-tinta-suave">
                  Responsáveis por esta atividade (vazio = toda a equipe)
                </legend>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  {equipe.map((m) => (
                    <Checkbox
                      key={m.user_id}
                      id={`ativ-resp-${a.id}-${m.user_id}`}
                      label={m.full_name}
                      checked={(a.assignee_ids ?? []).includes(m.user_id)}
                      onChange={() => alternarResponsavel(a, m.user_id)}
                    />
                  ))}
                </div>
              </fieldset>
            ) : null}
          </li>
        ))}
      </ol>
      <Button
        variante="secundario"
        icone={<Plus size={16} />}
        className="self-start"
        onClick={() => {
          const id = novoId();
          onChange({
            ...draft,
            activities: normalizarCronograma(
              [
                ...draft.activities,
                {
                  id,
                  step_id: null,
                  title: '',
                  category: 'METHODOLOGY',
                  start_month: 1,
                  end_month: 1,
                  position: proximaPosicao(draft.activities),
                  parent_id: null,
                  level: 'MACRO',
                  start_date: null,
                  end_date: null,
                  is_milestone: false,
                  responsible_id: null,
                },
              ],
              draft.start_date,
              draft.end_date,
            ),
          });
          focarNovo(`ativ-titulo-${id}`);
        }}
      >
        Adicionar atividade
      </Button>
    </div>
  );
}

function MesSelect({
  id,
  label,
  valor,
  total,
  meses,
  onChange,
}: {
  id: string;
  label: string;
  valor: number;
  total: number;
  meses: { numero: number; rotulo: string }[];
  onChange: (m: number) => void;
}) {
  const opcoes = Array.from({ length: Math.max(total, 1) }, (_, i) => i + 1);
  return (
    <SelectField
      id={id}
      label={label}
      value={valor}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {opcoes.map((n) => (
        <option key={n} value={n}>
          Mês {n}
          {meses[n - 1] ? ` (${meses[n - 1]?.rotulo})` : ''}
        </option>
      ))}
    </SelectField>
  );
}

export function TabReferencias({ draft, onChange }: TabProps) {
  return (
    <Secao
      campo="references"
      titulo="Referências"
      dica="Uma referência por item, no formato que o edital pede (ex.: ABNT)."
    >
      {draft.references.length === 0 ? (
        <p className="text-texto-pequeno text-tinta-suave">Nenhuma referência ainda.</p>
      ) : null}
      <ol className="flex flex-col gap-3">
        {draft.references.map((r, i) => (
          <li
            key={r.id}
            className="flex flex-col gap-2 rounded-controle border border-linha p-3 sm:flex-row sm:items-start"
          >
            <div className="flex-1">
              <TextAreaField
                id={`ref-${r.id}`}
                label={`Referência ${i + 1}`}
                rows={2}
                value={r.citation}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    references: atualizarItem(draft.references, r.id, { citation: e.target.value }),
                  })
                }
              />
            </div>
            <BotoesItem
              rotulo={`referência ${i + 1}`}
              onSubir={() =>
                onChange({ ...draft, references: moverItem(draft.references, r.id, -1) })
              }
              onDescer={() =>
                onChange({ ...draft, references: moverItem(draft.references, r.id, 1) })
              }
              onRemover={() =>
                onChange({ ...draft, references: removerItem(draft.references, r.id) })
              }
            />
          </li>
        ))}
      </ol>
      <Button
        variante="secundario"
        icone={<Plus size={16} />}
        className="self-start"
        onClick={() => {
          const id = novoId();
          onChange({
            ...draft,
            references: [
              ...draft.references,
              { id, citation: '', position: proximaPosicao(draft.references) },
            ],
          });
          focarNovo(`ref-${id}`);
        }}
      >
        Adicionar referência
      </Button>
    </Secao>
  );
}
