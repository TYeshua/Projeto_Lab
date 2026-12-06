import { describe, expect, it } from 'vitest';
import {
  dataCurta,
  emOrdemDeArvore,
  entradaDoMotor,
  formatarPontos,
  mesesDaVigencia,
  resumirAtividades,
  type AtividadeDoRelatorio,
  type DadosDoRelatorioGeral,
} from './relatorioGeral';
import { textoCss } from '../features/relatorioGeral/impressao';

function atividade(parcial: Partial<AtividadeDoRelatorio> & { id: string }): AtividadeDoRelatorio {
  return {
    parent_id: null,
    title: parcial.id,
    level: 'MACRO',
    start_month: 1,
    end_month: 2,
    start_date: null,
    end_date: null,
    is_milestone: false,
    position: 0,
    progresso_validado: 0,
    ...parcial,
  };
}

function dados(atividades: AtividadeDoRelatorio[], ate = '2026-12-02'): DadosDoRelatorioGeral {
  return {
    gerado_em: '2026-12-02T12:00:00Z',
    ate,
    fuso: 'America/Belem',
    plano: {
      id: 'p',
      title: 'Plano',
      status: 'APPROVED',
      start_date: '2026-08-10',
      end_date: '2027-07-30',
      general_objective: null,
      grant_modality: 'IC_PIBIC',
      report_frequency: 'WEEKLY',
      versao_atual: 1,
      projeto: { code: 'PERF', title: 'Perfuração', lab: 'LASP' },
      pesquisador: { full_name: 'Ana', academic_level: 'IC' },
    },
    orientadores: [],
    contagem: { prazos_vencidos: 0, validados: 0, pendentes: 0, em_ajuste: 0, sem_envio: 0 },
    atividades,
    bolsa: null,
    silencio_dias: -3,
    pct_fora: 0,
    relatorios: [],
  };
}

describe('T-UI-2A-D · relatório geral', () => {
  it('conta só as folhas: pai com filhas não entra em concluídas nem em atrasadas', () => {
    const r = resumirAtividades(
      dados([
        atividade({ id: 'pai', end_date: '2026-10-31', progresso_validado: 50 }),
        atividade({ id: 'f1', parent_id: 'pai', end_date: '2026-09-30', progresso_validado: 100 }),
        atividade({ id: 'f2', parent_id: 'pai', end_date: '2026-10-31', progresso_validado: 0 }),
        atividade({ id: 'outra', end_date: '2027-01-31', progresso_validado: 10 }),
      ]),
    );
    expect(r.total).toBe(3);
    expect(r.concluidas).toBe(1);
    expect(r.atrasadas.map((a) => a.id)).toEqual(['f2']);
  });

  it('sem data, o fim da atividade é o último dia do mês final da vigência', () => {
    // Vigência começa em agosto: mês 3 termina em 31/10.
    const r = resumirAtividades(
      dados([atividade({ id: 'a', end_month: 3, progresso_validado: 40 })], '2026-11-01'),
    );
    expect(r.atrasadas).toHaveLength(1);
    const ainda = resumirAtividades(
      dados([atividade({ id: 'a', end_month: 3, progresso_validado: 40 })], '2026-10-31'),
    );
    expect(ainda.atrasadas).toHaveLength(0);
  });

  it('marcos cumpridos: marco com 100% validado', () => {
    const r = resumirAtividades(
      dados([
        atividade({ id: 'm1', is_milestone: true, progresso_validado: 100 }),
        atividade({ id: 'm2', is_milestone: true, progresso_validado: 60 }),
      ]),
    );
    expect(r.marcos).toBe(2);
    expect(r.marcosCumpridos.map((a) => a.id)).toEqual(['m1']);
  });

  it('meses da vigência contam meses de calendário', () => {
    expect(mesesDaVigencia('2026-08-10', '2027-07-30')).toBe(12);
    expect(mesesDaVigencia('2026-09-15', '2026-09-20')).toBe(1);
    expect(mesesDaVigencia(null, '2027-07-30')).toBeNull();
    expect(mesesDaVigencia('2027-01-01', '2026-01-01')).toBeNull();
  });

  it('entrada do motor: leva id e parent_id, limita a data final à vigência e o silêncio a zero', () => {
    const e = entradaDoMotor(
      dados([atividade({ id: 'a', end_month: 14, progresso_validado: 30 })], '2027-09-01'),
    );
    expect(e).toMatchObject({
      inicio: '2026-08-10',
      hoje: '2027-07-30',
      total_meses: 12,
      silencio: 0,
      atividades: [{ id: 'a', parent_id: null, end_month: 12, progresso_validado: 30 }],
    });
    expect(entradaDoMotor(dados([]))).toBeNull();
  });

  it('ordem da árvore: pai antes das filhas, irmãs pela posição', () => {
    const ordem = emOrdemDeArvore([
      atividade({ id: 'b', position: 2 }),
      atividade({ id: 'a2', parent_id: 'a', position: 1 }),
      atividade({ id: 'a', position: 1 }),
      atividade({ id: 'a1', parent_id: 'a', position: 0 }),
      atividade({ id: 'orfa', parent_id: 'sumiu', position: 3 }),
    ]);
    expect(ordem.map((o) => `${o.atividade.id}:${o.profundidade}`)).toEqual([
      'a:0',
      'a1:1',
      'a2:1',
      'b:0',
      'orfa:0',
    ]);
  });

  it('formata desvio e data curta', () => {
    expect(formatarPontos(4)).toBe('+4,0 p.p.');
    expect(formatarPontos(-12.5)).toBe('−12,5 p.p.');
    expect(formatarPontos(0)).toBe('0,0 p.p.');
    expect(dataCurta('2026-09-01')).toBe('01/09/2026');
    expect(dataCurta(null)).toBe('—');
  });

  it('cabeçalho da impressão: aspas e barras do título não quebram o CSS', () => {
    expect(textoCss('Plano "A" \\ B\nC')).toBe('Plano \\"A\\" \\\\ B C');
  });
});
