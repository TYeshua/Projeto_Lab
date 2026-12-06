import { describe, expect, it } from 'vitest';
import {
  faixaDeAlerta,
  formatarReais,
  lerReais,
  mesesDeBolsa,
  mesesRestantes,
  totalPrevisto,
} from './bolsas';

describe('Fase 2A — bolsas (Bloco E)', () => {
  it('T-FE-2A-E1: meses de bolsa com paridade com scholarship_months do banco', () => {
    expect(mesesDeBolsa('2026-03-01', '2027-02-28')).toBe(12);
    expect(mesesDeBolsa('2026-03-15', '2026-03-20')).toBe(1);
    expect(mesesDeBolsa('2026-03-15', '2026-03-01')).toBe(0);
    expect(mesesDeBolsa('2026-12-31', '2027-01-01')).toBe(2);
  });

  it('T-FE-2A-E2: meses restantes contam o mês corrente e zeram depois do fim', () => {
    expect(mesesRestantes('2026-03-01', '2027-02-28', '2026-12-06')).toBe(3);
    expect(mesesRestantes('2027-03-01', '2027-08-31', '2026-12-06')).toBe(6);
    expect(mesesRestantes('2025-03-01', '2026-02-28', '2026-12-06')).toBe(0);
  });

  it('T-FE-2A-E3: total previsto e valores em reais', () => {
    expect(totalPrevisto(70000, '2026-03-01', '2027-02-28')).toBe(840000);
    expect(formatarReais(70000).replace(/\s/g, ' ')).toBe('R$ 700,00');
    expect(formatarReais(null)).toBe('—');
    expect(lerReais('700')).toBe(70000);
    expect(lerReais('2.100,50')).toBe(210050);
    expect(lerReais('R$ 3100,5')).toBe(310050);
    expect(lerReais('7,999')).toBeNull();
    expect(lerReais('0')).toBeNull();
    expect(lerReais('100.000,01')).toBeNull();
  });

  it('T-FE-2A-E4: faixas de alerta de 90, 60 e 30 dias', () => {
    expect(faixaDeAlerta(18)).toBe(30);
    expect(faixaDeAlerta(45)).toBe(60);
    expect(faixaDeAlerta(90)).toBe(90);
    expect(faixaDeAlerta(91)).toBeNull();
    expect(faixaDeAlerta(-1)).toBeNull();
  });
});
