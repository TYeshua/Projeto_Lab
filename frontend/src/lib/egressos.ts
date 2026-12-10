// Banco de egressos (Fase 2A, Bloco F): motivos de saída, filtros e exportação CSV.

export type LeftReason = 'CONCLUSAO' | 'DESLIGAMENTO' | 'TRANSFERENCIA' | 'OUTRO';

export const MOTIVOS: readonly LeftReason[] = [
  'CONCLUSAO',
  'DESLIGAMENTO',
  'TRANSFERENCIA',
  'OUTRO',
] as const;

export const ROTULO_MOTIVO_SAIDA: Record<LeftReason, string> = {
  CONCLUSAO: 'Conclusão',
  DESLIGAMENTO: 'Desligamento',
  TRANSFERENCIA: 'Transferência',
  OUTRO: 'Outro',
};

export function rotuloDoMotivo(motivo: LeftReason | null | undefined): string {
  return motivo ? ROTULO_MOTIVO_SAIDA[motivo] : 'Não informado';
}

/** Linha de public.lab_alumni. */
export interface Egresso {
  membership_id: string;
  profile_id: string;
  full_name: string;
  academic_level: string | null;
  avatar_updated_at: string | null;
  project_id: string;
  project_code: string;
  project_title: string;
  role: 'RESEARCHER' | 'REVIEWER' | 'COLLABORATOR';
  joined_at: string;
  left_at: string;
  left_reason: LeftReason | null;
  left_notes: string | null;
  mentor_names: string[];
  plan_titles: string[];
  plans_completed: number;
  validated_reports: number;
  last_validated_at: string | null;
  previous_exits: number;
  contact_email: string | null;
}

export interface FiltrosEgressos {
  busca: string;
  ano: string;
  motivo: LeftReason | '';
  projeto: string;
}

export function filtrarEgressos(lista: Egresso[], f: FiltrosEgressos): Egresso[] {
  const q = f.busca.trim().toLocaleLowerCase('pt-BR');
  return lista.filter(
    (e) =>
      (!q || e.full_name.toLocaleLowerCase('pt-BR').includes(q)) &&
      (!f.ano || e.left_at.startsWith(f.ano)) &&
      (!f.motivo || e.left_reason === f.motivo) &&
      (!f.projeto || e.project_id === f.projeto),
  );
}

/** Anos de saída presentes na lista, do mais recente ao mais antigo. */
export function anosDeSaida(lista: Egresso[]): string[] {
  return [...new Set(lista.map((e) => e.left_at.slice(0, 4)))].sort().reverse();
}

function celula(valor: string | number | null | undefined): string {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  // Planilhas executam células que começam com =, +, - ou @: o apóstrofo neutraliza.
  const seguro = /^[=+\-@]/.test(texto) ? `'${texto}` : texto;
  return /[";\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

const BOM = String.fromCharCode(0xfeff);

/**
 * CSV com ponto e vírgula (o separador que o Excel em português espera) e BOM, para os
 * acentos abrirem certo.
 */
export function egressosParaCsv(lista: Egresso[]): string {
  const cabecalho = [
    'Nome',
    'Nível',
    'Projeto',
    'Planos',
    'Entrada',
    'Saída',
    'Motivo',
    'Observação',
    'Orientação',
    'Planos concluídos',
    'Relatórios validados',
    'Último relatório validado',
    'Contato',
  ];
  const linhas = lista.map((e) =>
    [
      e.full_name,
      e.academic_level,
      `${e.project_code} ${e.project_title}`,
      e.plan_titles.join(' | '),
      e.joined_at.slice(0, 10),
      e.left_at,
      rotuloDoMotivo(e.left_reason),
      e.left_notes,
      e.mentor_names.join(', '),
      e.plans_completed,
      e.validated_reports,
      e.last_validated_at ? e.last_validated_at.slice(0, 10) : '',
      e.contact_email,
    ]
      .map(celula)
      .join(';'),
  );
  return `${BOM}${[cabecalho.join(';'), ...linhas].join('\r\n')}\r\n`;
}
