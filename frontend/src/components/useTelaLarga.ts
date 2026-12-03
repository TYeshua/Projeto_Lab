import { useSyncExternalStore } from 'react';

const CONSULTA = '(min-width: 64rem)';

/** Verdadeiro a partir de 1024 px (o mesmo ponto da barra lateral). */
export function useTelaLarga(): boolean {
  return useSyncExternalStore(
    (aviso) => {
      const mq = window.matchMedia?.(CONSULTA);
      mq?.addEventListener('change', aviso);
      return () => mq?.removeEventListener('change', aviso);
    },
    () => window.matchMedia?.(CONSULTA).matches ?? true,
    () => true,
  );
}
