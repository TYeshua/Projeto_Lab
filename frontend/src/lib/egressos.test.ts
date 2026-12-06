import { describe, expect, it } from 'vitest';
import {
  anosDeSaida,
  egressosParaCsv,
  filtrarEgressos,
  rotuloDoMotivo,
  type Egresso,
} from './egressos';

const base: Egresso = {
  membership_id: 'm1',
  profile_id: 'p1',
  full_name: 'Beatriz Nunes Tavares',
  academic_level: 'MESTRADO',
  avatar_updated_at: null,
  project_id: 'proj-1',
  project_code: 'PERF-02',
  project_title: 'Perfuração direcional',
  role: 'RESEARCHER',
  joined_at: '2024-03-04T13:00:00Z',
  left_at: '2026-08-29',
  left_reason: 'CONCLUSAO',
  left_notes: null,
  mentor_names: ['Rafael Tavares Monteiro'],
  plan_titles: ['Modelo de torque e arraste'],
  plans_completed: 1,
  validated_reports: 41,
  last_validated_at: '2026-08-22T19:40:00Z',
  previous_exits: 0,
  contact_email: null,
};

const lista: Egresso[] = [
  base,
  {
    ...base,
    membership_id: 'm2',
    full_name: 'Diego Farias',
    project_id: 'proj-2',
    left_at: '2025-02-13',
    left_reason: 'DESLIGAMENTO',
  },
  { ...base, membership_id: 'm3', full_name: 'Élisa Rocha', left_reason: null },
];

describe('Fase 2A — banco de egressos (Bloco F)', () => {
  it('T-FE-2A-F1: filtros por nome, ano, motivo e projeto', () => {
    const sem = { busca: '', ano: '', motivo: '' as const, projeto: '' };
    expect(filtrarEgressos(lista, sem)).toHaveLength(3);
    expect(filtrarEgressos(lista, { ...sem, busca: 'élisa' }).map((e) => e.membership_id)).toEqual([
      'm3',
    ]);
    expect(filtrarEgressos(lista, { ...sem, ano: '2025' }).map((e) => e.membership_id)).toEqual([
      'm2',
    ]);
    expect(filtrarEgressos(lista, { ...sem, motivo: 'CONCLUSAO' })).toHaveLength(1);
    expect(filtrarEgressos(lista, { ...sem, projeto: 'proj-2' })).toHaveLength(1);
    expect(anosDeSaida(lista)).toEqual(['2026', '2025']);
    expect(rotuloDoMotivo(null)).toBe('Não informado');
  });

  it('T-FE-2A-F2: CSV com ponto e vírgula, BOM, aspas e sem fórmulas de planilha', () => {
    const csv = egressosParaCsv([
      { ...base, left_notes: 'Defendeu; segue no "doutorado"', full_name: '=HYPERLINK("x")' },
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const [cabecalho, linha] = csv.slice(1).split('\r\n');
    expect(cabecalho?.split(';')[0]).toBe('Nome');
    expect(linha).toContain(`"'=HYPERLINK(""x"")"`);
    expect(linha).toContain('"Defendeu; segue no ""doutorado"""');
    expect(linha).toContain(';Conclusão;');
    expect(linha).toContain(';2026-08-29;');
  });
});
