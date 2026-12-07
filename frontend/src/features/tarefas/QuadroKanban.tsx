import { useState, type KeyboardEvent } from 'react';
import { Button, CountBadge, Menu, TextField } from '../../components';
import { DotsThree, Plus } from '../../components/icones';
import {
  posicaoEntre,
  type Agrupamento,
  type Coluna,
  type Grupo,
  type Rotulo,
} from '../../lib/tarefas';
import { CartaoDaTarefa } from './CartaoDaTarefa';
import type { TarefaDoQuadro } from './tarefasApi';

function NovaTarefaNaColuna({
  coluna,
  onCriar,
}: {
  coluna: Grupo;
  onCriar: (titulo: string) => Promise<unknown>;
}) {
  const [aberto, setAberto] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [enviando, setEnviando] = useState(false);
  if (!aberto) {
    return (
      <Button
        variante="discreto"
        largo
        icone={<Plus size={16} />}
        onClick={() => setAberto(true)}
        className="justify-start"
      >
        Adicionar tarefa<span className="sr-only"> em {coluna.titulo}</span>
      </Button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!titulo.trim()) return;
        setEnviando(true);
        void onCriar(titulo.trim())
          .then(() => setTitulo(''))
          .finally(() => setEnviando(false));
      }}
      className="flex flex-col gap-2"
    >
      <TextField
        id={`nova-tarefa-${coluna.id}`}
        label={`Nova tarefa em ${coluna.titulo}`}
        rotuloOculto
        placeholder="Título da tarefa"
        value={titulo}
        maxLength={200}
        autoFocus
        onChange={(e) => setTitulo(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setAberto(false);
        }}
      />
      <div className="flex gap-2">
        <Button variante="principal" type="submit" carregando={enviando} disabled={!titulo.trim()}>
          Adicionar
        </Button>
        <Button variante="discreto" onClick={() => setAberto(false)}>
          Fechar
        </Button>
      </div>
    </form>
  );
}

/**
 * Quadro: uma coluna por grupo. Arrastar um cartão muda o campo do agrupamento (coluna,
 * situação ou prazo). Pelo teclado: Alt+← / Alt+→ movem o cartão em foco para o grupo ao
 * lado; Alt+↑ / Alt+↓ reordenam dentro da coluna. O menu "Mover para…" faz o mesmo no toque.
 */
export function QuadroKanban({
  grupos,
  modo,
  colunas,
  rotulos,
  hoje,
  fuso,
  podeCriar,
  podeOrganizar,
  onAbrir,
  onConcluir,
  onMover,
  onReordenar,
  onCriar,
  onRenomearColuna,
  onMoverColuna,
  onExcluirColuna,
  onNovaColuna,
}: {
  grupos: Grupo[];
  modo: Agrupamento;
  colunas: Coluna[];
  rotulos: Map<string, Rotulo>;
  hoje: string;
  fuso?: string;
  podeCriar: boolean;
  podeOrganizar: boolean;
  onAbrir: (id: string) => void;
  onConcluir: (t: TarefaDoQuadro) => void;
  onMover: (t: TarefaDoQuadro, destino: string) => void;
  onReordenar: (t: TarefaDoQuadro, posicao: number) => void;
  onCriar: (coluna: string, titulo: string) => Promise<unknown>;
  onRenomearColuna: (c: Coluna) => void;
  onMoverColuna: (c: Coluna, direcao: -1 | 1) => void;
  onExcluirColuna: (c: Coluna, temTarefas: boolean) => void;
  onNovaColuna: () => void;
}) {
  const [sobre, setSobre] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState('');

  const focarDepois = (id: string) =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-tarefa="${id}"] button`)?.focus(),
    );

  const teclado = (t: TarefaDoQuadro, gi: number) => (e: KeyboardEvent<HTMLElement>) => {
    if (!e.altKey || !t.pode_editar) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const alvo = grupos[gi + (e.key === 'ArrowLeft' ? -1 : 1)];
      if (!alvo) return;
      e.preventDefault();
      onMover(t, alvo.id);
      setAnuncio(`"${t.title}" movida para ${alvo.titulo}.`);
      focarDepois(t.id);
    } else if (modo === 'coluna' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const lista = grupos[gi]?.tarefas ?? [];
      const i = lista.findIndex((x) => x.id === t.id);
      const j = i + (e.key === 'ArrowUp' ? -1 : 1);
      if (j < 0 || j >= lista.length) return;
      e.preventDefault();
      const vizinhaA = e.key === 'ArrowUp' ? lista[j - 1] : lista[j];
      const vizinhaB = e.key === 'ArrowUp' ? lista[j] : lista[j + 1];
      onReordenar(t, posicaoEntre(vizinhaA?.position ?? null, vizinhaB?.position ?? null));
      setAnuncio(`"${t.title}" na posição ${j + 1} de ${lista.length}.`);
      focarDepois(t.id);
    }
  };

  const todas = grupos.flatMap((g) => g.tarefas) as TarefaDoQuadro[];

  return (
    <>
      <p className="sr-only" aria-live="polite">
        {anuncio}
      </p>
      <p className="mb-3 text-texto-meta text-tinta-suave">
        Arraste os cartões ou use <kbd className="dado">Alt</kbd> + setas no cartão em foco. No
        celular, use o menu do cartão.
      </p>
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:snap-none">
        {grupos.map((g, gi) => {
          const coluna = modo === 'coluna' ? colunas.find((c) => c.id === g.id) : undefined;
          return (
            <section
              key={g.id}
              aria-labelledby={`grupo-${g.id}`}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes('text/x-tarefa')) return;
                e.preventDefault();
                setSobre(g.id);
              }}
              onDragLeave={() => setSobre((s) => (s === g.id ? null : s))}
              onDrop={(e) => {
                e.preventDefault();
                setSobre(null);
                const id = e.dataTransfer.getData('text/x-tarefa');
                const t = todas.find((x) => x.id === id);
                if (t?.pode_editar) {
                  onMover(t, g.id);
                  setAnuncio(`"${t.title}" movida para ${g.titulo}.`);
                }
              }}
              className={`relative flex w-[17.5rem] shrink-0 snap-start flex-col rounded-painel bg-gelo-2 p-2 transition-colors duration-[var(--duracao-rapida)] ${
                sobre === g.id ? 'ring-2 ring-foco' : ''
              }`}
            >
              <header className="flex min-h-11 items-center gap-2 px-1">
                <h3
                  id={`grupo-${g.id}`}
                  className="min-w-0 flex-1 truncate text-texto-pequeno font-semibold text-tinta"
                >
                  {g.titulo}
                </h3>
                <CountBadge
                  valor={g.tarefas.length}
                  rotulo={g.tarefas.length === 1 ? 'tarefa' : 'tarefas'}
                />
                {coluna && podeOrganizar ? (
                  <Menu
                    rotulo={`Ações da coluna ${g.titulo}`}
                    classeBotao="inline-flex size-11 items-center justify-center rounded-controle text-tinta-suave hover:bg-gelo-3 hover:text-tinta"
                    conteudoDoBotao={<DotsThree size={20} aria-hidden="true" />}
                    itens={[
                      { rotulo: 'Renomear', aoEscolher: () => onRenomearColuna(coluna) },
                      ...(gi > 0
                        ? [
                            {
                              rotulo: 'Mover para a esquerda',
                              aoEscolher: () => onMoverColuna(coluna, -1),
                            },
                          ]
                        : []),
                      ...(gi < grupos.length - 1
                        ? [
                            {
                              rotulo: 'Mover para a direita',
                              aoEscolher: () => onMoverColuna(coluna, 1),
                            },
                          ]
                        : []),
                      { tipo: 'separador' as const },
                      {
                        rotulo: 'Excluir coluna',
                        perigo: true,
                        aoEscolher: () => onExcluirColuna(coluna, g.tarefas.length > 0),
                      },
                    ]}
                  />
                ) : null}
              </header>
              {modo === 'coluna' && podeCriar ? (
                <div className="mb-2">
                  <NovaTarefaNaColuna coluna={g} onCriar={(titulo) => onCriar(g.id, titulo)} />
                </div>
              ) : null}
              <ol className="flex min-h-16 flex-col gap-2" aria-label={`Tarefas em ${g.titulo}`}>
                {g.tarefas.map((t) => (
                  <li key={t.id}>
                    <CartaoDaTarefa
                      tarefa={t as TarefaDoQuadro}
                      rotulos={rotulos}
                      hoje={hoje}
                      fuso={fuso}
                      destinos={grupos
                        .filter((x) => x.id !== g.id)
                        .map((x) => ({ id: x.id, titulo: x.titulo }))}
                      arrastavel={(t as TarefaDoQuadro).pode_editar}
                      onAbrir={() => onAbrir(t.id)}
                      onConcluir={() => onConcluir(t as TarefaDoQuadro)}
                      onMover={(destino) => onMover(t as TarefaDoQuadro, destino)}
                      onTeclaDeMover={teclado(t as TarefaDoQuadro, gi)}
                    />
                  </li>
                ))}
                {g.tarefas.length === 0 ? (
                  <li className="rounded-controle border border-dashed border-linha px-3 py-4 text-center text-texto-meta text-tinta-suave">
                    Nenhuma tarefa
                  </li>
                ) : null}
              </ol>
            </section>
          );
        })}
        {modo === 'coluna' && podeOrganizar && colunas.length < 20 ? (
          <div className="w-[17.5rem] shrink-0 snap-start">
            <Button variante="secundario" largo icone={<Plus size={16} />} onClick={onNovaColuna}>
              Nova coluna
            </Button>
          </div>
        ) : null}
      </div>
    </>
  );
}
