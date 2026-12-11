import { useCallback, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  Aviso,
  Button,
  Carregando,
  Confirmacao,
  ErrorState,
  type EstadoSalvamento,
  IconeStatus,
  LiveStatus,
  MarcaDeConclusao,
  Pagina,
  Panel,
  type PedidoDeConfirmacao,
  StatusTag,
} from '../../components';
import { ArrowLeft, ArrowRight } from '../../components/icones';
import { useClasseDeTela } from '../../components/useClasseDeTela';
import { useIndicador } from '../../components/useIndicador';
import { animar, EASE_SAIDA, movimentoReduzido } from '../../lib/movimento';
import { mensagemParaUsuario } from '../../lib/db';
import { useAuth } from '../auth/AuthContext';
import { CommentsList } from './CommentsList';
import { ComentariosContexto } from './comentariosContexto';
import { backupKey, clearBackup, readBackup } from './localBackup';
import {
  ehEncarregadoDoPlano,
  equipeDoPlano,
  savePlanDiff,
  savePlanEditorLastTab,
  submitPlan,
  useComments,
  usePlan,
  useResolveComment,
  type LoadedPlan,
} from './planApi';
import { PlanTeamPanel } from './PlanTeamPanel';
import { computePlanDiff } from './planDiff';
import {
  TabCronograma,
  TabDadosInstitucionais,
  TabEscopo,
  TabFundamentacao,
  TabMetodologia,
  TabReferencias,
} from './PlanTabs';
import { TABS, type PlanDraft, type ValidationItem } from './planTypes';

/** Fase 2B (H8): a ajuda de cada parte do plano (chaves de textosDeAjuda.ts). */
const AJUDA_DA_PARTE: Record<number, string> = {
  1: chaveDeAjuda('plano-dados'),
  2: chaveDeAjuda('plano-fundamentacao'),
  3: chaveDeAjuda('plano-escopo'),
  4: chaveDeAjuda('plano-metodologia'),
  5: chaveDeAjuda('plano-cronograma'),
  6: chaveDeAjuda('plano-referencias'),
};
import type { FieldComment } from '../../types/domain';
import { useAutosave, type SaveStatus } from './useAutosave';
import { useEngineValidation } from './useEngineValidation';
import { ValidationPanel } from './ValidationPanel';
import { usePlanRole } from './usePlanRole';
import { Ajuda, chaveDeAjuda } from '../ajuda/Ajuda';

const TAB_COMPONENTS = {
  1: TabDadosInstitucionais,
  2: TabFundamentacao,
  3: TabEscopo,
  4: TabMetodologia,
  5: TabCronograma,
  6: TabReferencias,
} as const;

const ESTADO_SALVAMENTO: Record<SaveStatus, EstadoSalvamento> = {
  idle: 'ocioso',
  pending: 'salvando',
  saving: 'salvando',
  saved: 'salvo',
  offline: 'local',
  error: 'erro',
};

export function PlanEditorPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const plano = usePlan(id);
  // Busca os comentários junto com o plano (e não depois dele): num plano devolvido para
  // ajustes, eles apareciam acima e ao lado dos campos depois que o editor já estava na tela,
  // empurrando o texto que a pessoa estava lendo.
  const comentarios = useComments(id);
  const papel = usePlanRole(plano.data?.meta);
  const [enviado, setEnviado] = useState(false);

  const esperandoComentarios =
    plano.data?.meta.status === 'NEEDS_REVISION' && comentarios.isLoading;
  if (plano.isLoading || esperandoComentarios || (plano.data && papel.carregando))
    return <Carregando forma="pagina" rotulo="Abrindo o plano…" />;
  if (plano.error || !plano.data) {
    return (
      <Pagina titulo="Editar plano">
        <ErrorState
          titulo="Não foi possível abrir o plano."
          erro={plano.error}
          onRetry={() => void plano.refetch()}
        />
      </Pagina>
    );
  }
  const { meta } = plano.data;
  const comoBolsista =
    ehEncarregadoDoPlano(meta, user?.id) &&
    (meta.status === 'DRAFT' || meta.status === 'NEEDS_REVISION');
  // Fase 2B (H1.2): a coordenação edita o plano de outra pessoa em qualquer situação.
  const comoCoordenacao = !comoBolsista && papel.comoCoordenacao;
  if (!comoBolsista && !comoCoordenacao && !enviado)
    return <Navigate to={`/planos/${id}`} replace />;

  return (
    <Editor
      key={meta.id}
      loaded={plano.data}
      comoCoordenacao={comoCoordenacao}
      onEnviado={() => setEnviado(true)}
    />
  );
}

type SituacaoDaParte = 'completo' | 'incompleto' | 'comentario' | 'desconhecido';

const ROTULO_PARTE: Record<SituacaoDaParte, string> = {
  completo: 'Completo',
  incompleto: 'Incompleto',
  comentario: 'Com comentário',
  desconhecido: '',
};

function Editor({
  loaded,
  comoCoordenacao,
  onEnviado,
}: {
  loaded: LoadedPlan;
  comoCoordenacao: boolean;
  onEnviado: () => void;
}) {
  const { meta } = loaded;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const chave = backupKey(meta.id);
  const [draft, setDraft] = useState<PlanDraft>(loaded.draft);
  const salvo = useRef<PlanDraft>(loaded.draft);
  const [aba, setAba] = useState(1);
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);
  const larga = useClasseDeTela() === 'expandida';
  const abasRef = useRef<Record<number, HTMLButtonElement | null>>({});
  const listaDeAbas = useRef<HTMLDivElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  // Para que lado a parte nova entra: da direita quando avança, da esquerda quando volta.
  const direcao = useRef(0);
  const mudarAba = useCallback(
    (proximaAba: number) => {
      setAba((atual) => {
        direcao.current = Math.sign(proximaAba - atual);
        return proximaAba;
      });
      void savePlanEditorLastTab(meta.id, proximaAba).catch(() => undefined);
    },
    [meta.id],
  );
  const [envio, setEnvio] = useState<{ erros: ValidationItem[]; erro?: unknown } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [backupLocal, setBackupLocal] = useState(() => {
    const b = readBackup<PlanDraft>(chave);
    return b && !b.synced && b.updatedAt > Date.parse(meta.updated_at) ? b : null;
  });

  const save = useCallback(
    async (valor: PlanDraft) => {
      const diff = computePlanDiff(salvo.current, valor);
      await savePlanDiff(meta.id, diff);
      salvo.current = valor;
      // Marca as listas como desatualizadas sem buscar de novo agora (evita uma requisição por gravação).
      void qc.invalidateQueries({ queryKey: ['plano', meta.id], refetchType: 'none' });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'], refetchType: 'none' });
    },
    [meta.id, qc],
  );
  const autosave = useAutosave({ value: draft, save, backupKey: chave });
  const { estado } = useEngineValidation(draft);
  const comentarios = useComments(meta.id);
  const resolver = useResolveComment(meta.id);
  const pendentesPorAba = useMemo(() => {
    const mapa = new Map<number, number>();
    for (const c of comentarios.data ?? [])
      if (!c.resolved) mapa.set(c.tab, (mapa.get(c.tab) ?? 0) + 1);
    return mapa;
  }, [comentarios.data]);
  const errosPorAba = useMemo(() => {
    const mapa = new Map<number, number>();
    const erros = envio?.erros ?? (estado.kind === 'pronto' ? estado.result.erros : []);
    for (const e of erros) mapa.set(e.aba, (mapa.get(e.aba) ?? 0) + 1);
    return mapa;
  }, [estado, envio]);
  const verificado = estado.kind === 'pronto' || Boolean(envio?.erros.length);

  // Comentários por campo (aparecem junto do campo); os gerais ficam no topo da parte.
  const contextoComentarios = useMemo(() => {
    const porCampo = new Map<string, FieldComment[]>();
    for (const c of comentarios.data ?? []) {
      if (!c.field) continue;
      porCampo.set(c.field, [...(porCampo.get(c.field) ?? []), c]);
    }
    return {
      porCampo,
      onResolver: (cid: string, resolved: boolean) => resolver.mutate({ id: cid, resolved }),
    };
  }, [comentarios.data, resolver]);

  const situacaoDaParte = (n: number): SituacaoDaParte => {
    if ((pendentesPorAba.get(n) ?? 0) > 0) return 'comentario';
    if ((errosPorAba.get(n) ?? 0) > 0) return 'incompleto';
    return verificado ? 'completo' : 'desconhecido';
  };

  const irPara = (item: ValidationItem) => {
    mudarAba(item.aba);
    requestAnimationFrame(() => document.getElementById(`campo-${item.campo}`)?.focus());
  };

  const enviar = async () => {
    setEnviando(true);
    setEnvio(null);
    try {
      await autosave.flush();
      const res = await submitPlan(meta.id);
      if (!res.ok) {
        setEnvio({ erros: res.erros });
        const primeiro = res.erros[0];
        if (primeiro) irPara(primeiro);
        return;
      }
      clearBackup(chave);
      onEnviado();
      navigate(`/planos/${meta.id}`, {
        replace: true,
        state: { aviso: 'Plano enviado para homologação.' },
      });
      void qc.invalidateQueries({ queryKey: ['plano', meta.id] });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
    } catch (e) {
      setEnvio({ erros: [], erro: e });
    } finally {
      setEnviando(false);
    }
  };

  const aoTeclarNasAbas = (e: KeyboardEvent) => {
    const passo =
      e.key === 'ArrowDown' || e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
          ? -1
          : 0;
    let proxima = 0;
    if (passo) proxima = ((aba - 1 + passo + TABS.length) % TABS.length) + 1;
    else if (e.key === 'Home') proxima = 1;
    else if (e.key === 'End') proxima = TABS.length;
    if (!proxima) return;
    e.preventDefault();
    mudarAba(proxima);
    abasRef.current[proxima]?.focus();
  };

  // O destaque da parte ativa desliza: um bloco na lista lateral (desktop), um sublinhado nas
  // abas roláveis (celular e tablet).
  const destaque = useIndicador<HTMLSpanElement>(
    listaDeAbas,
    () => abasRef.current[aba],
    () => (larga ? 'bloco' : 'sublinhado'),
    [aba, larga, verificado],
  );
  useLayoutEffect(() => {
    const lado = direcao.current;
    direcao.current = 0;
    if (!lado) return;
    // Quem troca de parte lá embaixo ("Próxima parte") começa a parte nova do início, não do
    // meio. No celular, volta até as abas (abaixo do topo fixo); no computador, até o painel.
    const alvo = larga ? painel.current : listaDeAbas.current;
    if (alvo && alvo.getBoundingClientRect().top < (larga ? 0 : 56)) {
      alvo.scrollIntoView({ block: 'start', behavior: movimentoReduzido() ? 'auto' : 'smooth' });
    }
    animar(
      painel.current,
      [
        { opacity: 0, transform: `translateX(${lado * 16}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 260, easing: EASE_SAIDA },
    );
  }, [aba, larga]);

  const TabAtual = TAB_COMPONENTS[aba as keyof typeof TAB_COMPONENTS];
  const gerais = (comentarios.data ?? []).filter((c) => c.tab === aba && !c.field);
  const projectLabel = meta.project ? `${meta.project.code} · ${meta.project.title}` : '';
  const tituloAtual = TABS.find((t) => t.n === aba)?.titulo ?? '';
  const salvamento = ESTADO_SALVAMENTO[autosave.status];
  const ultimaParte = aba === TABS.length;
  const concluirComoCoordenacao = () => {
    void autosave
      .flush()
      .then(() => {
        clearBackup(chave);
        return qc.invalidateQueries({ queryKey: ['permissoes-plano', meta.id] });
      })
      .then(() => qc.invalidateQueries({ queryKey: ['plano', meta.id] }))
      .then(() => navigate(`/planos/${meta.id}#plano-coordenacao`));
  };
  const botaoEnviar = comoCoordenacao ? (
    <Button variante="vez" onClick={concluirComoCoordenacao}>
      Concluir edição
    </Button>
  ) : (
    <Button variante="vez" onClick={() => void enviar()} carregando={enviando}>
      Enviar para homologação
    </Button>
  );

  return (
    <Pagina
      titulo={draft.title.trim() || 'Plano sem título'}
      tituloDaAba="Editar plano"
      trilha={[
        { rotulo: 'Meus planos', para: '/planos' },
        { rotulo: 'Plano', para: `/planos/${meta.id}` },
        { rotulo: 'Editar' },
      ]}
      aoLado={<StatusTag plano={meta.status} />}
      contexto={
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{projectLabel}</span>
          {/* Largura reservada: "Salvando…" e "Plano salvo às 14:32" se alternam a cada
              salvamento e, sem isto, ora cabiam na linha, ora desciam e empurravam a página. */}
          <div className="min-w-44">
            <LiveStatus
              estado={salvamento}
              rotulo="Plano"
              salvoEm={autosave.lastSavedAt ? new Date(autosave.lastSavedAt) : null}
              sobreFaixa
            />
          </div>
        </div>
      }
      acoes={
        <Button
          variante="secundario"
          sobreFaixa
          onClick={() => {
            void autosave
              .flush()
              .then(() => qc.invalidateQueries({ queryKey: ['plano', meta.id] }))
              .then(() => navigate(`/planos/${meta.id}`));
          }}
        >
          Pré-visualizar
        </Button>
      }
      // Na última parte, o envio fica no fim dela (onde a pessoa termina), não lá no topo.
      acaoPrincipal={ultimaParte ? undefined : botaoEnviar}
    >
      <ComentariosContexto.Provider value={contextoComentarios}>
        {comoCoordenacao ? (
          <div className="mb-6">
            <Aviso tom="info" titulo="Editando como coordenação">
              {meta.status === 'DRAFT' || meta.status === 'NEEDS_REVISION'
                ? 'As mudanças são salvas no plano do bolsista enquanto você escreve.'
                : 'O plano já está homologado. Ao concluir, registre a alteração com o motivo: ela vira uma nova versão e o bolsista recebe um aviso para dar ciência.'}
            </Aviso>
          </div>
        ) : null}
        {backupLocal ? (
          <div className="mb-6">
            <Aviso tom="atencao" titulo="Há alterações neste aparelho">
              <p>
                Este aparelho tem alterações mais recentes que ainda não foram salvas no servidor.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    setDraft(backupLocal.data);
                    setBackupLocal(null);
                  }}
                >
                  Restaurar rascunho deste aparelho
                </Button>
                <Button
                  variante="secundario"
                  onClick={() =>
                    setConfirmacao({
                      titulo: 'Descartar as alterações deste aparelho?',
                      texto:
                        'Fica valendo a versão salva no servidor. As alterações guardadas neste aparelho são apagadas.',
                      rotulo: 'Descartar alterações',
                      acao: async () => {
                        clearBackup(chave);
                        setBackupLocal(null);
                      },
                    })
                  }
                >
                  Descartar
                </Button>
              </div>
            </Aviso>
          </div>
        ) : null}

        {envio && (envio.erros.length > 0 || envio.erro) ? (
          <div className="mb-6">
            {envio.erro ? (
              <ErrorState
                compacto
                titulo="Não foi possível enviar o plano."
                erro={envio.erro}
                orientacao={mensagemParaUsuario(
                  envio.erro,
                  'Suas alterações estão salvas. Verifique a conexão e tente de novo.',
                )}
                onRetry={() => void enviar()}
              />
            ) : (
              <Aviso tom="erro" titulo="O plano ainda não pode ser enviado">
                Faltam {envio.erros.length} {envio.erros.length === 1 ? 'pendência' : 'pendências'}.
                Veja a lista de verificação.
              </Aviso>
            )}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
          {/* Lista de tarefas (padrão GOV.UK) no desktop; abas roláveis no celular. */}
          <div className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
            <div
              ref={listaDeAbas}
              role="tablist"
              aria-label="Partes do plano"
              onKeyDown={aoTeclarNasAbas}
              className="relative -mx-4 flex scroll-mt-16 snap-x gap-1 overflow-x-auto border-b border-linha px-4 lg:mx-0 lg:flex-col lg:gap-0 lg:overflow-visible lg:border-b-0 lg:border-t lg:px-0"
            >
              <span
                ref={destaque}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 opacity-0 transition-[transform,width,height] duration-[var(--duracao-lenta)] ease-movimento max-lg:top-auto max-lg:bottom-0 max-lg:h-0.5 max-lg:w-px max-lg:origin-left max-lg:bg-petroleo lg:bg-pessego-tint lg:before:absolute lg:before:inset-y-2 lg:before:left-0 lg:before:w-0.75 lg:before:rounded-pilula lg:before:bg-petroleo"
              />
              {TABS.map((t) => {
                const sit = situacaoDaParte(t.n);
                const ativa = aba === t.n;
                return (
                  <button
                    key={t.n}
                    ref={(el) => {
                      abasRef.current[t.n] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`aba-${t.n}`}
                    aria-selected={ativa}
                    aria-controls="painel-aba"
                    tabIndex={ativa ? 0 : -1}
                    onClick={() => mudarAba(t.n)}
                    className={`relative flex min-h-11 shrink-0 snap-start items-center gap-2 px-3 text-left text-texto-pequeno whitespace-nowrap transition-colors duration-(--duracao-rapida) focus-visible:-outline-offset-2 lg:min-h-14 lg:flex-col lg:items-start lg:justify-center lg:gap-0.5 lg:py-2 lg:border-b lg:border-linha lg:whitespace-normal ${
                      ativa
                        ? 'border-b-2 border-transparent font-semibold text-tinta lg:border-b lg:border-linha'
                        : 'border-b-2 border-transparent font-medium text-tinta-suave hover:text-tinta lg:border-b lg:border-linha lg:hover:bg-gelo-2'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {/* Número num anel tracejado; quando a parte fica completa, os traços
                          se fundem e o visto se desenha (a marca do StatusMark). */}
                      <span
                        aria-hidden="true"
                        className={`inline-grid size-7 shrink-0 place-items-center ${
                          sit === 'comentario'
                            ? 'text-ajuste-texto'
                            : sit === 'incompleto'
                              ? 'text-atrasado-texto'
                              : ativa
                                ? 'text-petroleo'
                                : 'text-tinta-suave'
                        }`}
                      >
                        <MarcaDeConclusao
                          situacao={sit === 'completo' ? 'feito' : 'pendente'}
                          tamanho={28}
                          className="col-start-1 row-start-1"
                        />
                        <span
                          className={`dado col-start-1 row-start-1 text-texto-meta transition-opacity duration-[var(--duracao-media)] ${
                            sit === 'completo' ? 'opacity-0' : ''
                          }`}
                        >
                          {t.n}
                        </span>
                      </span>
                      <span>
                        <span className="sr-only">{t.n}. </span>
                        {t.titulo}
                      </span>
                    </span>
                    {/* A marca ocupa o lugar desde o início (invisível até a verificação):
                        quando chegava, cada parte crescia e a lista inteira descia. */}
                    {sit === 'desconhecido' ? (
                      <span
                        aria-hidden="true"
                        className="invisible inline-flex items-center gap-1 text-texto-meta"
                      >
                        <IconeStatus nome="CircleDashed" size={14} />
                        <span className="hidden lg:inline">{ROTULO_PARTE.incompleto}</span>
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 text-texto-meta font-medium ${
                          sit === 'completo'
                            ? 'text-petroleo-link'
                            : sit === 'comentario'
                              ? 'text-ajuste-texto'
                              : 'text-atrasado-texto'
                        }`}
                      >
                        <span className="sr-only">, </span>
                        <IconeStatus
                          nome={
                            sit === 'completo'
                              ? 'CheckCircle'
                              : sit === 'comentario'
                                ? 'PencilSimpleLine'
                                : 'CircleDashed'
                          }
                          size={14}
                        />
                        <span className="hidden lg:inline">{ROTULO_PARTE[sit]}</span>
                        <span className="sr-only lg:hidden">{ROTULO_PARTE[sit]}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {larga ? <ValidationPanel estado={estado} onIr={irPara} /> : null}
          </div>

          <div className="min-w-0">
            <Panel tom="superficie" as="div" className="sm:p-6">
              <div
                ref={painel}
                id="painel-aba"
                role="tabpanel"
                aria-labelledby={`aba-${aba}`}
                className="scroll-mt-12"
              >
                <div className="mb-5 flex items-center gap-2">
                  <h2 className="text-titulo-secao font-semibold text-tinta">
                    {aba}. {tituloAtual}
                  </h2>
                  <Ajuda chave={AJUDA_DA_PARTE[aba] ?? 'plano-dados'} nome={tituloAtual} />
                </div>
                {gerais.length > 0 ? (
                  <Panel tom="ajuste" as="div" className="mb-5">
                    <p className="mb-2 text-texto-pequeno font-semibold text-ajuste-texto">
                      Comentários da revisão nesta parte
                    </p>
                    <CommentsList
                      comentarios={gerais}
                      podeResolver
                      onResolver={(cid, resolved) => resolver.mutate({ id: cid, resolved })}
                    />
                  </Panel>
                ) : null}
                <TabAtual
                  draft={draft}
                  onChange={setDraft}
                  projectLabel={projectLabel}
                  equipe={equipeDoPlano(meta)}
                />
                {aba === 1 ? (
                  <div className="mt-6">
                    <PlanTeamPanel meta={meta} podeGerenciar />
                  </div>
                ) : null}
              </div>
              <div className="mt-8 flex flex-wrap justify-between gap-2 border-t border-linha pt-4">
                <Button
                  variante="secundario"
                  icone={<ArrowLeft size={16} />}
                  disabled={aba === 1}
                  onClick={() => mudarAba(aba - 1)}
                >
                  Parte anterior
                </Button>
                {ultimaParte ? (
                  botaoEnviar
                ) : (
                  <Button variante="secundario" onClick={() => mudarAba(aba + 1)}>
                    Próxima parte
                    <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                )}
              </div>
            </Panel>
            {larga ? null : (
              <div className="mt-8">
                <ValidationPanel estado={estado} onIr={irPara} />
              </div>
            )}
          </div>
        </div>
      </ComentariosContexto.Provider>
      <Confirmacao pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
    </Pagina>
  );
}
