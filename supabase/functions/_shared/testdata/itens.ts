// Itens de referência do teste de paridade ICS (servidor × navegador).
import type { ItemIcs } from '../ics.ts';

export const AGORA_REFERENCIA = new Date('2026-12-06T12:00:00Z');

export const ITENS_REFERENCIA: ItemIcs[] = [
  {
    item_id: 'e1000000-0000-4000-8000-000000000001',
    item_type: 'EVENT',
    agenda_date: '2026-12-06',
    starts_at: '2026-12-06T13:00:00Z',
    ends_at: '2026-12-06T13:30:00Z',
    title: 'Reunião de andamento, revisão; plano',
    lab_name: 'Laboratório de Simulação de Poços',
    project_code: 'PERF-02',
    location: 'Sala 204 — Bloco de Engenharia',
    meeting_url: 'https://meet.example.org/abc',
    updated_at: '2026-12-05T10:00:00Z',
    cancelled: false,
  },
  {
    item_id: 'e2000000-0000-4000-8000-000000000002',
    item_type: 'REPORT_SLOT',
    agenda_date: '2026-12-10',
    starts_at: null,
    ends_at: null,
    title: 'Relatório: Simulador didático de perfuração',
    lab_name: 'Laboratório de Simulação de Poços',
    project_code: null,
    location: null,
    meeting_url: null,
    updated_at: null,
    cancelled: false,
  },
  {
    item_id: 'e1000000-0000-4000-8000-000000000003',
    item_type: 'EVENT',
    agenda_date: '2026-12-07',
    starts_at: '2026-12-07T17:00:00Z',
    ends_at: '2026-12-07T18:00:00Z',
    title: 'Seminário cancelado',
    lab_name: 'Laboratório de Simulação de Poços',
    project_code: null,
    location: null,
    meeting_url: null,
    updated_at: '2026-12-05T11:00:00Z',
    cancelled: true,
  },
];
