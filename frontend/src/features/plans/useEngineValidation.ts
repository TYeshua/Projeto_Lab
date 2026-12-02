import { useEffect, useState, useSyncExternalStore } from 'react';
import { engineClient, type EngineClient } from '../../lib/engineClient';
import { isEngineError } from '../../types/engine';
import type { PlanDraft, ValidationResult } from './planTypes';

export type ValidationState =
  | { kind: 'carregando' }
  | { kind: 'pronto'; result: ValidationResult }
  | { kind: 'erro'; message: string };

/** Roda engine.validar_plano no Web Worker sempre que o rascunho muda (com atraso de 600 ms). */
export function useEngineValidation(
  draft: PlanDraft,
  engine: EngineClient = engineClient,
  delay = 600,
) {
  const engineStatus = useSyncExternalStore(
    (cb) => engine.subscribe(cb),
    () => engine.status,
  );
  const [estado, setEstado] = useState<ValidationState>({ kind: 'carregando' });

  useEffect(() => {
    let ativo = true;
    const timer = setTimeout(() => {
      engine
        .call('validar_plano', draft as unknown as Record<string, unknown>)
        .then((res) => {
          if (!ativo) return;
          if (isEngineError(res)) setEstado({ kind: 'erro', message: res.erro.mensagem });
          else setEstado({ kind: 'pronto', result: res });
        })
        .catch((err: unknown) => {
          if (ativo)
            setEstado({ kind: 'erro', message: err instanceof Error ? err.message : String(err) });
        });
    }, delay);
    return () => {
      ativo = false;
      clearTimeout(timer);
    };
  }, [draft, engine, delay]);

  return { estado, engineStatus };
}
