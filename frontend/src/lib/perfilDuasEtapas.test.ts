import { describe, expect, it } from 'vitest';
import { matriculaValida, orcidChecksumOk, orgaoValido, validarLinkCurriculo } from './curriculos';
import {
  agruparChave,
  codigoRecuperacaoValido,
  codigoTotpValido,
  decidirDuasEtapas,
  sessaoIncompleta,
  type SituacaoDuasEtapas,
} from './duasEtapas';
import { idDaSessao } from './sessaoIncompleta';

describe('Fase 2A — currículos e matrícula (A1, A3)', () => {
  it('T-FE-2A-A1: matrícula aceita letras, números, ponto, hífen e barra (3 a 30)', () => {
    expect(matriculaValida('')).toBe(true);
    expect(matriculaValida(' 2023.0001-AB/7 ')).toBe(true);
    expect(matriculaValida('ab')).toBe(false);
    expect(matriculaValida('2023 0001')).toBe(false);
    expect(matriculaValida('x'.repeat(31))).toBe(false);
    expect(orgaoValido('UFPA')).toBe(true);
    expect(orgaoValido('U')).toBe(false);
  });

  it('T-FE-2A-A3a: dígito verificador do ORCID (ISO 7064 11,2)', () => {
    expect(orcidChecksumOk('0000-0002-1825-0097')).toBe(true);
    expect(orcidChecksumOk('0000-0001-5109-3700')).toBe(true);
    expect(orcidChecksumOk('0000-0002-1694-233X')).toBe(true);
    expect(orcidChecksumOk('0000-0002-1825-0098')).toBe(false);
  });

  it('T-FE-2A-A3b: links validados e normalizados por tipo, com as mensagens do banco', () => {
    expect(validarLinkCurriculo('ORCID', '0000-0002-1694-233x')).toEqual({
      ok: true,
      url: 'https://orcid.org/0000-0002-1694-233X',
    });
    expect(validarLinkCurriculo('ORCID', 'https://orcid.org/0000-0002-1825-0098')).toEqual({
      ok: false,
      erro: 'O ORCID informado não confere com o dígito verificador. Confira os números.',
    });
    expect(validarLinkCurriculo('LATTES', 'http://lattes.cnpq.br/123').ok).toBe(true);
    expect(validarLinkCurriculo('LATTES', 'https://example.com/cv').ok).toBe(false);
    // Outros endereços do CNPq com o número do currículo viram o endereço oficial.
    expect(
      validarLinkCurriculo('LATTES', 'https://busca-cv-lattes.cnpq.br/curriculo/7788480032641561'),
    ).toEqual({ ok: true, url: 'http://lattes.cnpq.br/7788480032641561' });
    expect(validarLinkCurriculo('LATTES', 'https://cnpq.br.exemplo.com/7788480032641561').ok).toBe(
      false,
    );
    expect(validarLinkCurriculo('LATTES', 'https://falsocnpq.br/7788480032641561').ok).toBe(false);
    expect(validarLinkCurriculo('RESEARCHGATE', 'http://researchgate.net/x')).toEqual({
      ok: false,
      erro: 'O link deve começar com https://.',
    });
    expect(validarLinkCurriculo('GOOGLE_SCHOLAR', ' https://scholar.google.com/x ').ok).toBe(true);
  });
});

const base: SituacaoDuasEtapas = {
  aal: 'aal1',
  has_verified_factor: false,
  required: true,
  reasons: ['COORDENACAO'],
  grace_until: null,
  blocked: true,
  recovery_codes_left: 0,
};

describe('Fase 2A — verificação em duas etapas (A4)', () => {
  it('T-FE-2A-A4a: coordenação sem fator é obrigada a cadastrar', () => {
    expect(decidirDuasEtapas(base)).toEqual({ tipo: 'exigir-cadastro', motivos: ['COORDENACAO'] });
  });

  it('T-FE-2A-A4b: pesquisador (opcional), conta com fator e demonstração seguem', () => {
    expect(decidirDuasEtapas({ ...base, required: false, reasons: [] })).toEqual({
      tipo: 'seguir',
    });
    expect(decidirDuasEtapas({ ...base, has_verified_factor: true })).toEqual({ tipo: 'seguir' });
    expect(decidirDuasEtapas(null)).toEqual({ tipo: 'seguir' });
  });

  it('T-FE-2A-A4c: administração na carência é lembrada; depois, obrigada', () => {
    const admin = { ...base, reasons: ['ADMINISTRACAO' as const], blocked: false };
    const agora = new Date('2026-12-10T12:00:00Z');
    expect(decidirDuasEtapas({ ...admin, grace_until: '2026-12-24T12:00:00Z' }, agora)).toEqual({
      tipo: 'lembrar',
      ate: '2026-12-24T12:00:00Z',
    });
    expect(decidirDuasEtapas({ ...admin, grace_until: '2026-12-09T12:00:00Z' }, agora).tipo).toBe(
      'exigir-cadastro',
    );
  });

  it('T-FE-2A-A4d: sessão aal1 com fator verificado é incompleta', () => {
    const token = (aal?: string) =>
      `x.${btoa(JSON.stringify({ sub: 'u1', aal })).replace(/=+$/, '')}.y`;
    const verificado = [{ status: 'verified' }];
    expect(sessaoIncompleta({ access_token: token('aal1'), user: { factors: verificado } })).toBe(
      true,
    );
    expect(sessaoIncompleta({ access_token: token('aal2'), user: { factors: verificado } })).toBe(
      false,
    );
    expect(
      sessaoIncompleta({
        access_token: token('aal1'),
        user: { factors: [{ status: 'unverified' }] },
      }),
    ).toBe(false);
    expect(sessaoIncompleta({ access_token: token(), user: {} })).toBe(false);
    expect(sessaoIncompleta(null)).toBe(false);
  });

  it('T-FE-2B-H0a: sessão aal1 que o banco confirmou como confiável não pede o código', () => {
    const token = (aal: string, session_id?: string) =>
      `x.${btoa(JSON.stringify({ sub: 'u1', aal, session_id })).replace(/=+$/, '')}.y`;
    const verificado = [{ status: 'verified' }];
    const sessao = { access_token: token('aal1', 's1'), user: { factors: verificado } };
    expect(idDaSessao(sessao)).toBe('s1');
    expect(sessaoIncompleta(sessao, new Set(['s1']))).toBe(false);
    expect(sessaoIncompleta(sessao, new Set(['outra']))).toBe(true);
    expect(sessaoIncompleta(sessao)).toBe(true);
    // Sem session_id no token, a confiança não vale.
    const semId = { access_token: token('aal1'), user: { factors: verificado } };
    expect(sessaoIncompleta(semId, new Set(['undefined']))).toBe(true);
    expect(idDaSessao(null)).toBeNull();
  });

  it('T-FE-2A-A4e: formatos dos códigos', () => {
    expect(codigoTotpValido('123 456')).toBe(true);
    expect(codigoTotpValido('12345')).toBe(false);
    expect(codigoRecuperacaoValido('abcde-23456')).toBe(true);
    expect(codigoRecuperacaoValido('ABCDE-2345O')).toBe(false);
    expect(agruparChave('JBSWY3DPEHPK3PXP')).toBe('JBSW Y3DP EHPK 3PXP');
  });
});
