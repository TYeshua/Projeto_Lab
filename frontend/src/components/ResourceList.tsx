import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CaretRight } from './icones';

/** Lista de itens clicáveis, separados por divisórias de 1 px. */
export function ResourceList({
  rotulo,
  children,
  className = '',
}: {
  /** Nome acessível da lista. */
  rotulo: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <ul aria-label={rotulo} className={`entrada-escalonada border-y border-linha ${className}`}>
      {children}
    </ul>
  );
}

/**
 * Linha inteira como link: principal (título e contexto), metadados em Mono e status à direita.
 * Colunas pela largura da própria linha (container query, Fase 1E): empilhada abaixo de
 * 576 px, em colunas acima. Hover gelo-2, foco visível na linha, seta discreta. `destaque` marca o item que é
 * "sua vez" com o quadrado pêssego (o mesmo do prazo atual na grade), sem pintar a linha.
 */
export function ResourceRow({
  para,
  titulo,
  aoLadoDoTitulo,
  contexto,
  meta,
  status,
  destaque = false,
  selecionado = false,
  rotuloDoDestaque = 'Sua vez',
  rotulo,
}: {
  para: string;
  titulo: ReactNode;
  aoLadoDoTitulo?: ReactNode;
  contexto?: ReactNode;
  meta?: ReactNode;
  status?: ReactNode;
  destaque?: boolean;
  /** O único item em foco da lista (ex.: o próximo da fila): fundo pêssego claro. */
  selecionado?: boolean;
  /** Texto lido no lugar do quadrado pêssego (ele é só visual). */
  rotuloDoDestaque?: string;
  /** Nome acessível do link, quando o texto da linha é longo demais. */
  rotulo?: string;
}) {
  return (
    <li className="@container border-b border-linha last:border-b-0">
      <Link
        to={para}
        aria-label={rotulo}
        className={`group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 px-3 py-3.5 baixa:min-h-14 transition-colors duration-[var(--duracao-rapida)] hover:bg-gelo-2 active:bg-gelo-3 focus-visible:-outline-offset-2 baixa:py-2 @md:px-4 @xl:grid-cols-[minmax(0,1fr)_auto_auto_1rem] ${
          selecionado ? 'bg-pessego-tint hover:bg-pessego-tint' : ''
        }`}
      >
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {destaque ? (
              <>
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-quadrado bg-pessego ring-1 ring-sobre-pessego/40 ring-inset"
                />
                <span className="sr-only">{rotuloDoDestaque}: </span>
              </>
            ) : null}
            <span className="font-medium text-tinta">{titulo}</span>
            {aoLadoDoTitulo}
          </span>
          {contexto ? (
            <span className="mt-0.5 block truncate text-texto-pequeno text-tinta-suave">
              {contexto}
            </span>
          ) : null}
        </span>
        <span className="col-start-1 row-start-2 flex flex-wrap items-center gap-x-3 text-texto-meta text-tinta-suave @xl:col-start-2 @xl:row-start-1 @xl:justify-end">
          {meta}
        </span>
        <span className="col-start-2 row-span-2 row-start-1 flex justify-end @xl:col-start-3 @xl:row-span-1">
          {status}
        </span>
        <CaretRight
          size={16}
          aria-hidden="true"
          className="hidden text-tinta-suave transition-transform duration-[var(--duracao-rapida)] group-hover:translate-x-0.5 @xl:block"
        />
      </Link>
    </li>
  );
}
