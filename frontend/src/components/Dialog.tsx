import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconButton } from './Button';
import { focaveis, prenderTab } from './focaveis';
import { X } from './icones';
import { useClasseDeTela } from './useClasseDeTela';

export interface DialogProps {
  aberto: boolean;
  onFechar: () => void;
  titulo: string;
  descricao?: ReactNode;
  children?: ReactNode;
  /** Botões do rodapé (ação principal à direita). */
  rodape?: ReactNode;
  largura?: 'estreita' | 'media' | 'larga';
  /** No celular, sobe de baixo com alça (Sheet). */
  folha?: boolean;
  /** Na classe média, a folha entra pela direita com 360 px (decisão da revisão). */
  lateral?: boolean;
  /** Elemento que recebe o foco ao abrir (padrão: primeiro focável). */
  focoInicial?: () => HTMLElement | null;
}

const LARGURAS = { estreita: 'lg:max-w-md', media: 'lg:max-w-xl', larga: 'lg:max-w-3xl' };

/**
 * Diálogo com <dialog> nativo e showModal(): foco preso, Esc fecha, foco devolvido a quem
 * abriu e título ligado por aria-labelledby. Sem showModal (testes), cai para `open`.
 */
export function Dialog({
  aberto,
  onFechar,
  titulo,
  descricao,
  children,
  rodape,
  largura = 'media',
  folha = false,
  lateral = false,
  focoInicial,
}: DialogProps) {
  const classe = useClasseDeTela();
  const ref = useRef<HTMLDialogElement>(null);
  const anterior = useRef<HTMLElement | null>(null);
  const tituloId = useId();
  const descricaoId = useId();
  const onFecharRef = useRef(onFechar);
  useEffect(() => {
    onFecharRef.current = onFechar;
  }, [onFechar]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !aberto) return;
    anterior.current = document.activeElement as HTMLElement | null;
    if (typeof el.showModal === 'function') {
      if (!el.open) el.showModal();
    } else {
      el.setAttribute('open', '');
    }
    const alvo = focoInicial?.() ?? focaveis(el).find((f) => !f.dataset.fechar) ?? el;
    alvo.focus();
    const aoCancelar = (e: Event) => {
      e.preventDefault();
      onFecharRef.current();
    };
    el.addEventListener('cancel', aoCancelar);
    return () => {
      el.removeEventListener('cancel', aoCancelar);
      if (typeof el.close === 'function' && el.open) el.close();
      else el.removeAttribute('open');
      anterior.current?.focus?.();
    };
    // focoInicial é lido só ao abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  // Forma por classe de tamanho (Fase 1E, seção 6.5).
  const modo =
    classe === 'baixa'
      ? 'tela-cheia'
      : lateral && classe === 'media'
        ? 'lateral'
        : classe === 'compacta' || (folha && classe === 'media')
          ? 'folha'
          : 'centro';
  const forma = {
    // Celular deitado: tela cheia, cabeçalho fixo e conteúdo rolando, dentro das áreas seguras.
    'tela-cheia':
      'm-0 h-dvh max-h-dvh max-w-none rounded-none border-0 pt-[var(--sa-topo)] pr-[var(--sa-direita)] pl-[var(--sa-esquerda)] animacao-dialogo',
    lateral:
      'my-0 mr-0 ml-auto h-dvh max-h-dvh w-[calc(22.5rem+var(--sa-direita))] max-w-full rounded-none rounded-l-painel border-y-0 border-r-0 pr-[var(--sa-direita)] animacao-lateral',
    folha:
      'mx-0 mt-auto mb-0 max-h-[90dvh] max-w-none rounded-t-painel rounded-b-none border-x-0 border-b-0 pr-[var(--sa-direita)] pl-[var(--sa-esquerda)] animacao-folha',
    centro: `w-[calc(100%-2rem)] ${classe === 'media' ? 'max-w-[35rem]' : LARGURAS[largura]} animacao-dialogo`,
  }[modo];

  return (
    <dialog
      ref={ref}
      aria-labelledby={tituloId}
      aria-describedby={descricao ? descricaoId : undefined}
      aria-modal="true"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onFechar();
          return;
        }
        if (ref.current) prenderTab(e, ref.current);
      }}
      onClick={(e) => {
        // Clique no fundo (fora da caixa) fecha.
        if (e.target === ref.current) onFechar();
      }}
      className={`m-auto max-h-[85dvh] w-full overflow-hidden rounded-painel border border-linha bg-gelo-superficie p-0 text-tinta shadow-flutuante backdrop:bg-tinta/45 ${forma}`}
    >
      {aberto ? (
        <div
          className={`flex flex-col ${modo === 'tela-cheia' || modo === 'lateral' ? 'h-full' : 'max-h-[inherit]'}`}
        >
          {modo === 'folha' ? (
            <span
              aria-hidden="true"
              className="mx-auto mt-2 block h-1 w-10 rounded-pilula bg-linha-forte lg:hidden"
            />
          ) : null}
          <div className="flex items-start justify-between gap-3 border-b border-linha px-5 py-3.5">
            <div className="min-w-0 pt-2">
              <h2 id={tituloId} className="text-titulo-secao font-semibold text-tinta">
                {titulo}
              </h2>
              {descricao ? (
                <p id={descricaoId} className="mt-1 text-texto-pequeno text-tinta-suave">
                  {descricao}
                </p>
              ) : null}
            </div>
            <IconButton
              rotulo="Fechar"
              data-fechar="1"
              icone={<X size={20} />}
              onClick={onFechar}
              className="-mr-2"
            />
          </div>
          <div
            className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 ${
              rodape ? 'pb-4' : 'pb-[max(1rem,var(--sa-base))]'
            }`}
          >
            {children}
          </div>
          {rodape ? (
            <div className="flex flex-wrap justify-end gap-2 border-t border-linha px-5 py-3 pb-[max(0.75rem,var(--sa-base))]">
              {rodape}
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}

/** Folha que sobe da parte de baixo no celular (até 90% da tela); diálogo no desktop. */
export function Sheet(props: Omit<DialogProps, 'folha'>) {
  return <Dialog {...props} folha />;
}
