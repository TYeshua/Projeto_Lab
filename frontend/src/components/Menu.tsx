import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check } from './icones';
import { useIndicador } from './useIndicador';

export type ItemMenu =
  | {
      tipo?: 'acao';
      rotulo: string;
      icone?: ReactNode;
      /** Navega para a rota. */
      para?: string;
      aoEscolher?: () => void;
      perigo?: boolean;
    }
  | { tipo: 'radio'; rotulo: string; marcado: boolean; aoEscolher: () => void }
  | { tipo: 'grupo'; rotulo: string }
  | { tipo: 'separador' };

/**
 * Botão de menu (padrão WAI-ARIA): Enter/Espaço/seta abrem, setas percorrem, Home/End,
 * Esc fecha e devolve o foco ao botão; clique fora fecha. O realce do item é uma pílula só,
 * que desliza até o item sob o mouse ou com foco (o "glide" do GlideSelect); o menu cresce a
 * partir do canto do botão que o abriu.
 */
export function Menu({
  rotulo,
  conteudoDoBotao,
  itens,
  posicao = 'abaixo-fim',
  classeBotao = '',
  nomeNoConteudo = false,
}: {
  /** Nome acessível do botão. */
  rotulo: string;
  conteudoDoBotao: ReactNode;
  itens: ItemMenu[];
  posicao?: 'abaixo-fim' | 'abaixo-inicio' | 'acima-inicio';
  classeBotao?: string;
  /** O conteúdo do botão já traz o nome (texto visível + sr-only): sem aria-label. */
  nomeNoConteudo?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const [realce, setRealce] = useState<HTMLElement | null>(null);
  const navegar = useNavigate();
  const id = useId();

  const opcoes = () => [
    ...(lista.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []),
  ];

  const pilula = useIndicador<HTMLLIElement>(lista, () => realce, 'bloco', [realce, aberto]);

  const fechar = (devolverFoco = true) => {
    setAberto(false);
    setRealce(null);
    if (devolverFoco) botao.current?.focus();
  };

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (!lista.current?.contains(alvo) && !botao.current?.contains(alvo)) {
        setAberto(false);
        setRealce(null);
      }
    };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);

  const abrir = (foco: 'primeiro' | 'ultimo' = 'primeiro') => {
    setAberto(true);
    requestAnimationFrame(() => {
      const os = opcoes();
      (foco === 'primeiro' ? os[0] : os[os.length - 1])?.focus();
    });
  };

  const escolher = (item: ItemMenu) => {
    if (item.tipo === 'grupo' || item.tipo === 'separador') return;
    fechar(!('para' in item && item.para));
    if ('para' in item && item.para) navegar(item.para);
    item.aoEscolher?.();
  };

  const lugar = {
    'abaixo-fim': 'top-full right-0 mt-1 origin-top-right',
    'abaixo-inicio': 'top-full left-0 mt-1 origin-top-left',
    'acima-inicio': 'bottom-full left-0 mb-1 origin-bottom-left',
  }[posicao];

  return (
    <div className="relative">
      <button
        ref={botao}
        type="button"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={aberto ? id : undefined}
        aria-label={nomeNoConteudo ? undefined : rotulo}
        className={classeBotao}
        onClick={() => (aberto ? fechar(false) : abrir())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            abrir('primeiro');
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            abrir('ultimo');
          }
        }}
      >
        {conteudoDoBotao}
      </button>
      {aberto ? (
        <ul
          ref={lista}
          id={id}
          role="menu"
          aria-label={rotulo}
          className={`animacao-menu absolute z-50 min-w-60 rounded-painel border border-linha bg-gelo-superficie p-1.5 text-texto-pequeno text-tinta shadow-flutuante ${lugar}`}
          onPointerOver={(e) => {
            const item = (e.target as HTMLElement).closest<HTMLElement>('[role^="menuitem"]');
            if (item && item !== realce) setRealce(item);
          }}
          onFocus={(e) => {
            const item = (e.target as HTMLElement).closest<HTMLElement>('[role^="menuitem"]');
            if (item && item !== realce) setRealce(item);
          }}
          onKeyDown={(e) => {
            const os = opcoes();
            const i = os.indexOf(document.activeElement as HTMLElement);
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              os[(i + 1) % os.length]?.focus();
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              os[(i - 1 + os.length) % os.length]?.focus();
            } else if (e.key === 'Home') {
              e.preventDefault();
              os[0]?.focus();
            } else if (e.key === 'End') {
              e.preventDefault();
              os[os.length - 1]?.focus();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              fechar();
            } else if (e.key === 'Tab') {
              fechar(false);
            }
          }}
        >
          <li
            ref={pilula}
            role="none"
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 rounded-controle bg-gelo-2 opacity-0 transition-[transform,height] duration-[var(--duracao-media)] ease-saida"
          />
          {itens.map((item, i) => {
            if (item.tipo === 'separador') {
              return (
                <li key={`sep-${i}`} role="separator" className="my-1.5 border-t border-linha" />
              );
            }
            if (item.tipo === 'grupo') {
              return (
                <li
                  key={`g-${i}`}
                  role="presentation"
                  className="px-3 pt-2 pb-1 text-texto-meta text-tinta-suave"
                >
                  {item.rotulo}
                </li>
              );
            }
            const radio = item.tipo === 'radio';
            return (
              <li key={`${item.rotulo}-${i}`} role="none">
                <button
                  type="button"
                  role={radio ? 'menuitemradio' : 'menuitem'}
                  aria-checked={radio ? item.marcado : undefined}
                  tabIndex={-1}
                  onClick={() => escolher(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      escolher(item);
                    }
                  }}
                  className={`relative flex min-h-11 w-full items-center gap-2.5 rounded-controle px-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco ${
                    !radio && item.perigo ? 'text-atrasado-texto' : ''
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex w-5 justify-center text-tinta-suave"
                  >
                    {radio ? item.marcado ? <Check size={16} /> : null : item.icone}
                  </span>
                  {item.rotulo}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
