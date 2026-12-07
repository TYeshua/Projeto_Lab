// Regras do perfil (Fase 2A, A1 e A3). Espelham os gatilhos do banco
// (enforce_profile_private_rules e enforce_profile_curricula_rules): a tela avisa antes de
// enviar, e o banco continua sendo quem decide.

import type { CurriculumKind } from '../types/domain';

export type { CurriculumKind };

export const CURRICULUM_KINDS: readonly CurriculumKind[] = [
  'LATTES',
  'ORCID',
  'VITAE',
  'GOOGLE_SCHOLAR',
  'RESEARCHGATE',
  'OTHER',
] as const;

export const CURRICULUM_KIND_LABEL: Record<CurriculumKind, string> = {
  LATTES: 'Lattes',
  ORCID: 'ORCID',
  VITAE: 'Currículo Vitae',
  GOOGLE_SCHOLAR: 'Google Acadêmico',
  RESEARCHGATE: 'ResearchGate',
  OTHER: 'Outro',
};

export const MAX_CURRICULOS = 10;
export const MAX_PDF_BYTES = 5 * 1024 * 1024;

const ORCID_ID = /^(?:https?:\/\/(?:www\.)?orcid\.org\/)?(\d{4}-\d{4}-\d{4}-\d{3}[\dXx])\/?$/;

/** Dígito verificador do ORCID (ISO 7064 11,2). */
export function orcidChecksumOk(id: string): boolean {
  const digitos = id.replace(/-/g, '');
  if (!/^\d{15}[\dX]$/.test(digitos)) return false;
  let total = 0;
  for (let i = 0; i < 15; i += 1) total = (total + Number(digitos[i])) * 2;
  const resultado = (12 - (total % 11)) % 11;
  return digitos[15] === (resultado === 10 ? 'X' : String(resultado));
}

export type ResultadoLink = { ok: true; url: string } | { ok: false; erro: string };

/** Valida e normaliza o link de um currículo, com as mesmas mensagens do banco. */
export function validarLinkCurriculo(kind: CurriculumKind, bruto: string): ResultadoLink {
  const url = bruto.trim();
  if (!url) return { ok: false, erro: 'Informe o link.' };
  if (url.length > 500) return { ok: false, erro: 'O link pode ter no máximo 500 caracteres.' };
  if (kind === 'LATTES') {
    if (/^https?:\/\/lattes\.cnpq\.br\/\S+$/.test(url)) return { ok: true, url };
    // Outros endereços do CNPq com o número do currículo (16 dígitos), como
    // busca-cv-lattes.cnpq.br/curriculo/<número>: vira o endereço oficial do Lattes.
    const numero = /^https?:\/\/(?:[a-z0-9-]+\.)*cnpq\.br\/\S*?(\d{16})(?!\d)/i.exec(url)?.[1];
    return numero
      ? { ok: true, url: `http://lattes.cnpq.br/${numero}` }
      : {
          ok: false,
          erro: 'O link do Lattes deve começar com http://lattes.cnpq.br/ ou https://lattes.cnpq.br/ (ou ser um link do CNPq com o número do currículo).',
        };
  }
  if (kind === 'ORCID') {
    const id = ORCID_ID.exec(url)?.[1]?.toUpperCase();
    if (!id) return { ok: false, erro: 'O ORCID deve ter o formato 0000-0000-0000-000X.' };
    if (!orcidChecksumOk(id)) {
      return {
        ok: false,
        erro: 'O ORCID informado não confere com o dígito verificador. Confira os números.',
      };
    }
    return { ok: true, url: `https://orcid.org/${id}` };
  }
  return /^https:\/\/\S+$/.test(url)
    ? { ok: true, url }
    : { ok: false, erro: 'O link deve começar com https://.' };
}

export const ERRO_MATRICULA =
  'A matrícula deve ter de 3 a 30 caracteres: letras, números, ponto, hífen ou barra.';
export const ERRO_ORGAO = 'O órgão de vínculo deve ter de 2 a 120 caracteres.';

/** Matrícula opcional: vazia vale; senão 3 a 30 de letras, números, ponto, hífen e barra. */
export function matriculaValida(bruto: string): boolean {
  const v = bruto.trim();
  return v === '' || /^[A-Za-z0-9./-]{3,30}$/.test(v);
}

export function orgaoValido(bruto: string): boolean {
  const v = bruto.trim().replace(/\s+/g, ' ');
  return v === '' || (v.length >= 2 && v.length <= 120);
}

export function ehPdf(file: File): boolean {
  return file.type === 'application/pdf' || (!file.type && /\.pdf$/i.test(file.name));
}
