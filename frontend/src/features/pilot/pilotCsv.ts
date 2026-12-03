import { academicLevelLabel } from '../../lib/academicLevel';
import type { PilotLevelGroup, PilotResearcherGroup } from '../../types/engine';

export const UTF8_BOM = '\uFEFF';

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[;"\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Monta CSV com BOM UTF-8 e separador `;` para abrir corretamente no Excel em português.
 */
export function buildPilotCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>,
): string {
  const lines = [
    headers.map(escapeCsvCell).join(';'),
    ...rows.map((row) => row.map(escapeCsvCell).join(';')),
  ];
  return `${UTF8_BOM}${lines.join('\r\n')}`;
}

export function buildTsvTable(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>,
): string {
  return [
    headers.join('\t'),
    ...rows.map((row) =>
      row.map((v) => (v === null || v === undefined ? '—' : String(v))).join('\t'),
    ),
  ].join('\n');
}

function formatNumberPt(value: number | null, suffix = ''): string {
  if (value === null || value === undefined) return '—';
  return `${String(value).replace('.', ',')}${suffix}`;
}

export const LEVEL_TABLE_HEADERS = [
  'Nível',
  'Esperados',
  'No prazo',
  'Entregues no prazo (%)',
  'Tempo preenchimento mediana (s)',
  'Tempo revisão mediana (h)',
  'Pendentes > 72h',
  'Planos criados',
  'Rascunhos parados ≥ 7d',
] as const;

export function levelRowsForExport(groups: readonly PilotLevelGroup[]): string[][] {
  return groups.map((g) => [
    academicLevelLabel(g.nivel),
    String(g.esperados),
    String(g.no_prazo),
    formatNumberPt(g.entregues_no_prazo_pct, '%'),
    formatNumberPt(g.tempo_preenchimento_mediana_s),
    formatNumberPt(g.tempo_revisao_mediana_h),
    String(g.pendentes_72h),
    String(g.planos_criados),
    String(g.planos_parados_7d),
  ]);
}

export const RESEARCHER_TABLE_HEADERS = [
  'Pesquisador(a)',
  'Nível',
  'Esperados',
  'No prazo',
  'Entregues no prazo (%)',
  'Tempo preenchimento mediana (s)',
  'Tempo revisão mediana (h)',
  'Pendentes > 72h',
] as const;

export function researcherRowsForExport(groups: readonly PilotResearcherGroup[]): string[][] {
  return groups.map((g) => [
    g.pesquisador_nome,
    academicLevelLabel(g.nivel),
    String(g.esperados),
    String(g.no_prazo),
    formatNumberPt(g.entregues_no_prazo_pct, '%'),
    formatNumberPt(g.tempo_preenchimento_mediana_s),
    formatNumberPt(g.tempo_revisao_mediana_h),
    String(g.pendentes_72h),
  ]);
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
