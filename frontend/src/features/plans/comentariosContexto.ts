import { createContext } from 'react';
import type { FieldComment } from '../../types/domain';

/** Comentários da revisão por campo do plano (o editor fornece; os campos leem). */
export interface ComentariosDoPlano {
  porCampo: Map<string, FieldComment[]>;
  onResolver?: (id: string, resolved: boolean) => void;
}

export const ComentariosContexto = createContext<ComentariosDoPlano | null>(null);
