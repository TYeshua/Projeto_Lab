import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Data } from '../components/Data';
import {
  dataIsoNoFuso,
  deslocamentoUtc,
  diasDesde,
  formatarData,
  formatarDataHora,
  formatarDuracao,
  formatarNumero,
  formatarPercentual,
  formatarPeriodo,
  formatarPeriodoFalado,
  formatarRelativo,
  formatarTamanho,
  hojeNoFuso,
  nomeDoFuso,
} from './formatos';

const AGORA = new Date('2026-12-02T10:30:00-03:00');

describe('T-UI-06 · lib/formatos.ts', () => {
  it('datas: sem ano no ano corrente, com ano em outro ano', () => {
    expect(formatarData('2026-11-12', { agora: AGORA })).toBe('12 nov.');
    expect(formatarData('2027-01-04', { agora: AGORA })).toBe('4 jan. 2027');
    expect(formatarData('2025-12-31', { agora: AGORA })).toBe('31 dez. 2025');
    expect(formatarData(null)).toBe('—');
  });

  it('instantes usam o fuso do laboratório, não a data UTC', () => {
    // 22h de 2 dez. em Belém = 01h de 3 dez. em UTC.
    const envio = '2026-12-03T01:00:00+00:00';
    expect(formatarData(envio, { agora: AGORA, timeZone: 'America/Belem' })).toBe('2 dez.');
    expect(dataIsoNoFuso(envio, 'America/Belem')).toBe('2026-12-02');
    expect(formatarDataHora(envio, { agora: AGORA, timeZone: 'America/Belem' })).toBe(
      '2 dez., 22:00',
    );
    expect(hojeNoFuso(new Date('2026-12-03T01:00:00Z'), 'America/Belem')).toBe('2026-12-02');
  });

  it('períodos', () => {
    expect(formatarPeriodo('2026-11-10', '2026-11-16', { agora: AGORA })).toBe('10–16 nov.');
    expect(formatarPeriodo('2026-11-30', '2026-12-06', { agora: AGORA })).toBe('30 nov.–6 dez.');
    expect(formatarPeriodo('2026-12-28', '2027-01-03', { agora: AGORA })).toBe(
      '28 dez. 2026–3 jan. 2027',
    );
    expect(formatarPeriodo('2027-02-01', '2027-02-07', { agora: AGORA })).toBe('1–7 fev. 2027');
    expect(formatarPeriodoFalado('2026-11-10', '2026-11-16')).toBe('10 a 16 de nov.');
    expect(formatarPeriodoFalado('2026-11-30', '2026-12-06')).toBe('30 de nov. a 6 de dez.');
  });

  it('datas relativas e dias desde', () => {
    expect(formatarRelativo('2026-12-02T10:29:40-03:00', AGORA)).toBe('agora');
    expect(formatarRelativo('2026-12-02T10:25:00-03:00', AGORA)).toBe('há 5 min');
    expect(formatarRelativo('2026-12-02T08:30:00-03:00', AGORA)).toBe('há 2 h');
    expect(formatarRelativo('2026-12-01T09:00:00-03:00', AGORA)).toBe('ontem');
    expect(formatarRelativo('2026-11-29T09:00:00-03:00', AGORA)).toBe('há 3 dias');
    expect(formatarRelativo('2026-12-04T11:00:00-03:00', AGORA)).toBe('em 2 dias');
    expect(diasDesde('2026-11-20T19:10:00-03:00', AGORA)).toBe(11);
  });

  it('duração', () => {
    expect(formatarDuracao(45)).toBe('45 s');
    expect(formatarDuracao(140)).toBe('2 min 20 s');
    expect(formatarDuracao(180)).toBe('3 min');
    expect(formatarDuracao(3900)).toBe('1 h 05 min');
    expect(formatarDuracao(null)).toBe('—');
  });

  it('números, percentuais e tamanhos em pt-BR', () => {
    expect(formatarNumero(1240)).toBe('1.240');
    expect(formatarNumero(742.81, 1)).toBe('742,8');
    expect(formatarPercentual(70)).toBe('70%');
    expect(formatarPercentual(72.5, 1)).toBe('72,5%');
    expect(formatarTamanho(850)).toBe('850 B');
    expect(formatarTamanho(94_617)).toBe('92,4 KB');
    expect(formatarTamanho(778_895_360)).toBe('742,8 MB');
  });

  it('nome do fuso', () => {
    expect(nomeDoFuso('America/Belem', AGORA)).toBe('Belém (UTC−3)');
    expect(nomeDoFuso('America/Manaus', AGORA)).toBe('Manaus (UTC−4)');
    expect(nomeDoFuso('America/Noronha', AGORA)).toBe('Noronha (UTC−2)');
    expect(deslocamentoUtc('UTC', AGORA)).toBe('UTC+0');
  });

  it('<Data> usa <time datetime> com a data completa no title', () => {
    render(
      <p>
        Enviado <Data valor="2026-11-29T09:00:00-03:00" formato="relativa" agora={AGORA} />
        {' · prazo '}
        <Data valor="2026-12-04" agora={AGORA} />
      </p>,
    );
    const relativa = screen.getByText('há 3 dias');
    expect(relativa.tagName).toBe('TIME');
    expect(relativa).toHaveAttribute('datetime', '2026-11-29T09:00:00-03:00');
    expect(relativa).toHaveAttribute('title', '29 de novembro de 2026');
    const prazo = screen.getByText('4 dez.');
    expect(prazo).toHaveAttribute('datetime', '2026-12-04');
  });
});
