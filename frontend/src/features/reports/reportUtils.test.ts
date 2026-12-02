import { describe, expect, it } from 'vitest';
import { enviadoComAtraso } from './reportUtils';

// Fuso de Belém (UTC-3) fixado só neste arquivo: o Node relê TZ quando a variável muda.
process.env.TZ = 'America/Belem';

describe('Auditoria 1B — atraso calculado no fuso local (A6)', () => {
  it('envio às 22h30 de Belém no dia do prazo não é atraso, mesmo já sendo o dia seguinte em UTC', () => {
    const submittedAt = '2026-09-05T01:30:00+00:00'; // 04/09 22:30 em Belém
    expect(enviadoComAtraso(submittedAt, '2026-09-04')).toBe(false);
  });

  it('envio à 0h30 do dia seguinte em Belém é atraso', () => {
    const submittedAt = '2026-09-05T03:30:00+00:00'; // 05/09 00:30 em Belém
    expect(enviadoComAtraso(submittedAt, '2026-09-04')).toBe(true);
  });

  it('sem data de envio ou com data inválida não marca atraso', () => {
    expect(enviadoComAtraso(null, '2026-09-04')).toBe(false);
    expect(enviadoComAtraso('não é data', '2026-09-04')).toBe(false);
  });
});
