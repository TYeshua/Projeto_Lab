import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LARGURA } from './estilos';
import { CaretRight } from './icones';
import { usePageTitle } from './usePageTitle';

export interface ItemTrilha {
  rotulo: string;
  para?: string;
}

export interface PageHeaderProps {
  titulo?: string;
  /** Linha de contexto: laboratório, período, contagem. */
  contexto?: ReactNode;
  trilha?: ItemTrilha[];
  /** No máximo uma ação "vez" e duas secundárias (com `sobreFaixa`). */
  acoes?: ReactNode;
  /** Selo ou estado ao lado do título (ex.: LiveStatus do editor). */
  aoLado?: ReactNode;
  /** Título da aba, quando difere do título visível. */
  tituloDaAba?: string;
  /** Largura do conteúdo alinhado: 1200 px (padrão) ou 760 px (formulários e leitura). */
  largura?: 'larga' | 'estreita';
  /** @deprecated nomes da Fase 1C. */
  title?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}

export function Trilha({ itens }: { itens: ItemTrilha[] }) {
  return (
    <nav aria-label="Trilha de navegação" className="mb-2">
      <ol className="flex flex-wrap items-center gap-1 text-texto-meta text-sobre-petroleo-suave">
        {itens.map((item, i) => {
          const ultimo = i === itens.length - 1;
          return (
            <li key={`${item.rotulo}-${i}`} className="inline-flex items-center gap-1">
              {item.para && !ultimo ? (
                <Link
                  to={item.para}
                  className="underline-offset-2 hover:text-sobre-petroleo hover:underline"
                >
                  {item.rotulo}
                </Link>
              ) : (
                <span aria-current={ultimo ? 'page' : undefined}>{item.rotulo}</span>
              )}
              {!ultimo ? <CaretRight size={12} aria-hidden="true" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * Faixa petróleo de largura total com trilha, título em Serif, contexto e até três ações.
 * Também define o título da aba ("Título · lab-manager").
 */
export function PageHeader({
  titulo,
  contexto,
  trilha,
  acoes,
  aoLado,
  tituloDaAba,
  largura = 'larga',
  title,
  subtitle,
  actions,
}: PageHeaderProps) {
  const t = titulo ?? title ?? '';
  const ctx = contexto ?? subtitle;
  const ac = acoes ?? actions;
  usePageTitle(tituloDaAba ?? t);
  return (
    <header className="bg-faixa text-sobre-petroleo">
      <div className={`mx-auto w-full ${LARGURA[largura]} px-4 pt-5 pb-5 lg:px-8 lg:pt-8 lg:pb-7`}>
        {trilha && trilha.length > 0 ? <Trilha itens={trilha} /> : null}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="titulo-pagina wrap-break-word text-sobre-petroleo">{t}</h1>
              {aoLado}
            </div>
            {ctx ? (
              <div className="mt-1.5 text-texto-pequeno text-sobre-petroleo-suave">{ctx}</div>
            ) : null}
          </div>
          {ac ? <div className="flex flex-wrap items-center gap-2 lg:shrink-0">{ac}</div> : null}
        </div>
      </div>
    </header>
  );
}
