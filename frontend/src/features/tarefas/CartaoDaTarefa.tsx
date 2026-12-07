import type { KeyboardEvent } from 'react';
import { Avatar, Menu, type ItemMenu } from '../../components';
import {
  ChatCircleText,
  CheckCircle,
  Circle,
  DotsThree,
  Paperclip,
  Warning,
} from '../../components/icones';
import { formatarData } from '../../lib/formatos';
import { atrasada, ROTULO_PRIORIDADE, type Rotulo } from '../../lib/tarefas';
import { CLASSE_ROTULO } from './aparencia';
import type { TarefaDoQuadro } from './tarefasApi';
import { useLinkDoAnexo } from './tarefasApi';

function Previa({ caminho }: { caminho: string }) {
  const url = useLinkDoAnexo(caminho);
  if (!url.data) return null;
  return (
    <img
      src={url.data}
      alt=""
      loading="lazy"
      className="mb-2 max-h-32 w-full rounded-controle border border-linha object-cover"
    />
  );
}

/**
 * Cartão: rótulos com nome, título, prévia da primeira imagem e só os indicadores que têm
 * dado (prazo, lista, anexos, comentários, responsáveis). Concluir fica sempre visível
 * (não só no passar do mouse) e "Mover para…" é o equivalente acessível do arraste.
 */
export function CartaoDaTarefa({
  tarefa,
  rotulos,
  hoje,
  fuso,
  destinos,
  onAbrir,
  onConcluir,
  onMover,
  onTeclaDeMover,
  arrastavel,
}: {
  tarefa: TarefaDoQuadro;
  rotulos: Map<string, Rotulo>;
  hoje: string;
  fuso?: string;
  destinos: { id: string; titulo: string }[];
  onAbrir: () => void;
  onConcluir: () => void;
  onMover: (destino: string) => void;
  onTeclaDeMover?: (e: KeyboardEvent<HTMLElement>) => void;
  arrastavel: boolean;
}) {
  const atrasou = atrasada(tarefa, hoje);
  const concluida = tarefa.status === 'CONCLUIDA';
  const itensMover: ItemMenu[] = [
    { tipo: 'grupo', rotulo: 'Mover para' },
    ...destinos.map((d) => ({ rotulo: d.titulo, aoEscolher: () => onMover(d.id) })),
  ];

  return (
    <article
      data-tarefa={tarefa.id}
      aria-label={tarefa.title}
      draggable={arrastavel}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/x-tarefa', tarefa.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onKeyDown={onTeclaDeMover}
      className={`group relative rounded-painel border bg-gelo-superficie p-3 transition-colors duration-[var(--duracao-rapida)] hover:border-linha-forte focus-within:border-linha-forte ${
        atrasou ? 'border-atrasado-solido' : 'border-linha'
      } ${arrastavel ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      {tarefa.rotulos.length > 0 ? (
        <ul className="mb-2 flex flex-wrap gap-1" aria-label="Rótulos">
          {tarefa.rotulos.map((id) => {
            const r = rotulos.get(id);
            return r ? (
              <li
                key={id}
                className={`rounded-selo px-1.5 py-0.5 text-texto-meta font-medium ${CLASSE_ROTULO[r.color]}`}
              >
                {r.name}
              </li>
            ) : null;
          })}
        </ul>
      ) : null}
      {tarefa.imagem ? <Previa caminho={tarefa.imagem} /> : null}
      <div className="flex items-start gap-1">
        {tarefa.pode_editar ? (
          <button
            type="button"
            onClick={onConcluir}
            aria-pressed={concluida}
            aria-label={concluida ? `Reabrir "${tarefa.title}"` : `Concluir "${tarefa.title}"`}
            title={concluida ? 'Reabrir' : 'Concluir'}
            className="-mt-2 -ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-controle text-tinta-suave hover:bg-gelo-2 hover:text-tinta"
          >
            {concluida ? (
              <CheckCircle
                size={20}
                weight="bold"
                className="text-petroleo-link"
                aria-hidden="true"
              />
            ) : (
              <Circle size={20} aria-hidden="true" />
            )}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onAbrir}
          className={`min-h-7 flex-1 text-left text-texto-pequeno font-medium text-tinta hover:underline ${
            concluida ? 'text-tinta-suave line-through' : ''
          }`}
        >
          {tarefa.title}
        </button>
        {tarefa.pode_editar && destinos.length > 0 ? (
          <Menu
            rotulo={`Mais ações de "${tarefa.title}"`}
            classeBotao="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-controle text-tinta-suave hover:bg-gelo-2 hover:text-tinta"
            conteudoDoBotao={<DotsThree size={20} aria-hidden="true" />}
            itens={itensMover}
          />
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-texto-meta text-tinta-suave">
        {tarefa.priority === 'URGENTE' || tarefa.priority === 'IMPORTANTE' ? (
          <span className="font-medium text-tinta">{ROTULO_PRIORIDADE[tarefa.priority]}</span>
        ) : null}
        {tarefa.due_date ? (
          <span
            className={`inline-flex items-center gap-1 ${atrasou ? 'font-medium text-atrasado-texto' : ''}`}
          >
            {atrasou ? <Warning size={14} aria-hidden="true" /> : null}
            {atrasou ? 'Atrasada · ' : 'Prazo '}
            <span className="dado">{formatarData(tarefa.due_date, { timeZone: fuso })}</span>
          </span>
        ) : null}
        {tarefa.itens.total > 0 ? (
          <span className="inline-flex items-center gap-1" title="Lista de verificação">
            <CheckCircle size={14} aria-hidden="true" />
            <span className="dado">
              {tarefa.itens.feitos}/{tarefa.itens.total}
            </span>
            <span className="sr-only"> itens da lista feitos</span>
          </span>
        ) : null}
        {tarefa.anexos > 0 ? (
          <span className="inline-flex items-center gap-1" title="Anexos">
            <Paperclip size={14} aria-hidden="true" />
            <span className="dado">{tarefa.anexos}</span>
            <span className="sr-only"> {tarefa.anexos === 1 ? 'anexo' : 'anexos'}</span>
          </span>
        ) : null}
        {tarefa.comentarios > 0 ? (
          <span className="inline-flex items-center gap-1" title="Comentários">
            <ChatCircleText size={14} aria-hidden="true" />
            <span className="dado">{tarefa.comentarios}</span>
            <span className="sr-only">
              {' '}
              {tarefa.comentarios === 1 ? 'comentário' : 'comentários'}
            </span>
          </span>
        ) : null}
        {tarefa.responsaveis.length > 0 ? (
          <span className="ml-auto flex -space-x-1.5">
            <span className="sr-only">
              Responsáveis: {tarefa.responsaveis.map((p) => p.full_name).join(', ')}
            </span>
            {tarefa.responsaveis.slice(0, 3).map((p) => (
              <span
                key={p.id}
                title={p.full_name}
                className="rounded-pilula ring-2 ring-gelo-superficie"
              >
                <Avatar nome={p.full_name} tamanho="pequeno" />
              </span>
            ))}
            {tarefa.responsaveis.length > 3 ? (
              <span className="dado inline-flex size-7 items-center justify-center rounded-pilula bg-gelo-3 text-texto-meta text-tinta ring-2 ring-gelo-superficie">
                +{tarefa.responsaveis.length - 3}
              </span>
            ) : null}
          </span>
        ) : null}
      </div>
    </article>
  );
}
