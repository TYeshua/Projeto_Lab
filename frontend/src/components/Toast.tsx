import { lazy, Suspense, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { ToastContexto } from './contextos';
import { useClasseDeTela } from './useClasseDeTela';

export interface ItemToast {
  id: number;
  texto: string;
}

export const DURACAO_TOAST_MS = 6000;

// A pilha (com o deslizar e o pavio) só é baixada no primeiro aviso: /entrar não paga por ela.
const PilhaDeAvisos = lazy(() => import('./PilhaDeAvisos'));

/**
 * Avisos curtos e não críticos ("Link copiado"), num aria-live="polite" sempre presente,
 * saindo em 6 s, com botão Fechar. Fica acima da barra inferior no celular.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const classe = useClasseDeTela();
  const [itens, setItens] = useState<ItemToast[]>([]);
  const proximo = useRef(1);

  const fechar = useCallback((id: number) => {
    setItens((atual) => atual.filter((t) => t.id !== id));
  }, []);

  const mostrar = useCallback((texto: string) => {
    const id = proximo.current++;
    setItens((atual) => [...atual.slice(-2), { id, texto }]);
  }, []);

  const valor = useMemo(() => ({ mostrar }), [mostrar]);

  return (
    <ToastContexto.Provider value={valor}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className={`pointer-events-none fixed z-[60] flex flex-col ${
          classe === 'compacta'
            ? // Acima da barra inferior, centralizado.
              'inset-x-0 bottom-[calc(5rem+var(--sa-base))] items-center px-4'
            : // Canto inferior direito, dentro das áreas seguras.
              'right-[calc(1.5rem+var(--sa-direita))] bottom-[calc(1.5rem+var(--sa-base))] items-end'
        }`}
      >
        {itens.length > 0 ? (
          <Suspense fallback={null}>
            <PilhaDeAvisos itens={itens} onFechar={fechar} />
          </Suspense>
        ) : null}
      </div>
    </ToastContexto.Provider>
  );
}
