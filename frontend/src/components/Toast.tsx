import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { IconButton } from './Button';
import { ToastContexto } from './contextos';
import { CheckCircle, X } from './icones';

interface ItemToast {
  id: number;
  texto: string;
}

export const DURACAO_TOAST_MS = 6000;

/**
 * Avisos curtos e não críticos ("Link copiado"), num aria-live="polite" sempre presente,
 * saindo em 6 s, com botão Fechar. Fica acima da barra inferior no celular.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<ItemToast[]>([]);
  const proximo = useRef(1);

  const fechar = useCallback((id: number) => {
    setItens((atual) => atual.filter((t) => t.id !== id));
  }, []);

  const mostrar = useCallback(
    (texto: string) => {
      const id = proximo.current++;
      setItens((atual) => [...atual.slice(-2), { id, texto }]);
      window.setTimeout(() => fechar(id), DURACAO_TOAST_MS);
    },
    [fechar],
  );

  const valor = useMemo(() => ({ mostrar }), [mostrar]);

  return (
    <ToastContexto.Provider value={valor}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:right-6 lg:bottom-6 lg:left-auto lg:items-end"
      >
        {itens.map((t) => (
          <div
            key={t.id}
            role="status"
            className="animacao-toast pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-painel border border-linha bg-gelo-superficie py-1 pr-1 pl-4 text-texto-pequeno text-tinta shadow-flutuante"
          >
            <CheckCircle size={20} aria-hidden="true" className="shrink-0 text-petroleo-link" />
            <span className="flex-1">{t.texto}</span>
            <IconButton
              rotulo="Fechar aviso"
              icone={<X size={16} />}
              onClick={() => fechar(t.id)}
            />
          </div>
        ))}
      </div>
    </ToastContexto.Provider>
  );
}
