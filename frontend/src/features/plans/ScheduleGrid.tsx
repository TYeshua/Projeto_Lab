import { useEffect, useState } from 'react';
import { aplicarArraste, type MesDaVigencia } from './cronograma';
import type { ActivityDraft } from './planTypes';

interface Props {
  meses: MesDaVigencia[];
  atividades: ActivityDraft[];
  onChange: (atividade: ActivityDraft) => void;
  readOnly?: boolean;
}

interface Arraste {
  id: string;
  ancora: number;
  atual: number;
}

/**
 * Grade visual do cronograma: clicar e arrastar numa linha define início e fim.
 * É só visual (aria-hidden); a alternativa acessível são os campos de mês de cada atividade.
 */
export function ScheduleGrid({ meses, atividades, onChange, readOnly = false }: Props) {
  const [arraste, setArraste] = useState<Arraste | null>(null);
  const total = meses.length;

  useEffect(() => {
    if (!arraste) return;
    const soltar = () => {
      const atividade = atividades.find((a) => a.id === arraste.id);
      if (atividade) onChange(aplicarArraste(atividade, arraste.ancora, arraste.atual, total));
      setArraste(null);
    };
    window.addEventListener('pointerup', soltar);
    return () => window.removeEventListener('pointerup', soltar);
  }, [arraste, atividades, onChange, total]);

  if (total === 0) {
    return (
      <p className="text-sm text-muted">
        Preencha o início e o fim da vigência (aba 1) para ver a grade de meses.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-line" data-testid="grade-cronograma">
      <div aria-hidden="true" className="min-w-max select-none">
        <div className="flex border-b border-line bg-paper text-xs font-semibold text-muted">
          <div className="sticky left-0 w-44 shrink-0 bg-paper px-2 py-2">Atividade</div>
          {meses.map((m) => (
            <div key={m.numero} className="w-11 shrink-0 py-2 text-center">
              {m.rotulo}
            </div>
          ))}
        </div>
        {atividades.map((a) => {
          const emArraste = arraste?.id === a.id;
          const inicio = emArraste ? Math.min(arraste.ancora, arraste.atual) : a.start_month;
          const fim = emArraste ? Math.max(arraste.ancora, arraste.atual) : a.end_month;
          return (
            <div key={a.id} className="flex border-b border-line last:border-b-0">
              <div className="sticky left-0 w-44 shrink-0 truncate bg-white px-2 py-2 text-sm">
                {a.title || 'Sem título'}
              </div>
              {meses.map((m) => {
                const ativo = m.numero >= inicio && m.numero <= fim;
                return (
                  <div
                    key={m.numero}
                    className={`h-9 w-11 shrink-0 border-l border-line/60 ${readOnly ? '' : 'cursor-pointer'} ${
                      ativo
                        ? m.numero > total
                          ? 'bg-late'
                          : 'bg-accent'
                        : 'bg-white hover:bg-accent-soft/60'
                    }`}
                    onPointerDown={(e) => {
                      if (readOnly) return;
                      e.preventDefault();
                      setArraste({ id: a.id, ancora: m.numero, atual: m.numero });
                    }}
                    onPointerEnter={() => {
                      if (arraste?.id === a.id) setArraste({ ...arraste, atual: m.numero });
                    }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
