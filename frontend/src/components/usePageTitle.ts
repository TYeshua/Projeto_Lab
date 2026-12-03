import { useEffect } from 'react';
import { APP_NAME } from '../lib/marca';

/** Título da aba por página (WCAG 2.4.2): "Fila de revisão · lab-manager". */
export function usePageTitle(titulo: string | null | undefined) {
  useEffect(() => {
    document.title = titulo ? `${titulo} · ${APP_NAME}` : APP_NAME;
  }, [titulo]);
}
