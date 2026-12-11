import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  Carregando,
  EmptyState,
  ErrorState,
  LinkButton,
  MarcaDeConclusao,
  Pagina,
  Section,
  useToast,
} from '../../components';
import { Warning } from '../../components/icones';
import { db, mensagemParaUsuario, unwrap } from '../../lib/db';
import { formatarData } from '../../lib/formatos';
import {
  atrasada,
  grupoDePrazo,
  GRUPOS_DE_PRAZO,
  ROTULO_GRUPO_DE_PRAZO,
  ROTULO_PRIORIDADE,
  type Pessoa,
} from '../../lib/tarefas';
import { useAuth } from '../auth/AuthContext';
import { useLab, useProject, useProjectMembers } from '../lab/labApi';
import { usePlan } from '../plans/planApi';
import { hojeIsoLocal } from '../reports/reportUtils';
import { QuadroDeTarefas } from './QuadroDeTarefas';
import { AtribuirAtividade } from './AtribuirAtividade';
import { useMinhasTarefas, usePessoasDoLaboratorio, type TarefaMinha } from './tarefasApi';
import { Ajuda } from '../ajuda/Ajuda';

function usePessoasAtivas(projectId: string): Pessoa[] {
  const membros = useProjectMembers(projectId);
  return (membros.data ?? [])
    .filter((m) => m.status === 'ACTIVE')
    .map((m) => ({ id: m.user_id, full_name: m.user?.full_name ?? 'Membro' }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR'));
}

/** /planos/:id/tarefas */
export function TarefasDoPlanoPage() {
  const { id = '' } = useParams();
  const plano = usePlan(id);
  const pessoas = usePessoasAtivas(plano.data?.meta.project_id ?? '');
  if (plano.isLoading) return <Carregando forma="pagina" rotulo="Carregando o plano…" />;
  if (plano.error || !plano.data) {
    return (
      <Pagina titulo="Tarefas do plano">
        <ErrorState
          titulo="Não foi possível abrir o plano."
          erro={plano.error}
          onRetry={() => void plano.refetch()}
        />
      </Pagina>
    );
  }
  const { meta, draft } = plano.data;
  return (
    <Pagina
      titulo="Tarefas"
      aoLado={<Ajuda chave="quadro-de-tarefas" nome="Quadro de tarefas" sobreFaixa />}
      tituloDaAba={`Tarefas · ${draft.title || 'Plano'}`}
      trilha={[{ rotulo: 'Plano', para: `/planos/${id}` }, { rotulo: 'Tarefas' }]}
      contexto={
        <>
          {meta.researcher?.full_name ?? ''} · {draft.title.trim() || 'Plano sem título'}
        </>
      }
    >
      <Section titulo="Quadro do plano" primeira>
        <QuadroDeTarefas
          quadro={{ labId: meta.project?.lab_id ?? '', projectId: meta.project_id, planId: id }}
          labId={meta.project?.lab_id}
          fuso={meta.project?.lab?.timezone}
          atividades={draft.activities.map((a) => ({ id: a.id, title: a.title }))}
          vigencia={
            draft.start_date && draft.end_date
              ? { inicio: draft.start_date, fim: draft.end_date }
              : null
          }
          pessoas={pessoas}
        />
      </Section>
    </Pagina>
  );
}

/** /lab/:labId/projetos/:id/tarefas */
export function TarefasDoProjetoPage() {
  const { id = '', labId } = useParams();
  const projeto = useProject(id);
  const pessoas = usePessoasAtivas(id);
  if (projeto.isLoading) return <Carregando forma="pagina" rotulo="Carregando o projeto…" />;
  if (projeto.error || !projeto.data) {
    return (
      <Pagina titulo="Tarefas do projeto">
        <ErrorState
          titulo="Não foi possível abrir o projeto."
          erro={projeto.error}
          onRetry={() => void projeto.refetch()}
        />
      </Pagina>
    );
  }
  const p = projeto.data;
  const lab = labId ?? p.lab_id;
  return (
    <Pagina
      titulo="Tarefas"
      aoLado={<Ajuda chave="quadro-de-tarefas" nome="Quadro de tarefas" sobreFaixa />}
      tituloDaAba={`Tarefas · ${p.code}`}
      trilha={[
        { rotulo: 'Laboratórios', para: '/lab' },
        { rotulo: p.lab?.name ?? 'Laboratório', para: `/lab/${lab}` },
        { rotulo: p.code, para: `/lab/${lab}/projetos/${id}` },
        { rotulo: 'Tarefas' },
      ]}
      contexto={p.title}
    >
      <Section titulo="Quadro do projeto" primeira>
        <QuadroDeTarefas
          quadro={{ labId: p.lab_id, projectId: id, planId: null }}
          labId={p.lab_id}
          fuso={p.lab?.timezone}
          pessoas={pessoas}
        />
      </Section>
    </Pagina>
  );
}

/**
 * /lab/:labId/atividades: "Atividades do laboratório" (Fase 2B, H3), tarefas sem projeto. Vê quem
 * participa do laboratório; cria e atribui a coordenação, a vice e o orientador (aos orientandos).
 */
export function AtividadesDoLaboratorioPage() {
  const { labId = '' } = useParams();
  const lab = useLab(labId);
  const pessoas = usePessoasDoLaboratorio(labId);
  if (lab.isLoading) return <Carregando forma="pagina" rotulo="Carregando o laboratório…" />;
  if (lab.error || !lab.data) {
    return (
      <Pagina titulo="Atividades do laboratório">
        <ErrorState
          titulo="Não foi possível abrir o laboratório."
          erro={lab.error}
          orientacao="Confira se você participa deste laboratório."
          onRetry={() => void lab.refetch()}
        />
      </Pagina>
    );
  }
  return (
    <Pagina
      titulo="Atividades do laboratório"
      aoLado={<Ajuda chave="quadro-de-tarefas" nome="Quadro de tarefas" sobreFaixa />}
      tituloDaAba={`Atividades · ${lab.data.name}`}
      trilha={[{ rotulo: lab.data.name, para: '/' }, { rotulo: 'Atividades do laboratório' }]}
      contexto="Trabalho que não é de um plano nem de um projeto: organização, apoio, eventos."
      atalhos={<AtribuirAtividade labId={labId} sobreFaixa />}
    >
      <Section titulo="Quadro do laboratório" primeira>
        <QuadroDeTarefas
          quadro={{ labId, projectId: null, planId: null }}
          labId={labId}
          fuso={lab.data.timezone}
          pessoas={pessoas.data ?? []}
        />
      </Section>
    </Pagina>
  );
}

function linkDaTarefa(t: TarefaMinha): string {
  if (t.plan_id) return `/planos/${t.plan_id}/tarefas?tarefa=${t.id}`;
  if (!t.project_id) return `/lab/${t.lab_id}/atividades?tarefa=${t.id}`;
  return `/lab/${t.lab_id}/projetos/${t.project_id}/tarefas?tarefa=${t.id}`;
}

/** /tarefas: tudo o que está atribuído a mim, agrupado pelo prazo. */
export function MinhasTarefasPage() {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const minhas = useMinhasTarefas(user?.id);
  const concluir = useMutation({
    mutationFn: async (t: TarefaMinha) => {
      unwrap(
        await db()
          .from('tasks')
          .update({ status: t.status === 'CONCLUIDA' ? 'EM_ANDAMENTO' : 'CONCLUIDA' })
          .eq('id', t.id)
          .select('id')
          .single(),
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['minhas-tarefas'] });
      void qc.invalidateQueries({ queryKey: ['tarefas'] });
    },
    onError: (e) => toast.mostrar(mensagemParaUsuario(e, 'Não foi possível salvar.')),
  });
  const hoje = hojeIsoLocal(new Date());

  return (
    <Pagina
      titulo="Minhas tarefas"
      aoLado={<Ajuda chave="quadro-de-tarefas" nome="Quadro de tarefas" sobreFaixa />}
      contexto="Tudo o que está atribuído a você, de todos os projetos, pelo prazo."
    >
      {minhas.isLoading ? (
        <Carregando forma="lista" rotulo="Carregando suas tarefas…" />
      ) : minhas.error ? (
        <ErrorState
          titulo="Não foi possível carregar suas tarefas."
          erro={minhas.error}
          onRetry={() => void minhas.refetch()}
        />
      ) : (minhas.data ?? []).length === 0 ? (
        <EmptyState
          titulo="Nenhuma tarefa atribuída a você."
          descricao="Quando alguém atribuir uma tarefa a você num quadro de projeto ou de plano, ela aparece aqui."
          acao={
            <LinkButton variante="secundario" to="/planos">
              Ver meus planos
            </LinkButton>
          }
        />
      ) : (
        <>
          <p className="mb-6 text-texto-meta text-tinta-suave">
            Concluir uma tarefa organiza o trabalho, mas não é entrega: o realizado do plano vem só
            dos relatórios validados.
          </p>
          {GRUPOS_DE_PRAZO.map((g, i) => {
            const doGrupo = (minhas.data ?? [])
              .filter((t) => (t.status === 'CONCLUIDA' ? false : grupoDePrazo(t, hoje) === g))
              .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''));
            // "Atrasadas" e "Hoje" aparecem mesmo vazias ("nada atrasado" também é informação).
            if (doGrupo.length === 0 && g !== 'ATRASADAS' && g !== 'HOJE') return null;
            return (
              <Section
                key={g}
                titulo={`${ROTULO_GRUPO_DE_PRAZO[g]} (${doGrupo.length})`}
                primeira={i === 0}
              >
                {doGrupo.length === 0 ? (
                  <p className="text-texto-pequeno text-tinta-suave">
                    {g === 'ATRASADAS' ? 'Nada atrasado.' : 'Nada para hoje.'}
                  </p>
                ) : (
                  <ul className="entrada-escalonada flex flex-col divide-y divide-linha rounded-painel border border-linha bg-gelo-superficie">
                    {doGrupo.map((t) => (
                      <li key={t.id} className="flex items-start gap-2 px-2 py-2">
                        {t.pode_editar ? (
                          <button
                            type="button"
                            onClick={() => concluir.mutate(t)}
                            aria-label={`Concluir "${t.title}"`}
                            title="Concluir"
                            className="inline-flex size-11 shrink-0 items-center justify-center rounded-controle text-tinta-suave transition-transform duration-[var(--duracao-rapida)] ease-saida hover:bg-gelo-2 hover:text-tinta active:scale-[0.94]"
                          >
                            <MarcaDeConclusao
                              situacao={
                                concluir.isPending && concluir.variables?.id === t.id
                                  ? 'andamento'
                                  : t.status === 'CONCLUIDA'
                                    ? 'feito'
                                    : 'pendente'
                              }
                            />
                          </button>
                        ) : null}
                        <div className="min-w-0 flex-1 py-2">
                          <Link
                            to={linkDaTarefa(t)}
                            className="text-texto-pequeno font-medium text-tinta hover:underline"
                          >
                            {t.title}
                          </Link>
                          <p className="text-texto-meta text-tinta-suave">
                            {t.projeto ? (
                              <span className="dado" translate="no">
                                {t.projeto.code}
                              </span>
                            ) : (
                              <span>{t.laboratorio?.name ?? 'Laboratório'}</span>
                            )}
                            {t.plano
                              ? ` · ${t.plano.title || 'Plano sem título'}`
                              : t.projeto
                                ? ' · quadro do projeto'
                                : ' · atividade do laboratório'}
                            {t.priority === 'URGENTE' || t.priority === 'IMPORTANTE'
                              ? ` · ${ROTULO_PRIORIDADE[t.priority]}`
                              : ''}
                          </p>
                        </div>
                        {t.due_date ? (
                          <span
                            className={`shrink-0 py-2 text-texto-meta ${
                              atrasada(t, hoje)
                                ? 'inline-flex items-center gap-1 font-medium text-atrasado-texto'
                                : 'text-tinta-suave'
                            }`}
                          >
                            {atrasada(t, hoje) ? (
                              <>
                                <Warning size={14} aria-hidden="true" />
                                Atrasada ·{' '}
                              </>
                            ) : null}
                            <span className="dado">{formatarData(t.due_date)}</span>
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            );
          })}
        </>
      )}
    </Pagina>
  );
}
