import { PLAN_FIELD_KEYS, type PlanDraft, type PlanFields } from './planTypes';

type ChildKey = 'objectives' | 'steps' | 'activities' | 'dependencies' | 'references';
/** Ordem de gravação: cada lista depende das anteriores (apagar segue a ordem inversa). */
export const CHILD_KEYS: ChildKey[] = [
  'objectives',
  'steps',
  'activities',
  'dependencies',
  'references',
];

export interface PlanDiff {
  fields: Partial<PlanFields>;
  upserts: { [K in ChildKey]: PlanDraft[K] };
  deletes: { [K in ChildKey]: string[] };
}

function mudou(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

/** Calcula o que precisa ir ao servidor para transformar `salvo` em `atual`. */
export function computePlanDiff(salvo: PlanDraft, atual: PlanDraft): PlanDiff {
  const fields: Partial<PlanFields> = {};
  for (const key of PLAN_FIELD_KEYS) {
    if (salvo[key] !== atual[key]) fields[key] = atual[key];
  }

  const upserts = {
    objectives: [],
    steps: [],
    activities: [],
    dependencies: [],
    references: [],
  } as unknown as PlanDiff['upserts'];
  const deletes: PlanDiff['deletes'] = {
    objectives: [],
    steps: [],
    activities: [],
    dependencies: [],
    references: [],
  };

  for (const key of CHILD_KEYS) {
    const antes = new Map((salvo[key] as { id: string }[]).map((item) => [item.id, item]));
    const depois = atual[key] as { id: string }[];
    const idsDepois = new Set(depois.map((item) => item.id));
    for (const item of depois) {
      const anterior = antes.get(item.id);
      if (!anterior || mudou(anterior, item)) {
        (upserts[key] as { id: string }[]).push(item);
      }
    }
    for (const id of antes.keys()) {
      if (!idsDepois.has(id)) deletes[key].push(id);
    }
  }

  return { fields, upserts, deletes };
}

export function isEmptyDiff(diff: PlanDiff): boolean {
  return (
    Object.keys(diff.fields).length === 0 &&
    CHILD_KEYS.every((k) => diff.upserts[k].length === 0 && diff.deletes[k].length === 0)
  );
}
