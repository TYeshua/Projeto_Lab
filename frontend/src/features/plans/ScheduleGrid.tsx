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
  /** "touch": um toque sem arrastar não muda nada (só o deslize entre meses vale). */
  toque: boolean;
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
      const soToque = arraste.toque && arraste.ancora === arraste.atual;
      if (atividade && !soToque) {
        onChange(aplicarArraste(atividade, arraste.ancora, arraste.atual, total));
      }
      setArraste(null);
    };
    // Rolagem vertical do navegador (touch-pan-y) ou perda do ponteiro: desiste sem gravar.
    const cancelar = () => setArraste(null);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', cancelar);
    return () => {
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', cancelar);
    };
  }, [arraste, atividades, onChange, total]);

  if (total === 0) {
    return (
      <p className="text-texto-pequeno text-tinta-suave">
        Preencha o início e o fim da vigência (aba 1) para ver a grade de meses.
      </p>
    );
  }

  return (
    <div
      className="overflow-x-auto rounded-controle border border-linha"
      data-testid="grade-cronograma"
      role="region"
      aria-label="Grade visual do cronograma; os meses de cada atividade estão nos campos abaixo"
      tabIndex={0}
    >
      <div aria-hidden="true" className="min-w-max select-none">
        <div className="flex border-b border-linha bg-gelo text-texto-meta font-semibold text-tinta-suave">
          <div className="sticky left-0 w-44 shrink-0 bg-gelo px-2 py-2">Atividade</div>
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
            <div key={a.id} className="flex border-b border-linha last:border-b-0">
              <div className="sticky left-0 w-44 shrink-0 truncate bg-gelo-superficie px-2 py-2 text-texto-pequeno">
                {a.title || 'Sem título'}
              </div>
              {meses.map((m) => {
                const ativo = m.numero >= inicio && m.numero <= fim;
                return (
                  <div
                    key={m.numero}
                    className={`h-9 w-11 shrink-0 border-l border-linha ${readOnly ? '' : 'cursor-pointer touch-pan-y'} ${
                      ativo
                        ? m.numero > total
                          ? 'bg-atrasado-solido'
                          : 'bg-petroleo'
                        : 'bg-gelo-superficie hover:bg-petroleo-tint'
                    }`}
                    onPointerDown={(e) => {
                      if (readOnly) return;
                      e.preventDefault();
                      // No toque o ponteiro fica preso à primeira célula; soltar permite arrastar.
                      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      setArraste({
                        id: a.id,
                        ancora: m.numero,
                        atual: m.numero,
                        toque: e.pointerType === 'touch',
                      });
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
