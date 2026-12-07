import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Aviso,
  Button,
  Carregando,
  Checkbox,
  Dialog,
  ErrorState,
  SelectField,
  Tabs,
  TextField,
  useToast,
} from '../../components';
import { DownloadSimple, Plus } from '../../components/icones';
import { mensagemParaUsuario } from '../../lib/db';
import {
  agrupar,
  CORES_ROTULO,
  filtrar,
  lerFiltros,
  mudancaAoMover,
  NOME_COR,
  posicaoEntre,
  PRIORIDADES,
  quantosFiltros,
  ROTULO_PRIORIDADE,
  tarefasEmCsv,
  type Agrupamento,
  type Coluna,
  type CorRotulo,
  type Pessoa,
} from '../../lib/tarefas';
import { useAuth } from '../auth/AuthContext';
import { hojeIsoLocal } from '../reports/reportUtils';
import { CLASSE_ROTULO } from './aparencia';
import { PainelDaTarefa } from './PainelDaTarefa';
import { QuadroKanban } from './QuadroKanban';
import {
  useAcoesDoQuadro,
  useAcoesDosRotulos,
  useAtualizarTarefa,
  useColunas,
  useCriarTarefa,
  usePermissoesDoQuadro,
  useRotulosDoLaboratorio,
  useTarefasDoQuadro,
  type Quadro,
  type TarefaDoQuadro,
} from './tarefasApi';
import { CronogramaDasTarefas, ListaDeTarefas, ResumoDasTarefas } from './VisoesDasTarefas';

type Visao = 'quadro' | 'lista' | 'resumo' | 'cronograma';
const VISOES: Visao[] = ['quadro', 'lista', 'resumo', 'cronograma'];

function baixar(nome: string, conteudo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

function DialogoDeNome({
  titulo,
  rotulo,
  inicial,
  maximo = 60,
  onSalvar,
  onFechar,
}: {
  titulo: string;
  rotulo: string;
  inicial: string;
  maximo?: number;
  onSalvar: (nome: string) => Promise<unknown>;
  onFechar: () => void;
}) {
  const [nome, setNome] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  return (
    <Dialog
      aberto
      onFechar={onFechar}
      titulo={titulo}
      largura="estreita"
      rodape={
        <>
          <Button variante="discreto" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            variante="principal"
            type="submit"
            form="dialogo-de-nome"
            carregando={salvando}
            disabled={!nome.trim()}
          >
            Salvar
          </Button>
        </>
      }
    >
      <form
        id="dialogo-de-nome"
        onSubmit={(e) => {
          e.preventDefault();
          setSalvando(true);
          onSalvar(nome.trim())
            .then(onFechar)
            .catch((er) => setErro(mensagemParaUsuario(er, 'Não foi possível salvar.')))
            .finally(() => setSalvando(false));
        }}
      >
        <TextField
          id="dialogo-nome"
          label={rotulo}
          value={nome}
          maxLength={maximo}
          autoFocus
          error={erro ?? undefined}
          onChange={(e) => setNome(e.target.value)}
        />
      </form>
    </Dialog>
  );
}

function DialogoDeRotulos({ labId, onFechar }: { labId: string; onFechar: () => void }) {
  const rotulos = useRotulosDoLaboratorio(labId);
  const acoes = useAcoesDosRotulos(labId);
  const toast = useToast();
  const [nome, setNome] = useState('');
  const [cor, setCor] = useState<CorRotulo>('PETROLEO');
  return (
    <Dialog
      aberto
      onFechar={onFechar}
      titulo="Rótulos do laboratório"
      descricao="Valem para as tarefas de todos os projetos do laboratório. O nome é obrigatório: a cor nunca aparece sozinha."
      largura="media"
    >
      <ul className="flex flex-wrap gap-2">
        {(rotulos.data ?? []).map((r) => (
          <li
            key={r.id}
            className={`inline-flex items-center gap-1 rounded-selo py-0.5 pr-1 pl-2 text-texto-meta font-medium ${CLASSE_ROTULO[r.color]}`}
          >
            {r.name}
            <button
              type="button"
              aria-label={`Excluir o rótulo ${r.name}`}
              className="inline-flex size-7 items-center justify-center rounded-selo hover:bg-gelo-3"
              onClick={() =>
                acoes.excluir.mutate(r.id, {
                  onError: (e) =>
                    toast.mostrar(mensagemParaUsuario(e, 'Não foi possível excluir.')),
                })
              }
            >
              ×
            </button>
          </li>
        ))}
        {rotulos.data?.length === 0 ? (
          <li className="text-texto-pequeno text-tinta-suave">Nenhum rótulo ainda.</li>
        ) : null}
      </ul>
      <form
        className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_10rem_auto] md:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!nome.trim()) return;
          acoes.criar.mutate(
            { name: nome.trim(), color: cor },
            {
              onSuccess: () => setNome(''),
              onError: (er) => toast.mostrar(mensagemParaUsuario(er, 'Não foi possível criar.')),
            },
          );
        }}
      >
        <TextField
          id="rotulo-nome"
          label="Novo rótulo"
          placeholder="Ex.: Bancada, Campo, Artigo"
          maxLength={40}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <SelectField
          id="rotulo-cor"
          label="Cor"
          value={cor}
          onChange={(e) => setCor(e.target.value as CorRotulo)}
        >
          {CORES_ROTULO.map((c) => (
            <option key={c} value={c}>
              {NOME_COR[c]}
            </option>
          ))}
        </SelectField>
        <Button
          variante="principal"
          type="submit"
          disabled={!nome.trim()}
          carregando={acoes.criar.isPending}
        >
          Criar
        </Button>
      </form>
    </Dialog>
  );
}

/**
 * Quadro de tarefas de um projeto ou de um plano: quadro (Kanban), lista, resumo e cronograma.
 * Visão, agrupamento, filtros e a tarefa aberta ficam na URL (dá para compartilhar o link).
 */
export function QuadroDeTarefas({
  quadro,
  labId,
  fuso,
  atividades = [],
  vigencia = null,
  pessoas,
}: {
  quadro: Quadro;
  labId: string | undefined;
  fuso?: string;
  atividades?: { id: string; title: string }[];
  vigencia?: { inicio: string; fim: string } | null;
  pessoas: Pessoa[];
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [busca, setBusca] = useSearchParams();
  const permissoes = usePermissoesDoQuadro(quadro);
  const colunas = useColunas(quadro);
  const tarefas = useTarefasDoQuadro(quadro);
  const rotulos = useRotulosDoLaboratorio(labId);
  const atualizar = useAtualizarTarefa(quadro);
  const criar = useCriarTarefa(quadro);
  const acoesQuadro = useAcoesDoQuadro(quadro);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [dialogo, setDialogo] = useState<
    | { tipo: 'nova-coluna' }
    | { tipo: 'renomear'; coluna: Coluna }
    | { tipo: 'rotulos' }
    | { tipo: 'nova-tarefa' }
    | null
  >(null);

  const hoje = hojeIsoLocal(new Date(), fuso);
  const visaoDaUrl = busca.get('visao') as Visao | null;
  const visao: Visao = visaoDaUrl && VISOES.includes(visaoDaUrl) ? visaoDaUrl : 'quadro';
  const agrupamentoDaUrl = busca.get('agrupar');
  const modo: Agrupamento =
    agrupamentoDaUrl === 'situacao' || agrupamentoDaUrl === 'prazo' ? agrupamentoDaUrl : 'coluna';
  const filtros = lerFiltros(busca);
  const abertaId = busca.get('tarefa');

  const mudar = (chave: string, valor: string | null) => {
    const nova = new URLSearchParams(busca);
    if (valor === null || valor === '') nova.delete(chave);
    else nova.set(chave, valor);
    setBusca(nova, { replace: true });
  };

  const mapaRotulos = useMemo(
    () => new Map((rotulos.data ?? []).map((r) => [r.id, r])),
    [rotulos.data],
  );
  const todas = tarefas.data ?? [];
  const visiveis = filtrar(todas, filtros, hoje) as TarefaDoQuadro[];
  const listaColunas = colunas.data ?? [];
  const grupos = agrupar(visiveis, modo, listaColunas, hoje);

  if (permissoes.isLoading || colunas.isLoading || tarefas.isLoading) {
    return <Carregando forma="painel" rotulo="Carregando as tarefas…" />;
  }
  if (permissoes.error || colunas.error || tarefas.error) {
    return (
      <ErrorState
        titulo="Não foi possível abrir as tarefas."
        erro={permissoes.error ?? colunas.error ?? tarefas.error}
        onRetry={() => {
          void permissoes.refetch();
          void colunas.refetch();
          void tarefas.refetch();
        }}
      />
    );
  }
  const perms = permissoes.data!;
  const falhou = (e: unknown) => toast.mostrar(mensagemParaUsuario(e, 'Não foi possível salvar.'));
  const posicaoNoFim = (colunaId: string) =>
    posicaoEntre(
      Math.max(0, ...todas.filter((t) => t.bucket_id === colunaId).map((t) => t.position)) || null,
      null,
    );
  const aberta = todas.find((t) => t.id === abertaId) ?? null;
  const n = quantosFiltros(filtros);

  const mover = (t: TarefaDoQuadro, destino: string) => {
    const campos = mudancaAoMover(t, modo, destino, grupos, hoje);
    if (campos) atualizar.mutate({ id: t.id, campos }, { onError: falhou });
  };

  return (
    <>
      {quadro.planId ? (
        <div className="mb-4">
          <Aviso tom="info">
            As tarefas organizam o trabalho do dia a dia. Concluir uma tarefa não é entrega: só
            relatório validado entra no realizado do plano.
          </Aviso>
        </div>
      ) : null}

      {/* No celular os filtros ficam recolhidos: o quadro aparece na primeira tela. */}
      <div className="mb-3 md:hidden">
        <Button
          variante="secundario"
          aria-expanded={filtrosAbertos}
          aria-controls="filtros-tarefas"
          onClick={() => setFiltrosAbertos((v) => !v)}
        >
          {filtrosAbertos ? 'Esconder filtros' : n > 0 ? `Filtros (${n})` : 'Filtros'}
        </Button>
      </div>
      <div
        id="filtros-tarefas"
        className={`mb-4 flex-wrap items-end gap-3 md:flex ${filtrosAbertos ? 'flex' : 'hidden'}`}
      >
        <div className="min-w-48 flex-1">
          <TextField
            id="filtro-busca"
            type="search"
            label="Buscar"
            placeholder="Título ou notas"
            value={filtros.busca}
            onChange={(e) => mudar('q', e.target.value)}
          />
        </div>
        <SelectField
          id="filtro-pessoa"
          label="Responsável"
          value={filtros.responsavel ?? ''}
          onChange={(e) => mudar('pessoa', e.target.value)}
        >
          <option value="">Todos</option>
          {user ? <option value={user.id}>Eu</option> : null}
          <option value="ninguem">Sem responsável</option>
          {pessoas
            .filter((p) => p.id !== user?.id)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
        </SelectField>
        {(rotulos.data ?? []).length > 0 ? (
          <SelectField
            id="filtro-rotulo"
            label="Rótulo"
            value={filtros.rotulo ?? ''}
            onChange={(e) => mudar('rotulo', e.target.value)}
          >
            <option value="">Todos</option>
            {(rotulos.data ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </SelectField>
        ) : null}
        <SelectField
          id="filtro-prioridade"
          label="Prioridade"
          value={filtros.prioridade ?? ''}
          onChange={(e) => mudar('prioridade', e.target.value)}
        >
          <option value="">Todas</option>
          {PRIORIDADES.map((p) => (
            <option key={p} value={p}>
              {ROTULO_PRIORIDADE[p]}
            </option>
          ))}
        </SelectField>
        <div className="flex flex-col gap-1">
          <Checkbox
            id="filtro-atrasadas"
            label="Só atrasadas"
            checked={filtros.soAtrasadas}
            onChange={(e) => mudar('atrasadas', e.target.checked ? '1' : null)}
          />
          <Checkbox
            id="filtro-concluidas"
            label="Esconder concluídas"
            checked={filtros.esconderConcluidas}
            onChange={(e) => mudar('concluidas', e.target.checked ? '0' : null)}
          />
        </div>
        {n > 0 ? (
          <Button
            variante="discreto"
            onClick={() => {
              const nova = new URLSearchParams(busca);
              ['q', 'pessoa', 'rotulo', 'prioridade', 'atrasadas', 'concluidas'].forEach((k) =>
                nova.delete(k),
              );
              setBusca(nova, { replace: true });
            }}
          >
            Limpar {n === 1 ? '1 filtro' : `${n} filtros`}
          </Button>
        ) : null}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {perms.criar && listaColunas.length > 0 ? (
          <Button
            variante="principal"
            icone={<Plus size={18} />}
            onClick={() => setDialogo({ tipo: 'nova-tarefa' })}
          >
            Nova tarefa
          </Button>
        ) : null}
        <Button
          variante="secundario"
          icone={<DownloadSimple size={18} />}
          disabled={visiveis.length === 0}
          onClick={() =>
            baixar(`tarefas-${hoje}.csv`, tarefasEmCsv(visiveis, listaColunas, rotulos.data ?? []))
          }
        >
          Exportar planilha
        </Button>
        {perms.rotulos && labId ? (
          <Button variante="secundario" onClick={() => setDialogo({ tipo: 'rotulos' })}>
            Rótulos
          </Button>
        ) : null}
        <p className="ml-auto text-texto-meta text-tinta-suave" aria-live="polite">
          <span className="dado">{visiveis.length}</span> de{' '}
          <span className="dado">{todas.length}</span> {todas.length === 1 ? 'tarefa' : 'tarefas'}
        </p>
      </div>

      <Tabs
        rotulo="Visões das tarefas"
        idBase="tarefas"
        ativa={visao}
        onMudar={(v) => mudar('visao', v === 'quadro' ? null : v)}
        abas={[
          { id: 'quadro', rotulo: 'Quadro' },
          { id: 'lista', rotulo: 'Lista' },
          { id: 'resumo', rotulo: 'Resumo' },
          { id: 'cronograma', rotulo: 'Cronograma' },
        ]}
      >
        {visao === 'quadro' ? (
          <>
            <div className="mb-3 max-w-xs">
              <SelectField
                id="agrupar"
                label="Agrupar por"
                value={modo}
                onChange={(e) =>
                  mudar('agrupar', e.target.value === 'coluna' ? null : e.target.value)
                }
                hint={
                  modo === 'coluna'
                    ? undefined
                    : modo === 'situacao'
                      ? 'Mover um cartão muda a situação da tarefa.'
                      : 'Mover um cartão muda o prazo da tarefa.'
                }
              >
                <option value="coluna">Coluna</option>
                <option value="situacao">Situação</option>
                <option value="prazo">Prazo</option>
              </SelectField>
            </div>
            {listaColunas.length === 0 ? (
              <p className="text-texto-pequeno text-tinta-suave">
                Este quadro ainda não tem colunas. Quem organiza o quadro (coordenação, orientação
                ou o pesquisador dono do plano) cria as colunas ao abrir.
              </p>
            ) : (
              <QuadroKanban
                grupos={grupos}
                modo={modo}
                colunas={listaColunas}
                rotulos={mapaRotulos}
                hoje={hoje}
                fuso={fuso}
                podeCriar={perms.criar}
                podeOrganizar={perms.organizar}
                onAbrir={(id) => mudar('tarefa', id)}
                onConcluir={(t) =>
                  atualizar.mutate(
                    {
                      id: t.id,
                      campos: { status: t.status === 'CONCLUIDA' ? 'EM_ANDAMENTO' : 'CONCLUIDA' },
                    },
                    { onError: falhou },
                  )
                }
                onMover={mover}
                onReordenar={(t, position) =>
                  atualizar.mutate({ id: t.id, campos: { position } }, { onError: falhou })
                }
                onCriar={(coluna, titulo) =>
                  criar
                    .mutateAsync({
                      title: titulo,
                      bucket_id: coluna,
                      position: posicaoNoFim(coluna),
                    })
                    .catch(falhou)
                }
                onRenomearColuna={(coluna) => setDialogo({ tipo: 'renomear', coluna })}
                onMoverColuna={(coluna, direcao) => {
                  const i = listaColunas.findIndex((c) => c.id === coluna.id);
                  const a = listaColunas[i + direcao];
                  const b = listaColunas[i + direcao * 2];
                  if (!a) return;
                  const posicao =
                    direcao === -1
                      ? posicaoEntre(b?.position ?? null, a.position)
                      : posicaoEntre(a.position, b?.position ?? null);
                  acoesQuadro.alterarColuna.mutate(
                    { id: coluna.id, campos: { position: posicao } },
                    { onError: falhou },
                  );
                }}
                onExcluirColuna={(coluna, temTarefas) => {
                  if (temTarefas) {
                    toast.mostrar(
                      `"${coluna.name}" tem tarefas. Mova ou exclua as tarefas antes de excluir a coluna.`,
                    );
                    return;
                  }
                  acoesQuadro.excluirColuna.mutate(coluna.id, { onError: falhou });
                }}
                onNovaColuna={() => setDialogo({ tipo: 'nova-coluna' })}
              />
            )}
          </>
        ) : visao === 'lista' ? (
          <ListaDeTarefas
            tarefas={visiveis}
            colunas={listaColunas}
            hoje={hoje}
            fuso={fuso}
            onAbrir={(id) => mudar('tarefa', id)}
          />
        ) : visao === 'resumo' ? (
          <ResumoDasTarefas tarefas={visiveis} hoje={hoje} />
        ) : (
          <CronogramaDasTarefas
            tarefas={visiveis}
            colunas={listaColunas}
            hoje={hoje}
            vigencia={vigencia}
          />
        )}
      </Tabs>

      {aberta ? (
        <PainelDaTarefa
          key={aberta.id}
          quadro={quadro}
          tarefa={aberta}
          colunas={listaColunas}
          rotulos={rotulos.data ?? []}
          pessoas={pessoas}
          atividades={atividades}
          permissoes={perms}
          userId={user?.id}
          fuso={fuso}
          posicaoNoFim={posicaoNoFim}
          onFechar={() => mudar('tarefa', null)}
        />
      ) : null}

      {dialogo?.tipo === 'nova-coluna' ? (
        <DialogoDeNome
          titulo="Nova coluna"
          rotulo="Nome da coluna"
          inicial=""
          onFechar={() => setDialogo(null)}
          onSalvar={(name) =>
            acoesQuadro.novaColuna.mutateAsync({
              name,
              position: posicaoEntre(listaColunas.at(-1)?.position ?? null, null),
            })
          }
        />
      ) : null}
      {dialogo?.tipo === 'renomear' ? (
        <DialogoDeNome
          titulo="Renomear coluna"
          rotulo="Nome da coluna"
          inicial={dialogo.coluna.name}
          onFechar={() => setDialogo(null)}
          onSalvar={(name) =>
            acoesQuadro.alterarColuna.mutateAsync({ id: dialogo.coluna.id, campos: { name } })
          }
        />
      ) : null}
      {dialogo?.tipo === 'nova-tarefa' ? (
        <DialogoDeNome
          titulo="Nova tarefa"
          rotulo={`Título (entra em "${listaColunas[0]?.name}")`}
          inicial=""
          maximo={200}
          onFechar={() => setDialogo(null)}
          onSalvar={async (title) => {
            const primeira = listaColunas[0];
            if (!primeira) return;
            const id = await criar.mutateAsync({
              title,
              bucket_id: primeira.id,
              position: posicaoNoFim(primeira.id),
              responsaveis: user && pessoas.some((p) => p.id === user.id) ? [user.id] : [],
            });
            mudar('tarefa', id);
          }}
        />
      ) : null}
      {dialogo?.tipo === 'rotulos' && labId ? (
        <DialogoDeRotulos labId={labId} onFechar={() => setDialogo(null)} />
      ) : null}
    </>
  );
}
