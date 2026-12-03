import { createContext, useContext } from 'react';

/** Verdadeiro para administradores da plataforma: só eles veem o detalhe técnico dos erros. */
export const PodeVerDetalhesTecnicos = createContext(false);

export interface ContextoToast {
  mostrar: (texto: string) => void;
}

export const ToastContexto = createContext<ContextoToast>({ mostrar: () => undefined });

/** Mostra um aviso curto e não crítico ("Link copiado"). */
export function useToast() {
  return useContext(ToastContexto);
}
