import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { IconButton } from './Button';
import { Sheet } from './Dialog';
import { LARGURA } from './estilos';
import { CaretRight, DotsThree } from './icones';
import { useClasseDeTela } from './useClasseDeTela';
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
  /**
   * Ações secundárias (com `sobreFaixa`). No celular elas vão para "Mais ações".
   */
  acoes?: ReactNode;
  /** A ação principal da página (no máximo uma "vez"): fica visível em todas as classes. */
  acaoPrincipal?: ReactNode;
  /**
   * Atalhos de uso diário (ex.: "Tarefas" no plano): ficam à vista também no celular, em vez
   * de irem para "Mais ações". No máximo um ou dois, curtos.
   */
  atalhos?: ReactNode;
  /** Selo ou estado ao lado do título (ex.: LiveStatus do editor). */
  aoLado?: ReactNode;
  /** Título da aba, quando difere do título visível. */
  tituloDaAba?: string;
  /** Largura do conteúdo alinhado: 1200 px (padrão) ou 760 px (formulários e leitura). */
  largura?: 'larga' | 'estreita';
}

export function Trilha({ itens, umaLinha = false }: { itens: ItemTrilha[]; umaLinha?: boolean }) {
  const caminho = itens.map((i) => i.rotulo).join(' › ');
  return (
    <nav aria-label="Trilha de navegação" className="mb-2">
      <ol
        title={umaLinha ? caminho : undefined}
        className={`flex items-center gap-1 text-texto-meta text-sobre-petroleo-suave ${
          umaLinha ? 'min-w-0 flex-nowrap overflow-hidden whitespace-nowrap' : 'flex-wrap'
        }`}
      >
        {itens.map((item, i) => {
          const ultimo = i === itens.length - 1;
          return (
            <li
              key={`${item.rotulo}-${i}`}
              className={`inline-flex items-center gap-1 ${umaLinha ? 'min-w-0' : ''}`}
            >
              {item.para && !ultimo ? (
                <Link
                  to={item.para}
                  className={`underline-offset-2 hover:text-sobre-petroleo hover:underline ${
                    umaLinha ? 'truncate' : ''
                  }`}
                >
                  {item.rotulo}
                </Link>
              ) : (
                <span
                  aria-current={ultimo ? 'page' : undefined}
                  className={umaLinha ? 'truncate' : ''}
                >
                  {item.rotulo}
                </span>
              )}
              {!ultimo ? <CaretRight size={12} aria-hidden="true" className="shrink-0" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** "Mais ações": no celular as ações secundárias da faixa abrem numa folha. */
function MaisAcoes({ acoes }: { acoes: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <IconButton
        rotulo="Mais ações"
        icone={<DotsThree size={22} />}
        aria-haspopup="dialog"
        onClick={() => setAberto(true)}
        className="-mr-2 text-sobre-petroleo! hover:bg-sobre-petroleo/10 focus-visible:outline-pessego"
      />
      <Sheet aberto={aberto} onFechar={() => setAberto(false)} titulo="Ações">
        {/* Um toque numa ação fecha a folha; os botões "sobre a faixa" ganham as cores da folha. */}
        <div
          className="acoes-na-folha flex flex-col gap-2 [&>*]:w-full"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('a,button')) setAberto(false);
          }}
        >
          {acoes}
        </div>
      </Sheet>
    </>
  );
}

/**
 * Faixa petróleo de largura total com trilha, título em Serif, contexto e ações.
 * Também define o título da aba ("Título · lab-manager").
 *
 * Por classe de tamanho (Fase 1E, seção 6.1):
 * - compacta: trilha numa linha, título de 24 px, uma linha de contexto e as ações secundárias
 *   em "Mais ações";
 * - altura baixa: uma linha só (até 56 px), título em Sans 600 de 18 px, contexto truncado;
 * - média e expandida: a faixa completa.
 */
export function PageHeader({
  titulo,
  contexto,
  trilha,
  acoes,
  acaoPrincipal,
  atalhos,
  aoLado,
  tituloDaAba,
  largura = 'larga',
}: PageHeaderProps) {
  const t = titulo ?? '';
  usePageTitle(tituloDaAba ?? t);
  const classe = useClasseDeTela();

  if (classe === 'baixa') {
    return (
      <header className="bg-faixa text-sobre-petroleo">
        {trilha && trilha.length > 0 ? (
          <div className="sr-only">
            <Trilha itens={trilha} />
          </div>
        ) : null}
        <div className="flex min-h-14 items-center gap-3 px-pagina py-1.5">
          <h1 className="min-w-0 shrink truncate text-[1.125rem] leading-6 font-semibold text-sobre-petroleo">
            {t}
          </h1>
          {aoLado ? <div className="shrink-0">{aoLado}</div> : null}
          <div className="min-w-0 flex-1 overflow-hidden text-right text-ellipsis whitespace-nowrap text-texto-meta text-sobre-petroleo-suave [&_*]:inline">
            {contexto}
          </div>
          {atalhos ? <div className="flex shrink-0 gap-2 [&>*]:min-h-10">{atalhos}</div> : null}
          {acaoPrincipal ? <div className="shrink-0 [&>*]:min-h-10">{acaoPrincipal}</div> : null}
          {acoes ? <MaisAcoes acoes={acoes} /> : null}
        </div>
      </header>
    );
  }

  const compacta = classe === 'compacta';
  return (
    <header className="bg-faixa text-sobre-petroleo">
      <div
        className={`animacao-pagina mx-auto w-full ${LARGURA[largura]} px-pagina ${
          compacta ? 'pt-4 pb-4' : 'pt-5 pb-5 lg:pt-8 lg:pb-7'
        }`}
      >
        {trilha && trilha.length > 0 ? <Trilha itens={trilha} umaLinha={compacta} /> : null}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-start gap-2">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
                <h1
                  className={`titulo-pagina wrap-break-word text-sobre-petroleo ${
                    compacta ? 'text-[1.5rem] leading-8' : ''
                  }`}
                >
                  {t}
                </h1>
                {aoLado}
              </div>
              {compacta && acoes ? <MaisAcoes acoes={acoes} /> : null}
            </div>
            {contexto ? (
              <div
                className={`mt-1.5 text-texto-pequeno text-sobre-petroleo-suave ${
                  compacta ? 'overflow-hidden text-ellipsis whitespace-nowrap [&_*]:inline' : ''
                }`}
              >
                {contexto}
              </div>
            ) : null}
          </div>
          {compacta ? (
            acaoPrincipal || atalhos ? (
              <div className="flex flex-wrap items-center gap-2">
                {atalhos}
                {acaoPrincipal}
              </div>
            ) : null
          ) : acoes || acaoPrincipal || atalhos ? (
            <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
              {atalhos}
              {acoes}
              {acaoPrincipal}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
