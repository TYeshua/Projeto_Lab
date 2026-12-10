import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { db, erroDoBanco, erroParaUsuario, unwrap } from '../../lib/db';
import { modoDemonstracao } from '../../lib/supabase';
import type {
  Coluna,
  PrioridadeTarefa,
  Rotulo,
  SituacaoTarefa,
  Tarefa,
  CorRotulo,
} from '../../lib/tarefas';

export const BUCKET_TAREFAS = 'tarefas';
const TAMANHO_MAXIMO = 5 * 1024 * 1024;
const TIPOS_ACEITOS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Quadro de tarefas: do plano, do projeto ou, sem projeto, do laboratório (Fase 2B, H3:
 * "Atividades do laboratório").
 */
export interface Quadro {
  labId: string;
  projectId: string | null;
  planId: string | null;
}

export interface PermissoesDoQuadro {
  ver: boolean;
  criar: boolean;
  organizar: boolean;
  comentar: boolean;
  rotulos: boolean;
}

/** Tarefa como chega do banco (com os relacionamentos embutidos). */
export interface LinhaDeTarefa extends Omit<
  Tarefa,
  'responsaveis' | 'rotulos' | 'itens' | 'anexos' | 'imagem' | 'comentarios'
> {
  pode_editar: boolean;
  pode_gerenciar: boolean;
  task_assignees?: { profile: { id: string; full_name: string } | null }[];
  task_label_links?: { label_id: string }[];
  task_checklist_items?: { done: boolean }[];
  task_attachments?: { mime_type: string; storage_path: string; created_at: string }[];
  task_comments?: { count: number }[];
}

export type TarefaDoQuadro = Tarefa & { pode_editar: boolean; pode_gerenciar: boolean };

const SELECAO_TAREFA = [
  'id,project_id,plan_id,bucket_id,activity_id,title,notes,status,priority,start_date,due_date',
  'position,created_by,created_at,completed_at,pode_editar,pode_gerenciar',
  'task_assignees(profile:profiles!task_assignees_profile_id_fkey(id,full_name))',
  'task_label_links(label_id)',
  'task_checklist_items(done)',
  'task_attachments(mime_type,storage_path,created_at)',
  'task_comments(count)',
].join(',');

export function deLinha(l: LinhaDeTarefa): TarefaDoQuadro {
  const itens = l.task_checklist_items ?? [];
  const imagens = (l.task_attachments ?? [])
    .filter((a) => a.mime_type.startsWith('image/'))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  return {
    id: l.id,
    project_id: l.project_id,
    plan_id: l.plan_id,
    bucket_id: l.bucket_id,
    activity_id: l.activity_id,
    title: l.title,
    notes: l.notes,
    status: l.status,
    priority: l.priority,
    start_date: l.start_date,
    due_date: l.due_date,
    position: l.position,
    created_by: l.created_by,
    created_at: l.created_at,
    completed_at: l.completed_at,
    pode_editar: l.pode_editar,
    pode_gerenciar: l.pode_gerenciar,
    responsaveis: (l.task_assignees ?? [])
      .map((a) => a.profile)
      .filter((p): p is { id: string; full_name: string } => Boolean(p))
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR')),
    rotulos: (l.task_label_links ?? []).map((x) => x.label_id),
    itens: { total: itens.length, feitos: itens.filter((i) => i.done).length },
    anexos: (l.task_attachments ?? []).length,
    imagem: imagens[0]?.storage_path ?? null,
    comentarios: l.task_comments?.[0]?.count ?? 0,
  };
}

const chaves = {
  quadro: (q: Quadro) =>
    ['tarefas', q.projectId ?? `lab:${q.labId}`, q.planId ?? 'projeto'] as const,
  colunas: (q: Quadro) =>
    ['tarefas-colunas', q.projectId ?? `lab:${q.labId}`, q.planId ?? 'projeto'] as const,
  permissoes: (q: Quadro) =>
    ['tarefas-permissoes', q.projectId ?? `lab:${q.labId}`, q.planId ?? 'projeto'] as const,
  rotulos: (labId: string) => ['tarefas-rotulos', labId] as const,
  detalhe: (id: string) => ['tarefa', id] as const,
  minhas: ['minhas-tarefas'] as const,
};

export function usePermissoesDoQuadro(q: Quadro, ativo = true) {
  return useQuery({
    queryKey: chaves.permissoes(q),
    enabled: ativo && Boolean(q.projectId ?? q.labId),
    queryFn: async () =>
      unwrap(
        q.projectId
          ? await db().rpc('my_task_board_permissions', {
              p_project: q.projectId,
              p_plan: q.planId,
            })
          : await db().rpc('my_lab_task_board_permissions', { p_lab: q.labId }),
      ) as PermissoesDoQuadro,
  });
}

/** Colunas do quadro; um quadro novo ganha "A fazer", "Fazendo" e "Feito". */
export function useColunas(q: Quadro, ativo = true) {
  return useQuery({
    queryKey: chaves.colunas(q),
    enabled: ativo && Boolean(q.projectId ?? q.labId),
    queryFn: async () =>
      (
        unwrap(
          q.projectId
            ? await db().rpc('ensure_task_board', { p_project: q.projectId, p_plan: q.planId })
            : await db().rpc('ensure_lab_task_board', { p_lab: q.labId }),
        ) as Coluna[]
      ).sort((a, b) => a.position - b.position),
  });
}

export function useTarefasDoQuadro(q: Quadro, ativo = true) {
  return useQuery({
    queryKey: chaves.quadro(q),
    enabled: ativo && Boolean(q.projectId ?? q.labId),
    queryFn: async () => {
      let consulta = q.projectId
        ? db().from('tasks').select(SELECAO_TAREFA).eq('project_id', q.projectId)
        : db().from('tasks').select(SELECAO_TAREFA).eq('lab_id', q.labId).is('project_id', null);
      consulta = q.planId ? consulta.eq('plan_id', q.planId) : consulta.is('plan_id', null);
      const linhas = unwrap(await consulta.range(0, 1999)) as unknown as LinhaDeTarefa[];
      return linhas.map(deLinha);
    },
  });
}

export function useRotulosDoLaboratorio(labId: string | undefined) {
  return useQuery({
    queryKey: chaves.rotulos(labId ?? ''),
    enabled: Boolean(labId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('lab_task_labels')
          .select('id,lab_id,name,color')
          .eq('lab_id', labId)
          .order('name'),
      ) as Rotulo[],
  });
}

export interface TarefaMinha extends TarefaDoQuadro {
  lab_id: string;
  laboratorio: { id: string; name: string } | null;
  projeto: { id: string; code: string; title: string; lab_id: string } | null;
  plano: { id: string; title: string } | null;
}

/** Minhas tarefas: tudo o que está atribuído a mim, de qualquer projeto. */
export function useMinhasTarefas(userId: string | undefined) {
  return useQuery({
    queryKey: [...chaves.minhas, userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const linhas = unwrap(
        await db()
          .from('tasks')
          .select(
            `${SELECAO_TAREFA},lab_id,laboratorio:laboratories(id,name),eu:task_assignees!inner(profile_id),projeto:umbrella_projects(id,code,title,lab_id),plano:work_plans(id,title)`,
          )
          .eq('eu.profile_id', userId)
          .range(0, 999),
      ) as unknown as (LinhaDeTarefa &
        Pick<TarefaMinha, 'lab_id' | 'laboratorio' | 'projeto' | 'plano'>)[];
      return linhas.map((l) => ({
        ...deLinha(l),
        lab_id: l.lab_id,
        laboratorio: l.laboratorio,
        projeto: l.projeto,
        plano: l.plano,
      }));
    },
  });
}

/**
 * Fase 2B (H3): a quem a pessoa atual pode atribuir uma atividade do laboratório (a coordenação,
 * a qualquer membro ativo; o orientador, aos orientandos e a si).
 */
export function usePessoasDoLaboratorio(labId: string | undefined) {
  return useQuery({
    queryKey: ['pessoas-atribuiveis', labId],
    enabled: Boolean(labId),
    queryFn: async () =>
      (
        (unwrap(await db().rpc('lab_assignable_people', { p_lab: labId })) as
          { user_id: string; full_name: string; role_label: string }[] | null) ?? []
      )
        .map((p) => ({ id: p.user_id, full_name: p.full_name, papel: p.role_label }))
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR')),
  });
}

// ------------------------------------------------------------ mutações

function invalidarQuadro(qc: ReturnType<typeof useQueryClient>, q: Quadro) {
  void qc.invalidateQueries({ queryKey: chaves.quadro(q) });
  void qc.invalidateQueries({ queryKey: chaves.minhas });
}

export interface NovaTarefa {
  title: string;
  bucket_id: string;
  due_date?: string | null;
  priority?: PrioridadeTarefa;
  position: number;
  responsaveis?: string[];
}

export function useCriarTarefa(q: Quadro) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (n: NovaTarefa) => {
      const criada = unwrap(
        await db()
          .from('tasks')
          .insert({
            lab_id: q.labId,
            project_id: q.projectId,
            plan_id: q.planId,
            bucket_id: n.bucket_id,
            title: n.title,
            due_date: n.due_date ?? null,
            priority: n.priority ?? 'MEDIA',
            position: n.position,
          })
          .select('id')
          .single(),
      ) as { id: string };
      if (n.responsaveis?.length) {
        unwrap(
          await db()
            .from('task_assignees')
            .insert(n.responsaveis.map((profile_id) => ({ task_id: criada.id, profile_id }))),
        );
      }
      return criada.id;
    },
    onSuccess: () => invalidarQuadro(qc, q),
  });
}

export type CamposEditaveis = Partial<{
  title: string;
  notes: string | null;
  status: SituacaoTarefa;
  priority: PrioridadeTarefa;
  start_date: string | null;
  due_date: string | null;
  bucket_id: string;
  position: number;
  activity_id: string | null;
}>;

/** Atualiza a tarefa já na tela (arrastar e concluir respondem na hora) e confirma no banco. */
export function useAtualizarTarefa(q: Quadro) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, campos }: { id: string; campos: CamposEditaveis }) => {
      unwrap(await db().from('tasks').update(campos).eq('id', id).select('id').single());
    },
    onMutate: async ({ id, campos }) => {
      await qc.cancelQueries({ queryKey: chaves.quadro(q) });
      const antes = qc.getQueryData<TarefaDoQuadro[]>(chaves.quadro(q));
      qc.setQueryData<TarefaDoQuadro[]>(chaves.quadro(q), (lista) =>
        lista?.map((t) => (t.id === id ? { ...t, ...campos } : t)),
      );
      return { antes };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.antes) qc.setQueryData(chaves.quadro(q), ctx.antes);
    },
    onSettled: (_d, _e, v) => {
      invalidarQuadro(qc, q);
      void qc.invalidateQueries({ queryKey: chaves.detalhe(v.id) });
    },
  });
}

export function useExcluirTarefa(q: Quadro) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      // Arquivos primeiro: o banco não apaga objetos do Storage sozinho.
      const anexos = unwrap(
        await db().from('task_attachments').select('storage_path').eq('task_id', id),
      ) as { storage_path: string }[];
      if (anexos.length > 0 && !modoDemonstracao) {
        const { error } = await db()
          .storage.from(BUCKET_TAREFAS)
          .remove(anexos.map((a) => a.storage_path));
        if (error) throw erroDoBanco(error);
      }
      unwrap(await db().from('tasks').delete().eq('id', id).select('id').single());
    },
    onSuccess: () => invalidarQuadro(qc, q),
  });
}

// ------------------------------------------------------------ detalhe

export interface DetalheDaTarefa {
  itens: { id: string; title: string; done: boolean; position: number }[];
  comentarios: {
    id: string;
    body: string;
    created_at: string;
    edited_at: string | null;
    author_id: string;
    autor: { full_name: string } | null;
  }[];
  anexos: {
    id: string;
    storage_path: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
    created_at: string;
  }[];
}

export function useDetalheDaTarefa(id: string | null) {
  return useQuery({
    queryKey: chaves.detalhe(id ?? ''),
    enabled: Boolean(id),
    queryFn: async (): Promise<DetalheDaTarefa> => {
      const [itens, comentarios, anexos] = await Promise.all([
        db()
          .from('task_checklist_items')
          .select('id,title,done,position')
          .eq('task_id', id)
          .order('position'),
        db()
          .from('task_comments')
          .select(
            'id,body,created_at,edited_at,author_id,autor:profiles!task_comments_author_id_fkey(full_name)',
          )
          .eq('task_id', id)
          .order('created_at'),
        db()
          .from('task_attachments')
          .select('id,storage_path,file_name,mime_type,size_bytes,created_at')
          .eq('task_id', id)
          .order('created_at'),
      ]);
      return {
        itens: unwrap(itens) as DetalheDaTarefa['itens'],
        comentarios: unwrap(comentarios) as unknown as DetalheDaTarefa['comentarios'],
        anexos: unwrap(anexos) as DetalheDaTarefa['anexos'],
      };
    },
  });
}

/** Ações do painel de detalhes; cada uma atualiza o painel e o cartão. */
export function useAcoesDaTarefa(q: Quadro, taskId: string) {
  const qc = useQueryClient();
  const depois = () => {
    void qc.invalidateQueries({ queryKey: chaves.detalhe(taskId) });
    invalidarQuadro(qc, q);
  };
  const acao = <A>(fn: (a: A) => Promise<unknown>) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useMutation({ mutationFn: fn, onSuccess: depois });

  return {
    definirResponsaveis: acao(
      async ({ antes, depois: novos }: { antes: string[]; depois: string[] }) => {
        const sair = antes.filter((p) => !novos.includes(p));
        const entrar = novos.filter((p) => !antes.includes(p));
        if (sair.length) {
          unwrap(
            await db().from('task_assignees').delete().eq('task_id', taskId).in('profile_id', sair),
          );
        }
        if (entrar.length) {
          unwrap(
            await db()
              .from('task_assignees')
              .insert(entrar.map((profile_id) => ({ task_id: taskId, profile_id }))),
          );
        }
      },
    ),
    alternarRotulo: acao(async ({ id, ligar }: { id: string; ligar: boolean }) => {
      unwrap(
        ligar
          ? await db().from('task_label_links').insert({ task_id: taskId, label_id: id })
          : await db().from('task_label_links').delete().eq('task_id', taskId).eq('label_id', id),
      );
    }),
    novoItem: acao(async ({ title, position }: { title: string; position: number }) => {
      unwrap(await db().from('task_checklist_items').insert({ task_id: taskId, title, position }));
    }),
    alterarItem: acao(
      async ({ id, campos }: { id: string; campos: { done?: boolean; title?: string } }) => {
        unwrap(await db().from('task_checklist_items').update(campos).eq('id', id));
      },
    ),
    removerItem: acao(async (id: string) => {
      unwrap(await db().from('task_checklist_items').delete().eq('id', id));
    }),
    // Fase 2A (G2): o comentário passa pela RPC, que grava as @menções e avisa as pessoas.
    comentar: acao(async ({ body, mencoes = [] }: { body: string; mencoes?: string[] }) => {
      unwrap(await db().rpc('comment_task', { p_task: taskId, p_body: body, p_mentions: mencoes }));
    }),
    editarComentario: acao(async ({ id, body }: { id: string; body: string }) => {
      unwrap(await db().from('task_comments').update({ body }).eq('id', id));
    }),
    apagarComentario: acao(async (id: string) => {
      unwrap(await db().from('task_comments').delete().eq('id', id));
    }),
    anexar: acao(async (arquivo: File) => {
      const ext = TIPOS_ACEITOS[arquivo.type];
      if (!ext) throw erroParaUsuario('Envie um PDF ou uma imagem (JPG, PNG ou WebP).');
      if (arquivo.size > TAMANHO_MAXIMO) throw erroParaUsuario('O arquivo passa de 5 MB.');
      const caminho = `${taskId}/${crypto.randomUUID()}.${ext}`;
      if (!modoDemonstracao) {
        const { error } = await db()
          .storage.from(BUCKET_TAREFAS)
          .upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
        if (error) throw erroDoBanco(error);
      }
      const { error } = await db()
        .from('task_attachments')
        .insert({
          task_id: taskId,
          storage_path: caminho,
          file_name: arquivo.name.slice(0, 120),
          mime_type: arquivo.type,
          size_bytes: arquivo.size,
        });
      if (error) {
        // O registro falhou: o arquivo não fica órfão.
        if (!modoDemonstracao) await db().storage.from(BUCKET_TAREFAS).remove([caminho]);
        throw erroDoBanco(error);
      }
    }),
    removerAnexo: acao(async ({ id, caminho }: { id: string; caminho: string }) => {
      if (!modoDemonstracao) {
        const { error } = await db().storage.from(BUCKET_TAREFAS).remove([caminho]);
        if (error) throw erroDoBanco(error);
      }
      unwrap(await db().from('task_attachments').delete().eq('id', id));
    }),
  };
}

export async function linkDoAnexo(caminho: string): Promise<string> {
  if (modoDemonstracao) {
    return (await import('../../demo/servidorDemo')).IMAGEM_EVIDENCIA_DEMO;
  }
  const { data, error } = await db().storage.from(BUCKET_TAREFAS).createSignedUrl(caminho, 3600);
  if (error || !data?.signedUrl) {
    throw error ? erroDoBanco(error) : erroParaUsuario('Não foi possível abrir o anexo.');
  }
  return data.signedUrl;
}

export function useLinkDoAnexo(caminho: string | null) {
  return useQuery({
    queryKey: ['tarefa-anexo-url', caminho],
    enabled: Boolean(caminho),
    staleTime: 50 * 60 * 1000,
    queryFn: () => linkDoAnexo(caminho!),
  });
}

// ------------------------------------------------------------ colunas e rótulos

export function useAcoesDoQuadro(q: Quadro) {
  const qc = useQueryClient();
  const depois = () => {
    void qc.invalidateQueries({ queryKey: chaves.colunas(q) });
    invalidarQuadro(qc, q);
  };
  return {
    novaColuna: useMutation({
      mutationFn: async ({ name, position }: { name: string; position: number }) => {
        unwrap(
          await db().from('task_buckets').insert({
            lab_id: q.labId,
            project_id: q.projectId,
            plan_id: q.planId,
            name,
            position,
          }),
        );
      },
      onSuccess: depois,
    }),
    alterarColuna: useMutation({
      mutationFn: async ({
        id,
        campos,
      }: {
        id: string;
        campos: { name?: string; position?: number };
      }) => {
        unwrap(await db().from('task_buckets').update(campos).eq('id', id));
      },
      onSuccess: depois,
    }),
    excluirColuna: useMutation({
      mutationFn: async (id: string) => {
        unwrap(await db().from('task_buckets').delete().eq('id', id));
      },
      onSuccess: depois,
    }),
  };
}

export function useAcoesDosRotulos(labId: string) {
  const qc = useQueryClient();
  const depois = () => void qc.invalidateQueries({ queryKey: chaves.rotulos(labId) });
  return {
    criar: useMutation({
      mutationFn: async ({ name, color }: { name: string; color: CorRotulo }) => {
        unwrap(await db().from('lab_task_labels').insert({ lab_id: labId, name, color }));
      },
      onSuccess: depois,
    }),
    excluir: useMutation({
      mutationFn: async (id: string) => {
        unwrap(await db().from('lab_task_labels').delete().eq('id', id));
      },
      onSuccess: () => {
        depois();
        void qc.invalidateQueries({ queryKey: ['tarefas'] });
      },
    }),
  };
}
