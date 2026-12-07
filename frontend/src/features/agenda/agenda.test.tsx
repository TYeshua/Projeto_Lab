import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgendaItemRow, PlanTeamMember } from '../../types/domain';
import { agruparContextosPorLab } from '../home/homeGrouping';
import {
  ehEncarregadoDoPlano,
  equipeDoPlano,
  rotuloEquipe,
  type LoadedPlan,
} from '../plans/planApi';
import { emptyDraft, type PlanMeta } from '../plans/planTypes';
import { PlanView } from '../plans/PlanView';
import { ReportForm } from '../reports/ReportForm';
import { diasDoCalendario, intervaloDoMes, montarArquivoIcs, rotuloMesAno } from './icsExport';

afterEach(cleanup);

function planoCompartilhado(): LoadedPlan {
  const meta: PlanMeta = {
    id: 'plan-1',
    project_id: 'proj-1',
    researcher_id: 'u-ana',
    status: 'APPROVED',
    updated_at: '2026-12-01T12:00:00Z',
    report_frequency: 'WEEKLY',
    due_weekday: 4,
    due_day_of_month: null,
    require_image: false,
    project: {
      id: 'proj-1',
      code: 'IND-01',
      title: 'Pesquisa com a Indústria',
      lab_id: 'lab-1',
      lab: { id: 'lab-1', name: 'Lab Petróleo', timezone: 'America/Belem' },
    },
    researcher: { full_name: 'Ana Costa', academic_level: 'MESTRADO' },
    co_members: [
      {
        user_id: 'u-bruno',
        user: { full_name: 'Bruno Lima', academic_level: 'IC' },
      },
    ],
  };

  const draft = {
    ...emptyDraft(),
    title: 'Simulação e bancada de escoamento',
    start_date: '2026-11-01',
    end_date: '2027-04-30',
    activities: [
      {
        id: 'act-1',
        step_id: null,
        title: 'Montagem da bancada experimental',
        category: 'METHODOLOGY' as const,
        start_month: 1,
        end_month: 3,
        position: 1,
        parent_id: null,
        level: 'MACRO' as const,
        start_date: null,
        end_date: null,
        is_milestone: false,
        responsible_id: null,
        assignee_ids: ['u-ana'],
      },
      {
        id: 'act-2',
        step_id: null,
        title: 'Calibração do modelo CFD',
        category: 'METHODOLOGY' as const,
        start_month: 1,
        end_month: 4,
        position: 2,
        parent_id: null,
        level: 'MACRO' as const,
        start_date: null,
        end_date: null,
        is_milestone: false,
        responsible_id: null,
        assignee_ids: ['u-bruno'],
      },
      {
        id: 'act-3',
        step_id: null,
        title: 'Relatório conjunto para a empresa',
        category: 'INSTITUTIONAL' as const,
        start_month: 2,
        end_month: 4,
        position: 3,
        parent_id: null,
        level: 'MACRO' as const,
        start_date: null,
        end_date: null,
        is_milestone: false,
        responsible_id: null,
      },
    ],
  };
  return { meta, draft };
}

describe('Agenda · utilitários de calendário e exportação .ics', () => {
  it('calcula intervalo e células completas do mês', () => {
    expect(rotuloMesAno(2026, 11)).toBe('Dezembro de 2026');
    expect(intervaloDoMes(2026, 11)).toEqual({ de: '2026-12-01', ate: '2026-12-31' });
    const dias = diasDoCalendario(2026, 11);
    expect(dias.length % 7).toBe(0);
    expect(dias.filter((d) => d.noMes)).toHaveLength(31);
  });

  it('gera arquivo .ics válido para reunião com horário e link', () => {
    const item: AgendaItemRow = {
      item_id: 'evt-1',
      item_type: 'EVENT',
      subtype: 'PRESENTATION',
      agenda_date: '2026-12-10',
      starts_at: '2026-12-10T17:00:00Z',
      ends_at: '2026-12-10T18:30:00Z',
      title: 'Apresentação de marco com a empresa',
      description: 'Levar gráficos comparativos',
      lab_id: 'lab-1',
      lab_name: 'Lab Petróleo',
      lab_timezone: 'America/Belem',
      project_id: 'proj-1',
      project_code: 'IND-01',
      project_title: 'Pesquisa com a Indústria',
      plan_id: null,
      status: null,
      priority: null,
      location: 'Sala 204',
      meeting_url: 'https://meet.example.org/ind-01',
      creator_name: 'Profa. Carla',
      can_manage: true,
      people: [
        { user_id: 'u-ana', full_name: 'Ana Costa' },
        { user_id: 'u-bruno', full_name: 'Bruno Lima' },
      ],
      link_to: null,
    };

    const ics = montarArquivoIcs(item);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Apresentação de marco com a empresa');
    expect(ics).toContain('DTSTART:20261210T170000Z');
    expect(ics).toContain('DTEND:20261210T183000Z');
    expect(ics).toContain('LOCATION:Sala 204');
    expect(ics).toContain('URL:https://meet.example.org/ind-01');
    // Fase 2A (IA-1): o evento leva só título, horário, local, chamada e laboratório.
    expect(ics).not.toContain('Ana Costa');
    expect(ics).not.toContain('Levar gráficos');
  });

  it('T-CX-A05: paridade com o feed assinado (mesmo VEVENT do arquivo de referência)', () => {
    const referencia = readFileSync(
      resolve(process.cwd(), '../supabase/functions/_shared/testdata/referencia.ics'),
      'utf8',
    ).replace(/\r?\n/g, '\r\n');
    const primeiroVevent = referencia.slice(
      referencia.indexOf('BEGIN:VEVENT'),
      referencia.indexOf('END:VEVENT') + 'END:VEVENT'.length,
    );
    const item: AgendaItemRow = {
      item_id: 'e1000000-0000-4000-8000-000000000001',
      item_type: 'EVENT',
      subtype: 'MEETING',
      agenda_date: '2026-12-06',
      starts_at: '2026-12-06T13:00:00Z',
      ends_at: '2026-12-06T13:30:00Z',
      title: 'Reunião de andamento, revisão; plano',
      description: 'Texto livre que não pode ir para o calendário',
      lab_id: 'lab',
      lab_name: 'Laboratório de Simulação de Poços',
      lab_timezone: 'America/Belem',
      project_id: 'p',
      project_code: 'PERF-02',
      project_title: 'Perfuração',
      plan_id: null,
      status: null,
      priority: null,
      location: 'Sala 204 — Bloco de Engenharia',
      meeting_url: 'https://meet.example.org/abc',
      creator_name: 'Coordenação',
      can_manage: false,
      people: [{ user_id: 'u', full_name: 'Outra Pessoa' }],
      link_to: null,
      updated_at: '2026-12-05T10:00:00Z',
      cancelled: false,
    };
    const ics = montarArquivoIcs(item, new Date('2026-12-06T12:00:00Z'));
    expect(ics).toContain(primeiroVevent);
  });

  it('gera evento de dia inteiro no .ics para demandas sem horário', () => {
    const item: AgendaItemRow = {
      item_id: 'dem-1',
      item_type: 'DEMAND',
      subtype: 'HIGH',
      agenda_date: '2026-12-15',
      starts_at: null,
      ends_at: null,
      title: 'Atualizar planilha de ensaios',
      description: null,
      lab_id: 'lab-1',
      lab_name: 'Lab Petróleo',
      lab_timezone: 'America/Belem',
      project_id: 'proj-1',
      project_code: 'IND-01',
      project_title: 'Pesquisa com a Indústria',
      plan_id: null,
      status: 'OPEN',
      priority: 'HIGH',
      location: null,
      meeting_url: null,
      creator_name: 'Profa. Carla',
      can_manage: false,
      people: [],
      link_to: null,
    };
    const ics = montarArquivoIcs(item);
    expect(ics).toContain('DTSTART;VALUE=DATE:20261215');
    expect(ics).toContain('DTEND;VALUE=DATE:20261216');
  });
});

describe('Planos compartilhados · equipe de 2+ encarregados e divisão de tarefas', () => {
  it('reconhece co-encarregado como dono na Home e formata nomes da equipe', () => {
    const plano = planoCompartilhado();
    expect(equipeDoPlano(plano.meta)).toHaveLength(2);
    expect(ehEncarregadoDoPlano(plano.meta, 'u-ana')).toBe(true);
    expect(ehEncarregadoDoPlano(plano.meta, 'u-bruno')).toBe(true);
    expect(ehEncarregadoDoPlano(plano.meta, 'u-outro')).toBe(false);
    expect(rotuloEquipe(plano.meta)).toBe('Ana Costa e Bruno Lima');

    const grupos = agruparContextosPorLab({
      userId: 'u-bruno',
      labs: [],
      memberships: [],
      planos: [plano],
      supervisedPlanIds: new Set(),
      mentees: [],
    });
    expect(grupos).toHaveLength(1);
    expect(grupos[0]?.meusPlanos.map((p) => p.meta.id)).toEqual(['plan-1']);
  });

  it('exibe a equipe encarregada e os responsáveis por atividade em PlanView', () => {
    const plano = planoCompartilhado();
    const equipe: PlanTeamMember[] = equipeDoPlano(plano.meta);
    render(
      <PlanView
        draft={plano.draft}
        projectLabel="IND-01 · Pesquisa com a Indústria"
        equipe={equipe}
      />,
    );
    expect(screen.getByText('Equipe encarregada')).toBeInTheDocument();
    expect(screen.getByText('Ana Costa · Bruno Lima')).toBeInTheDocument();
    expect(screen.getByText('Responsáveis')).toBeInTheDocument();
    expect(screen.getByText('Ana Costa')).toBeInTheDocument();
    expect(screen.getByText('Bruno Lima')).toBeInTheDocument();
    expect(screen.getByText('Toda a equipe')).toBeInTheDocument();
  });

  it('mostra o responsável de cada atividade no formulário de relatório compartilhado', () => {
    const plano = planoCompartilhado();
    const equipe = equipeDoPlano(plano.meta);
    render(
      <ReportForm
        planId={plano.meta.id}
        slotId="slot-1"
        planStartDate="2026-11-01"
        periodStart="2026-12-01"
        periodEnd="2026-12-07"
        dueDate="2026-12-08"
        requireImage={false}
        scheduleActivities={plano.draft.activities}
        equipe={equipe}
        onSubmitReport={vi.fn(async () => undefined)}
      />,
    );
    expect(screen.getByText('Responsável: Ana Costa')).toBeInTheDocument();
    expect(screen.getByText('Responsável: Bruno Lima')).toBeInTheDocument();
    expect(screen.getByText('Responsável: Toda a equipe')).toBeInTheDocument();
  });
});
