import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  celulaInicial,
  montarGrade,
  moverFoco,
  resumoDaGrade,
  type CelulaGrade,
  type PrazoGrade,
} from './logicaDaGrade';
import { formatarData, formatarPeriodo } from '../lib/formatos';
import { ESTILO, type Situacao } from './status';
import { StatusTag } from './StatusTag';
import { useToque } from './useClasseDeTela';

const LEGENDA: { situacao: Situacao; texto: string }[] = [
  { situacao: 'validado', texto: 'Validado' },
  { situacao: 'aguardando', texto: 'Aguardando revisão' },
  { situacao: 'ajuste', texto: 'Ajuste pedido' },
  { situacao: 'desvio', texto: 'Desvio de escopo' },
  { situacao: 'atrasado', texto: 'Atrasado' },
  { situacao: 'vez', texto: 'Em aberto (a vez)' },
  { situacao: 'futuro', texto: 'Futuro' },
];

function Quadrado({
  situacao,
  tamanho,
}: {
  situacao: Situacao;
  tamanho: 'grade' | 'compacta' | 'grande';
}) {
  // Na grade, o tamanho vem do contêiner: 12 px abaixo de 360 px, 14 px até 600 px e 16 px acima.
  const dim = {
    compacta: 'size-2',
    grade: 'size-3 @[22.5rem]:size-3.5 @[37.5rem]:size-4',
    grande: 'size-4',
  }[tamanho];
  return (
    <span
      aria-hidden="true"
      className={`block shrink-0 rounded-quadrado ${dim} ${ESTILO[situacao].quadrado}`}
    />
  );
}

export function LegendaDaGrade() {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-texto-meta text-tinta-suave">
      {LEGENDA.map((l) => (
        <li key={l.situacao} className="inline-flex items-center gap-1.5">
          <Quadrado situacao={l.situacao} tamanho="grade" />
          {l.texto}
        </li>
      ))}
    </ul>
  );
}

const TEXTO_DA_SITUACAO = Object.fromEntries(LEGENDA.map((l) => [l.situacao, l.texto])) as Record<
  Situacao,
  string
>;

/**
 * No toque (Fase 1E, seção 6.6), a grade vira resumo visual e esta lista leva aos prazos:
 * o da vez, os atrasados e os três últimos, em linhas de 56 px. É o "controle equivalente"
 * do WCAG 2.5.8, que dispensa os alvos de 24 px da grade.
 */
function PrazosEmDestaque({
  colunas,
  linkPara,
  linkTodos,
}: {
  colunas: ReturnType<typeof montarGrade>;
  linkPara?: (prazo: PrazoGrade) => string;
  linkTodos?: string;
}) {
  const celulas = colunas.flatMap((c) => c.celulas);
  const vez = celulas.filter((c) => c.situacao === 'vez');
  const atrasados = celulas.filter((c) => c.situacao === 'atrasado');
  const ja = new Set([...vez, ...atrasados].map((c) => c.prazo.slot_id));
  const ultimos = celulas
    .filter((c) => c.situacao !== 'futuro' && !ja.has(c.prazo.slot_id))
    .sort((a, b) => b.prazo.due_date.localeCompare(a.prazo.due_date))
    .slice(0, 3);
  const lista = [...vez, ...atrasados, ...ultimos];
  if (lista.length === 0 && !linkTodos) return null;
  return (
    <div className="mt-4">
      <ul aria-label="Prazos em destaque" className="border-y border-linha">
        {lista.map((c) => {
          const conteudo = (
            <>
              <span className="min-w-0">
                <span className="dado block text-texto-pequeno text-tinta">
                  {formatarPeriodo(c.prazo.period_start, c.prazo.period_end)}
                </span>
                <span className="block text-texto-meta text-tinta-suave">
                  prazo <span className="dado">{formatarData(c.prazo.due_date)}</span>
                </span>
              </span>
              <StatusTag situacao={c.situacao} rotulo={TEXTO_DA_SITUACAO[c.situacao]} />
            </>
          );
          const classes =
            'flex min-h-14 items-center justify-between gap-3 px-1 py-2 focus-visible:-outline-offset-2';
          return (
            <li key={c.prazo.slot_id} className="border-b border-linha last:border-b-0">
              {linkPara ? (
                <Link to={linkPara(c.prazo)} className={classes}>
                  {conteudo}
                </Link>
              ) : (
                <div className={classes}>{conteudo}</div>
              )}
            </li>
          );
        })}
      </ul>
      {linkTodos ? (
        <Link
          to={linkTodos}
          className="mt-2 inline-flex min-h-11 items-center text-texto-pequeno font-medium text-petroleo-link underline-offset-2 hover:underline"
        >
          Todos os prazos
        </Link>
      ) : null}
    </div>
  );
}

/**
 * Grade de prazos, o elemento-assinatura do app: um quadrado por prazo, em colunas por mês
 * e linhas por semana, na cor da situação. Interativa (links com roving tabindex),
 * compacta (8 px, sem interação) ou decorativa (aria-hidden, tela de entrada).
 */
export function GradeDePrazos({
  prazos,
  hoje,
  linkPara,
  variante = 'interativa',
  rotulo = 'Grade de prazos do plano',
  mostrarResumo = true,
  mostrarLegenda = true,
  linkTodos,
}: {
  prazos: readonly PrazoGrade[];
  hoje: string;
  linkPara?: (prazo: PrazoGrade) => string;
  variante?: 'interativa' | 'compacta' | 'decorativa';
  rotulo?: string;
  mostrarResumo?: boolean;
  mostrarLegenda?: boolean;
  /** Lista completa de prazos: aparece no toque, abaixo dos prazos em destaque. */
  linkTodos?: string;
}) {
  const toque = useToque();
  const colunas = useMemo(() => montarGrade(prazos, hoje), [prazos, hoje]);
  const resumo = useMemo(() => resumoDaGrade(colunas), [colunas]);
  const inicial = useMemo(() => celulaInicial(colunas, hoje), [colunas, hoje]);
  const [focoId, setFocoId] = useState<string | null>(null);
  const refs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const rolagem = useRef<HTMLDivElement>(null);
  const ativoId = focoId ?? inicial?.prazo.slot_id ?? null;

  // No celular a grade pode rolar de lado: começa mostrando o mês da vez.
  useEffect(() => {
    const alvo = inicial ? refs.current[inicial.prazo.slot_id] : null;
    const caixa = rolagem.current;
    if (alvo && caixa && caixa.scrollWidth > caixa.clientWidth) {
      caixa.scrollLeft = Math.max(0, alvo.offsetLeft - caixa.clientWidth / 2);
    }
  }, [inicial]);

  if (colunas.length === 0) return null;

  if (variante === 'compacta' || variante === 'decorativa') {
    return (
      <div className={variante === 'decorativa' ? '' : 'flex flex-col gap-1.5'}>
        <div aria-hidden="true" className={`flex `}>
          {colunas.map((c) => (
            <div
              key={c.chave}
              className={`flex flex-col ${variante === 'decorativa' ? 'gap-1' : 'gap-0.5'}`}
            >
              {c.celulas.map((cel) => (
                <Quadrado
                  key={cel.prazo.slot_id}
                  situacao={cel.situacao}
                  tamanho={variante === 'compacta' ? 'compacta' : 'grande'}
                />
              ))}
            </div>
          ))}
        </div>
        {variante === 'compacta' && mostrarResumo ? (
          <p className="dado text-texto-meta text-tinta-suave">{resumo}</p>
        ) : null}
      </div>
    );
  }

  // Com o dedo, a grade é só um resumo visual; os prazos ficam na lista abaixo dela.
  if (toque) {
    return (
      <div className="@container">
        {mostrarResumo ? <p className="dado mb-3 text-texto-pequeno text-tinta">{resumo}</p> : null}
        {/* Rola de lado em telas estreitas: a região recebe foco para rolar pelo teclado. */}
        <div
          role="region"
          aria-label={rotulo}
          tabIndex={0}
          className="-mx-1 overflow-x-auto px-1 pb-1"
        >
          <div role="img" aria-label={`${rotulo}. ${resumo}`} className="flex w-max gap-1">
            {colunas.map((c, i) => {
              const mudaAno = i === 0 || colunas[i - 1]?.ano !== c.ano;
              return (
                <div key={c.chave} aria-hidden="true" className="flex w-7 flex-col items-center">
                  <span className="dado mb-1 h-[18px] text-texto-meta leading-[18px] text-tinta-suave">
                    {c.rotulo}
                  </span>
                  {c.celulas.map((cel) => (
                    <span
                      key={cel.prazo.slot_id}
                      className="flex size-6 items-center justify-center"
                    >
                      <Quadrado situacao={cel.situacao} tamanho="grade" />
                    </span>
                  ))}
                  {mudaAno && i > 0 ? (
                    <span className="dado mt-1 text-texto-meta text-tinta-suave">{c.ano}</span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
        {mostrarLegenda ? <LegendaDaGrade /> : null}
        <PrazosEmDestaque colunas={colunas} linkPara={linkPara} linkTodos={linkTodos} />
      </div>
    );
  }

  const aoTeclar = (cel: CelulaGrade, e: KeyboardEvent) => {
    const proxima = moverFoco(colunas, cel, e.key);
    if (!proxima) return;
    e.preventDefault();
    setFocoId(proxima.prazo.slot_id);
    refs.current[proxima.prazo.slot_id]?.focus();
  };

  return (
    <div className="@container">
      {mostrarResumo ? (
        <p className="dado mb-3 text-texto-pequeno text-tinta" aria-hidden="true">
          {resumo}
        </p>
      ) : null}
      <div ref={rolagem} className="-mx-1 overflow-x-auto px-1 pb-1">
        <div role="group" aria-label={`${rotulo}. ${resumo}`} className="flex w-max gap-1">
          {colunas.map((c, i) => {
            const mudaAno = i === 0 || colunas[i - 1]?.ano !== c.ano;
            return (
              <div key={c.chave} className="flex w-7 flex-col items-center">
                <span
                  aria-hidden="true"
                  className="dado mb-1 h-[18px] text-texto-meta leading-[18px] text-tinta-suave"
                >
                  {c.rotulo}
                </span>
                {c.celulas.map((cel) => (
                  <Link
                    key={cel.prazo.slot_id}
                    ref={(el) => {
                      refs.current[cel.prazo.slot_id] = el;
                    }}
                    to={linkPara ? linkPara(cel.prazo) : '#'}
                    aria-label={cel.nome}
                    title={cel.nome}
                    tabIndex={cel.prazo.slot_id === ativoId ? 0 : -1}
                    onFocus={() => setFocoId(cel.prazo.slot_id)}
                    onKeyDown={(e) => aoTeclar(cel, e)}
                    data-situacao={cel.situacao}
                    className="group flex size-6 items-center justify-center rounded-selo focus-visible:outline-offset-0"
                  >
                    <span
                      className={`block size-3 rounded-quadrado transition-transform duration-[var(--duracao-rapida)] group-hover:scale-125 @[22.5rem]:size-3.5 @[37.5rem]:size-4 ${ESTILO[cel.situacao].quadrado}`}
                    />
                  </Link>
                ))}
                {mudaAno && i > 0 ? (
                  <span aria-hidden="true" className="dado mt-1 text-texto-meta text-tinta-suave">
                    {c.ano}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      {mostrarLegenda ? <LegendaDaGrade /> : null}
    </div>
  );
}
