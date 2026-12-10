import { describe, expect, it } from 'vitest';
import {
  decidirConsentimento,
  dominioDoRetorno,
  enderecoDoConector,
  retornoSeguro,
} from './assistente';
import type { SituacaoDuasEtapas } from './duasEtapas';

const base: SituacaoDuasEtapas = {
  aal: 'aal1',
  has_verified_factor: false,
  required: false,
  reasons: [],
  grace_until: null,
  blocked: false,
  recovery_codes_left: 0,
};

describe('IA-2 · regras do conector', () => {
  it('endereço do conector aponta para a função mcp', () => {
    expect(enderecoDoConector('https://abc.supabase.co/')).toBe(
      'https://abc.supabase.co/functions/v1/mcp',
    );
  });

  it('bolsista sem 2FA autoriza com a senha', () => {
    expect(decidirConsentimento(base)).toEqual({ tipo: 'pode' });
  });

  it('quem tem fator verificado precisa confirmar o código (aal2)', () => {
    expect(decidirConsentimento({ ...base, has_verified_factor: true })).toEqual({
      tipo: 'confirmar-codigo',
    });
    expect(decidirConsentimento({ ...base, has_verified_factor: true, aal: 'aal2' })).toEqual({
      tipo: 'pode',
    });
  });

  it('sessão aceita por aparelho confiável também confirma o código (H0)', () => {
    expect(
      decidirConsentimento({
        ...base,
        has_verified_factor: true,
        aal: 'aal2',
        code_verified: false,
        trusted_device: true,
      }),
    ).toEqual({ tipo: 'confirmar-codigo' });
    expect(
      decidirConsentimento({
        ...base,
        has_verified_factor: true,
        aal: 'aal2',
        code_verified: true,
        trusted_device: false,
      }),
    ).toEqual({ tipo: 'pode' });
  });

  it('coordenação sem 2FA precisa ativar antes, mesmo no prazo de carência', () => {
    expect(
      decidirConsentimento({
        ...base,
        required: true,
        reasons: ['COORDENACAO'],
        grace_until: '2099-01-01T00:00:00Z',
      }),
    ).toEqual({ tipo: 'ativar-2fa' });
    expect(
      decidirConsentimento({ ...base, required: true, has_verified_factor: true, aal: 'aal2' }),
    ).toEqual({ tipo: 'pode' });
  });

  it('só volta ao assistente por https (ou localhost)', () => {
    expect(retornoSeguro('https://claude.ai/api/mcp/auth_callback?code=x')).toBe(true);
    expect(retornoSeguro('http://localhost:6274/callback')).toBe(true);
    expect(retornoSeguro('http://exemplo.com/cb')).toBe(false);
    expect(retornoSeguro('javascript:alert(1)')).toBe(false);
    expect(dominioDoRetorno('https://chatgpt.com/connector_platform_oauth_redirect')).toBe(
      'chatgpt.com',
    );
  });
});
