import { useState, type ReactNode } from 'react';
import {
  Aviso,
  Button,
  Checkbox,
  Confirmacao,
  Dialog,
  IconButton,
  SelectField,
  TextAreaField,
  TextField,
  useToast,
  type PedidoDeConfirmacao,
} from '../../components';
import { ArrowSquareOut, Trash, X } from '../../components/icones';
import { mensagemParaUsuario } from '../../lib/db';
import { formatarDataHora, formatarTamanho } from '../../lib/formatos';
import {
  posicaoEntre,
  PRIORIDADES,
  ROTULO_PRIORIDADE,
  ROTULO_SITUACAO,
  SITUACOES,
  type Coluna,
  type Pessoa,
  type PrioridadeTarefa,
  type Rotulo,
  type SituacaoTarefa,
} from '../../lib/tarefas';
import { CLASSE_ROTULO } from './aparencia';
import {
  linkDoAnexo,
  useAcoesDaTarefa,
  useAtualizarTarefa,
  useCriarTarefa,
  useDetalheDaTarefa,
  useExcluirTarefa,
  type CamposEditaveis,
  type PermissoesDoQuadro,
  type Quadro,
  type TarefaDoQuadro,
} from './tarefasApi';

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mt-6" aria-label={titulo}>
      <h3 className="mb-2 text-texto-pequeno font-semibold text-tinta">{titulo}</h3>
      {children}
    </section>
  );
}

/** Painel lateral da tarefa: o quadro continua à vista. */
export function PainelDaTarefa({
  quadro,
  tarefa,
  colunas,
  rotulos,
  pessoas,
  atividades,
  permissoes,
  userId,
  fuso,
  posicaoNoFim,
  onFechar,
}: {
  quadro: Quadro;
  tarefa: TarefaDoQuadro;
  colunas: Coluna[];
  rotulos: Rotulo[];
  pessoas: Pessoa[];
  atividades: { id: string; title: string }[];
  permissoes: PermissoesDoQuadro;
  userId: string | undefined;
  fuso?: string;
  /** Posição no fim de uma coluna (trocar de coluna leva a tarefa para o fim dela). */
  posicaoNoFim: (colunaId: string) => number;
  onFechar: () => void;
}) {
  const toast = useToast();
  const detalhe = useDetalheDaTarefa(tarefa.id);
  const atualizar = useAtualizarTarefa(quadro);
  const excluir = useExcluirTarefa(quadro);
  const criar = useCriarTarefa(quadro);
  const acoes = useAcoesDaTarefa(quadro, tarefa.id);
  const [titulo, setTitulo] = useState(tarefa.title);
  const [notas, setNotas] = useState(tarefa.notes ?? '');
  const [novoItem, setNovoItem] = useState('');
  const [comentario, setComentario] = useState('');
  const [mencoes, setMencoes] = useState<Pessoa[]>([]);
  const [editando, setEditando] = useState<{ id: string; texto: string } | null>(null);
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);
  const edita = tarefa.pode_editar;
  const gerencia = tarefa.pode_gerenciar;
  const comenta = edita || permissoes.comentar;

  const falhou = (e: unknown) => toast.mostrar(mensagemParaUsuario(e, 'Não foi possível salvar.'));
  const salvar = (campos: CamposEditaveis) =>
    atualizar.mutate({ id: tarefa.id, campos }, { onError: falhou });

  const itens = detalhe.data?.itens ?? [];
  const idsResponsaveis = tarefa.responsaveis.map((p) => p.id);

  return (
    <Dialog aberto onFechar={onFechar} titulo={tarefa.title} lateral largura="media">
      {quadro.planId ? (
        <Aviso tom="info">
          Concluir uma tarefa organiza o trabalho, mas não é entrega: só relatório validado entra no
          realizado do plano.
        </Aviso>
      ) : null}

      {edita ? (
        <div className="mt-4">
          <TextField
            id="tarefa-titulo"
            label="Título"
            value={titulo}
            maxLength={200}
            onChange={(e) => setTitulo(e.target.value)}
            onBlur={() => {
              const t = titulo.trim();
              if (t && t !== tarefa.title) salvar({ title: t });
              else setTitulo(tarefa.title);
            }}
          />
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <SelectField
          id="tarefa-situacao"
          label="Situação"
          value={tarefa.status}
          disabled={!edita}
          onChange={(e) => salvar({ status: e.target.value as SituacaoTarefa })}
        >
          {SITUACOES.map((s) => (
            <option key={s} value={s}>
              {ROTULO_SITUACAO[s]}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="tarefa-prioridade"
          label="Prioridade"
          value={tarefa.priority}
          disabled={!edita}
          onChange={(e) => salvar({ priority: e.target.value as PrioridadeTarefa })}
        >
          {PRIORIDADES.map((p) => (
            <option key={p} value={p}>
              {ROTULO_PRIORIDADE[p]}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="tarefa-coluna"
          label="Coluna"
          value={tarefa.bucket_id}
          disabled={!edita}
          onChange={(e) =>
            salvar({ bucket_id: e.target.value, position: posicaoNoFim(e.target.value) })
          }
        >
          {colunas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        {atividades.length > 0 ? (
          <SelectField
            id="tarefa-atividade"
            label="Atividade do cronograma"
            value={tarefa.activity_id ?? ''}
            disabled={!edita}
            onChange={(e) => salvar({ activity_id: e.target.value || null })}
          >
            <option value="">Nenhuma</option>
            {atividades.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </SelectField>
        ) : null}
        <TextField
          id="tarefa-inicio"
          type="date"
          label="Início"
          value={tarefa.start_date ?? ''}
          max={tarefa.due_date ?? undefined}
          disabled={!edita}
          onChange={(e) => salvar({ start_date: e.target.value || null })}
        />
        <TextField
          id="tarefa-prazo"
          type="date"
          label="Prazo"
          value={tarefa.due_date ?? ''}
          min={tarefa.start_date ?? undefined}
          disabled={!edita}
          onChange={(e) => salvar({ due_date: e.target.value || null })}
        />
      </div>

      <Bloco titulo="Responsáveis">
        {gerencia ? (
          pessoas.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {pessoas.map((p) => (
                <li key={p.id}>
                  <Checkbox
                    id={`resp-${p.id}`}
                    label={p.full_name}
                    checked={idsResponsaveis.includes(p.id)}
                    onChange={(e) =>
                      acoes.definirResponsaveis.mutate(
                        {
                          antes: idsResponsaveis,
                          depois: e.target.checked
                            ? [...idsResponsaveis, p.id]
                            : idsResponsaveis.filter((x) => x !== p.id),
                        },
                        { onError: falhou },
                      )
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-texto-pequeno text-tinta-suave">Nenhum membro ativo no projeto.</p>
          )
        ) : (
          <p className="text-texto-pequeno text-tinta">
            {tarefa.responsaveis.length > 0
              ? tarefa.responsaveis.map((p) => p.full_name).join(', ')
              : 'Sem responsável'}
          </p>
        )}
      </Bloco>

      <Bloco titulo="Rótulos do laboratório">
        {rotulos.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {rotulos.map((r) => {
              const ligado = tarefa.rotulos.includes(r.id);
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    disabled={!edita}
                    aria-pressed={ligado}
                    onClick={() =>
                      acoes.alternarRotulo.mutate({ id: r.id, ligar: !ligado }, { onError: falhou })
                    }
                    className={`min-h-9 rounded-selo border px-2 text-texto-meta font-medium ${
                      ligado
                        ? `${CLASSE_ROTULO[r.color]} border-transparent`
                        : 'border-linha text-tinta-suave'
                    } disabled:cursor-default`}
                  >
                    {ligado ? '✓ ' : ''}
                    {r.name}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-texto-pequeno text-tinta-suave">
            O laboratório ainda não tem rótulos. A coordenação cria em "Rótulos".
          </p>
        )}
      </Bloco>

      <Bloco titulo="Notas">
        {edita ? (
          <TextAreaField
            id="tarefa-notas"
            label="Notas"
            rotuloOculto
            rows={4}
            maxLength={5000}
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            onBlur={() => {
              if (notas.trim() !== (tarefa.notes ?? '')) salvar({ notes: notas.trim() || null });
            }}
          />
        ) : (
          <p className="text-texto-pequeno whitespace-pre-line text-tinta">{tarefa.notes || '—'}</p>
        )}
      </Bloco>

      <Bloco
        titulo={`Lista de verificação${itens.length ? ` (${itens.filter((i) => i.done).length}/${itens.length})` : ''}`}
      >
        <ul className="flex flex-col gap-1">
          {itens.map((item) => (
            <li key={item.id} className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <Checkbox
                  id={`item-${item.id}`}
                  label={item.title}
                  checked={item.done}
                  disabled={!edita}
                  onChange={(e) =>
                    acoes.alterarItem.mutate(
                      { id: item.id, campos: { done: e.target.checked } },
                      { onError: falhou },
                    )
                  }
                />
              </div>
              {edita && permissoes.criar ? (
                <Button
                  variante="discreto"
                  onClick={() =>
                    criar.mutate(
                      {
                        title: item.title,
                        bucket_id: tarefa.bucket_id,
                        position: tarefa.position + 0.5,
                      },
                      {
                        onSuccess: () => {
                          acoes.removerItem.mutate(item.id);
                          toast.mostrar(`"${item.title}" virou uma tarefa.`);
                        },
                        onError: falhou,
                      },
                    )
                  }
                >
                  Virar tarefa
                </Button>
              ) : null}
              {edita ? (
                <IconButton
                  rotulo={`Remover "${item.title}"`}
                  icone={<X size={18} />}
                  onClick={() => acoes.removerItem.mutate(item.id, { onError: falhou })}
                />
              ) : null}
            </li>
          ))}
        </ul>
        {edita && itens.length < 30 ? (
          <form
            className="mt-2 flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!novoItem.trim()) return;
              acoes.novoItem.mutate(
                {
                  title: novoItem.trim(),
                  position: posicaoEntre(itens.at(-1)?.position ?? null, null),
                },
                { onSuccess: () => setNovoItem(''), onError: falhou },
              );
            }}
          >
            <div className="flex-1">
              <TextField
                id="tarefa-novo-item"
                label="Novo item da lista"
                rotuloOculto
                placeholder="Novo item da lista"
                maxLength={200}
                value={novoItem}
                onChange={(e) => setNovoItem(e.target.value)}
              />
            </div>
            <Button variante="secundario" type="submit" disabled={!novoItem.trim()}>
              Adicionar
            </Button>
          </form>
        ) : null}
      </Bloco>

      <Bloco titulo="Anexos">
        <ul className="flex flex-col gap-1">
          {(detalhe.data?.anexos ?? []).map((a) => (
            <li
              key={a.id}
              data-picotavel={`anexo-${a.id}`}
              className="flex items-center gap-2 text-texto-pequeno"
            >
              <button
                type="button"
                className="inline-flex min-h-9 min-w-0 flex-1 items-center gap-1 text-left text-petroleo-link underline"
                onClick={() =>
                  void linkDoAnexo(a.storage_path)
                    .then((url) => window.open(url, '_blank', 'noopener,noreferrer'))
                    .catch(falhou)
                }
              >
                <span className="truncate">{a.file_name}</span>
                <ArrowSquareOut size={14} aria-hidden="true" className="shrink-0" />
              </button>
              <span className="dado shrink-0 text-texto-meta text-tinta-suave">
                {formatarTamanho(a.size_bytes)}
              </span>
              {edita ? (
                <IconButton
                  rotulo={`Remover ${a.file_name}`}
                  icone={<Trash size={18} />}
                  onClick={() =>
                    setConfirmacao({
                      titulo: 'Remover anexo?',
                      texto: `${a.file_name} sai da tarefa e do armazenamento.`,
                      rotulo: 'Remover',
                      picotar: `[data-picotavel="anexo-${a.id}"]`,
                      perigo: true,
                      acao: () =>
                        acoes.removerAnexo.mutateAsync({ id: a.id, caminho: a.storage_path }),
                    })
                  }
                />
              ) : null}
            </li>
          ))}
        </ul>
        {edita && (detalhe.data?.anexos.length ?? 0) < 10 ? (
          <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center rounded-controle border border-linha-forte px-4 text-texto-pequeno font-medium text-tinta hover:bg-gelo-2 focus-within:outline-2 focus-within:outline-foco">
            {acoes.anexar.isPending ? 'Enviando…' : 'Anexar PDF ou imagem (até 5 MB)'}
            <input
              type="file"
              className="sr-only"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const arquivo = e.target.files?.[0];
                e.target.value = '';
                if (arquivo) acoes.anexar.mutate(arquivo, { onError: falhou });
              }}
            />
          </label>
        ) : null}
      </Bloco>

      <Bloco titulo="Comentários">
        <ol className="flex flex-col gap-3">
          {(detalhe.data?.comentarios ?? []).map((c) => (
            <li
              key={c.id}
              data-picotavel={`comentario-${c.id}`}
              className="rounded-controle bg-gelo-2 p-3"
            >
              <p className="text-texto-meta text-tinta-suave">
                <span className="font-medium text-tinta">{c.autor?.full_name ?? 'Pessoa'}</span> ·{' '}
                <span className="dado">{formatarDataHora(c.created_at, { timeZone: fuso })}</span>
                {c.edited_at ? ' · editado' : ''}
              </p>
              {editando?.id === c.id ? (
                <form
                  className="mt-2 flex flex-col gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!editando.texto.trim()) return;
                    acoes.editarComentario.mutate(
                      { id: c.id, body: editando.texto.trim() },
                      { onSuccess: () => setEditando(null), onError: falhou },
                    );
                  }}
                >
                  <TextAreaField
                    id={`editar-${c.id}`}
                    label="Editar comentário"
                    rotuloOculto
                    rows={3}
                    maxLength={4000}
                    value={editando.texto}
                    onChange={(e) => setEditando({ id: c.id, texto: e.target.value })}
                  />
                  <div className="flex gap-2">
                    <Button variante="principal" type="submit">
                      Salvar
                    </Button>
                    <Button variante="discreto" onClick={() => setEditando(null)}>
                      Cancelar
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="mt-1 text-texto-pequeno whitespace-pre-line text-tinta">{c.body}</p>
              )}
              {c.author_id === userId && editando?.id !== c.id ? (
                <div className="mt-1 flex gap-2">
                  <Button
                    variante="discreto"
                    onClick={() => setEditando({ id: c.id, texto: c.body })}
                  >
                    Editar
                  </Button>
                  <Button
                    variante="discreto"
                    onClick={() =>
                      setConfirmacao({
                        titulo: 'Apagar comentário?',
                        texto: 'O comentário sai da tarefa para todos.',
                        rotulo: 'Apagar',
                        perigo: true,
                        picotar: `[data-picotavel="comentario-${c.id}"]`,
                        acao: () => acoes.apagarComentario.mutateAsync(c.id),
                      })
                    }
                  >
                    Apagar
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
        {comenta ? (
          <form
            className="mt-3 flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!comentario.trim()) return;
              acoes.comentar.mutate(
                { body: comentario.trim(), mencoes: mencoes.map((p) => p.id) },
                {
                  onSuccess: () => {
                    setComentario('');
                    setMencoes([]);
                  },
                  onError: falhou,
                },
              );
            }}
          >
            <TextAreaField
              id="tarefa-comentario"
              label="Novo comentário"
              rows={3}
              maxLength={4000}
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
            />
            {/* @menção: escolher a pessoa da lista (a menção fica registrada à parte do texto). */}
            <SelectField
              id="tarefa-mencionar"
              label="Mencionar alguém"
              hint="A pessoa recebe uma notificação no app. Só quem acompanha a tarefa pode ser mencionado."
              value=""
              onChange={(e) => {
                const p = pessoas.find((x) => x.id === e.target.value);
                if (!p || mencoes.some((x) => x.id === p.id) || mencoes.length >= 10) return;
                setMencoes([...mencoes, p]);
                setComentario((c) => `${c}${c && !c.endsWith(' ') ? ' ' : ''}@${p.full_name} `);
              }}
            >
              <option value="">Escolha uma pessoa</option>
              {pessoas
                .filter((p) => p.id !== userId && !mencoes.some((x) => x.id === p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
            </SelectField>
            {mencoes.length > 0 ? (
              <ul className="flex flex-wrap gap-2" aria-label="Pessoas mencionadas">
                {mencoes.map((p) => (
                  <li
                    key={p.id}
                    className="inline-flex items-center gap-1 rounded-selo bg-petroleo-tint py-0.5 pr-1 pl-2 text-texto-meta text-tinta"
                  >
                    @{p.full_name}
                    <button
                      type="button"
                      aria-label={`Tirar a menção a ${p.full_name}`}
                      className="inline-flex size-7 items-center justify-center rounded-selo hover:bg-gelo-3"
                      onClick={() => setMencoes(mencoes.filter((x) => x.id !== p.id))}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div>
              <Button
                variante="secundario"
                type="submit"
                carregando={acoes.comentar.isPending}
                disabled={!comentario.trim()}
              >
                Comentar
              </Button>
            </div>
          </form>
        ) : (
          <p className="mt-2 text-texto-meta text-tinta-suave">
            Você acompanha esta tarefa só para leitura.
          </p>
        )}
      </Bloco>

      {gerencia ? (
        <div className="mt-8 border-t border-linha pt-4">
          <Button
            variante="perigo"
            icone={<Trash size={18} />}
            onClick={() =>
              setConfirmacao({
                titulo: 'Excluir tarefa?',
                texto: `"${tarefa.title}" sai do quadro com a lista, os anexos e os comentários. Não dá para desfazer.`,
                rotulo: 'Excluir tarefa',
                perigo: true,
                picotar: `[data-tarefa="${tarefa.id}"]`,
                acao: async () => {
                  await excluir.mutateAsync(tarefa.id);
                  onFechar();
                },
              })
            }
          >
            Excluir tarefa
          </Button>
        </div>
      ) : null}

      <Confirmacao pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
    </Dialog>
  );
}
