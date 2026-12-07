-- Fase 2A — Bloco C: tarefas do projeto e do plano (quadro, lista, resumo e cronograma).
--  Análise em docs/analises/PLANNER.md. Toda tarefa pertence a um projeto guarda-chuva e,
--  opcionalmente, a um plano de trabalho. Colunas configuráveis por quadro (projeto ou plano).
--  Concluir tarefa NÃO é entrega: o realizado do motor continua vindo só de relatório validado.
--
--  Permissões:
--   - ver: quem vê o plano (tarefa de plano) ou quem participa do projeto (tarefa do projeto);
--     o responsável (e o orientador dele) vê a tarefa atribuída, sem passar a ver o plano;
--   - gerenciar (excluir, responsáveis, tudo): coordenação e vice; o orientador designado nas
--     tarefas do plano dos orientandos; quem criou a tarefa;
--   - editar (situação, datas, lista, rótulos, anexos, coluna): quem gerencia; os responsáveis;
--     o orientador de algum responsável;
--   - criar: no plano, a coordenação, o orientador e o próprio pesquisador; no projeto,
--     a coordenação, os pesquisadores e os orientadores do projeto;
--   - colunas: no plano, coordenação, orientador e o pesquisador dono; no projeto, coordenação;
--   - comentar: quem pode editar, a coordenação, pesquisadores e orientadores do projeto;
--   - revisor sem orientação: só lê.

-- ============================================================================
-- C1. Tipos
-- ============================================================================
create type public.task_status as enum ('NAO_INICIADA', 'EM_ANDAMENTO', 'CONCLUIDA');
create type public.task_priority as enum ('URGENTE', 'IMPORTANTE', 'MEDIA', 'BAIXA');
create type public.task_label_color as enum ('PETROLEO', 'AZUL', 'AMARELO', 'VERMELHO', 'MAGENTA', 'CINZA');

-- ============================================================================
-- C2. Tabelas
-- ============================================================================
create table public.task_buckets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.umbrella_projects(id) on delete cascade,
  plan_id uuid references public.work_plans(id) on delete cascade,
  name text not null,
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  constraint task_buckets_name_chk check (char_length(btrim(name)) between 1 and 60)
);
create index idx_task_buckets_scope on public.task_buckets (project_id, plan_id, position);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.umbrella_projects(id) on delete cascade,
  plan_id uuid references public.work_plans(id) on delete cascade,
  -- Sem cascata: excluir coluna com tarefas falha (a verificação é no fim do comando, então a
  -- exclusão em cascata de um plano, que leva colunas e tarefas juntas, continua funcionando).
  bucket_id uuid not null references public.task_buckets(id),
  activity_id uuid references public.schedule_activities(id) on delete set null,
  title text not null,
  notes text,
  status public.task_status not null default 'NAO_INICIADA',
  priority public.task_priority not null default 'MEDIA',
  start_date date,
  due_date date,
  position double precision not null default 0,
  created_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  completed_by uuid references public.profiles(id),
  constraint tasks_title_chk check (char_length(btrim(title)) between 1 and 200),
  constraint tasks_notes_chk check (notes is null or char_length(notes) <= 5000),
  constraint tasks_dates_chk check (start_date is null or due_date is null or start_date <= due_date)
);
create index idx_tasks_scope on public.tasks (project_id, plan_id);
create index idx_tasks_bucket on public.tasks (bucket_id, position);
create index idx_tasks_plan on public.tasks (plan_id) where plan_id is not null;
create index idx_tasks_activity on public.tasks (activity_id) where activity_id is not null;

create table public.task_assignees (
  task_id uuid not null references public.tasks(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid default auth.uid() references public.profiles(id),
  assigned_at timestamptz not null default now(),
  primary key (task_id, profile_id)
);
create index idx_task_assignees_profile on public.task_assignees (profile_id);

create table public.task_checklist_items (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  title text not null,
  done boolean not null default false,
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  constraint task_checklist_title_chk check (char_length(btrim(title)) between 1 and 200)
);
create index idx_task_checklist_task on public.task_checklist_items (task_id, position);

create table public.lab_task_labels (
  id uuid primary key default gen_random_uuid(),
  lab_id uuid not null references public.laboratories(id) on delete cascade,
  name text not null,
  color public.task_label_color not null default 'PETROLEO',
  created_at timestamptz not null default now(),
  constraint lab_task_labels_name_chk check (char_length(btrim(name)) between 1 and 40)
);
create unique index uq_lab_task_labels_name on public.lab_task_labels (lab_id, lower(btrim(name)));

create table public.task_label_links (
  task_id uuid not null references public.tasks(id) on delete cascade,
  label_id uuid not null references public.lab_task_labels(id) on delete cascade,
  primary key (task_id, label_id)
);
create index idx_task_label_links_label on public.task_label_links (label_id);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id),
  body text not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  constraint task_comments_body_chk check (char_length(btrim(body)) between 1 and 4000)
);
create index idx_task_comments_task on public.task_comments (task_id, created_at);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tarefas', 'tarefas', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create table public.task_attachments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes integer not null,
  uploaded_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  constraint task_attachments_name_chk check (char_length(btrim(file_name)) between 1 and 120),
  constraint task_attachments_mime_chk
    check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  constraint task_attachments_size_chk check (size_bytes between 1 and 5242880)
);
create index idx_task_attachments_task on public.task_attachments (task_id, created_at);

-- ============================================================================
-- C3. Regras de acesso (funções)
-- ============================================================================

-- Orientador designado (e ativo no projeto) da pessoa dona do plano.
create or replace function public.mentors_plan_owner(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.work_plans wp
    join public.mentorships ms
      on ms.project_id = wp.project_id and ms.mentee_id = wp.researcher_id
    where wp.id = p_plan
      and ms.mentor_id = (select auth.uid())
      and public.is_project_member(wp.project_id)
  );
$$;

-- Quem vê as tarefas de um quadro: do plano, quem vê o plano; do projeto, quem participa.
create or replace function public.can_view_task_scope(p_project uuid, p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_plan is not null then public.can_view_plan(p_plan)
    else public.is_project_member(p_project)
  end;
$$;

-- Quem organiza as colunas do quadro.
create or replace function public.can_manage_task_board(p_project uuid, p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_project_coordinator(p_project)
    or (
      p_plan is not null
      and (
        public.mentors_plan_owner(p_plan)
        or exists (
          select 1 from public.work_plans wp
          where wp.id = p_plan and wp.researcher_id = (select auth.uid())
        )
      )
    );
$$;

-- Quem cria tarefas no quadro.
create or replace function public.can_create_task(p_project uuid, p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_plan is not null then public.can_manage_task_board(p_project, p_plan)
    else public.is_project_coordinator(p_project)
      or public.has_project_role(p_project, array['RESEARCHER'::public.member_role])
      or (
        public.is_project_member(p_project)
        and exists (
          select 1 from public.mentorships ms
          where ms.project_id = p_project and ms.mentor_id = (select auth.uid())
        )
      )
  end;
$$;

-- Gerenciar uma tarefa: excluir, trocar responsáveis e tudo o mais.
create or replace function public.can_manage_task(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task
      and public.can_view_task_scope(t.project_id, t.plan_id)
      and (
        public.is_project_coordinator(t.project_id)
        or t.created_by = (select auth.uid())
        or (t.plan_id is not null and public.mentors_plan_owner(t.plan_id))
      )
  );
$$;

-- Responsável pela tarefa (ativo no projeto) ou orientador de um responsável.
-- Vale para a tarefa, não para o plano: o colega atribuído a uma tarefa do plano de outra pessoa
-- vê e edita aquela tarefa, sem passar a ver o plano.
create or replace function public.is_task_assignee_or_mentor(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tasks t
    join public.task_assignees ta on ta.task_id = t.id
    where t.id = p_task
      and public.is_project_member(t.project_id)
      and (
        ta.profile_id = (select auth.uid())
        or exists (
          select 1 from public.mentorships ms
          where ms.project_id = t.project_id
            and ms.mentee_id = ta.profile_id
            and ms.mentor_id = (select auth.uid())
        )
      )
  );
$$;

-- Editar uma tarefa (situação, datas, lista, rótulos, anexos, coluna).
create or replace function public.can_edit_task(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_manage_task(p_task) or public.is_task_assignee_or_mentor(p_task);
$$;

create or replace function public.can_view_task(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task and public.can_view_task_scope(t.project_id, t.plan_id)
  ) or public.is_task_assignee_or_mentor(p_task);
$$;

-- Comentar: quem edita, mais coordenação, pesquisadores e orientadores do projeto.
-- O revisor sem orientação só lê.
create or replace function public.can_comment_task(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_edit_task(p_task)
    or exists (
      select 1 from public.tasks t
      where t.id = p_task
        and public.can_view_task_scope(t.project_id, t.plan_id)
        and (
          public.is_project_coordinator(t.project_id)
          or public.has_project_role(t.project_id, array['RESEARCHER'::public.member_role])
          or exists (
            select 1 from public.mentorships ms
            where ms.project_id = t.project_id and ms.mentor_id = (select auth.uid())
          )
        )
    );
$$;

-- Rótulos do laboratório: veem quem participa de algum projeto do laboratório.
create or replace function public.can_view_lab_labels(p_lab uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_lab_coordinator(p_lab)
    or exists (
      select 1
      from public.umbrella_projects up
      join public.memberships m on m.project_id = up.id
      where up.lab_id = p_lab
        and m.user_id = (select auth.uid())
        and m.status = 'ACTIVE'::public.membership_status
    );
$$;

-- Tarefa dona de um objeto no Storage: tarefas/<task_id>/<uuid>.<ext>
create or replace function public.storage_task_id(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$' then
    return null;
  end if;
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

revoke all on function public.mentors_plan_owner(uuid) from public, anon;
revoke all on function public.can_view_task_scope(uuid, uuid) from public, anon;
revoke all on function public.can_manage_task_board(uuid, uuid) from public, anon;
revoke all on function public.can_create_task(uuid, uuid) from public, anon;
revoke all on function public.can_manage_task(uuid) from public, anon;
revoke all on function public.is_task_assignee_or_mentor(uuid) from public, anon;
revoke all on function public.can_edit_task(uuid) from public, anon;
revoke all on function public.can_view_task(uuid) from public, anon;
revoke all on function public.can_comment_task(uuid) from public, anon;
revoke all on function public.can_view_lab_labels(uuid) from public, anon;
revoke all on function public.storage_task_id(text) from public, anon;
grant execute on function public.mentors_plan_owner(uuid) to authenticated;
grant execute on function public.can_view_task_scope(uuid, uuid) to authenticated;
grant execute on function public.can_manage_task_board(uuid, uuid) to authenticated;
grant execute on function public.can_create_task(uuid, uuid) to authenticated;
grant execute on function public.can_manage_task(uuid) to authenticated;
grant execute on function public.is_task_assignee_or_mentor(uuid) to authenticated;
grant execute on function public.can_edit_task(uuid) to authenticated;
grant execute on function public.can_view_task(uuid) to authenticated;
grant execute on function public.can_comment_task(uuid) to authenticated;
grant execute on function public.can_view_lab_labels(uuid) to authenticated;
grant execute on function public.storage_task_id(text) to authenticated;

-- ============================================================================
-- C4. Regras de integridade (gatilhos)
-- ============================================================================
create or replace function public.enforce_task_bucket_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  if tg_op = 'UPDATE'
     and (new.project_id is distinct from old.project_id or new.plan_id is distinct from old.plan_id) then
    raise exception 'Uma coluna não muda de quadro.';
  end if;
  if new.plan_id is not null and not exists (
    select 1 from public.work_plans wp where wp.id = new.plan_id and wp.project_id = new.project_id
  ) then
    raise exception 'O plano não pertence a este projeto.';
  end if;
  if tg_op = 'INSERT' and (
    select count(*) from public.task_buckets b
    where b.project_id = new.project_id and b.plan_id is not distinct from new.plan_id
  ) >= 20 then
    raise exception 'O quadro pode ter no máximo 20 colunas.';
  end if;
  return new;
end;
$$;

create trigger trg_task_bucket_rules
  before insert or update on public.task_buckets
  for each row execute function public.enforce_task_bucket_rules();

create or replace function public.enforce_task_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.title := btrim(new.title);
  new.notes := nullif(btrim(coalesce(new.notes, '')), '');

  if tg_op = 'UPDATE' then
    if new.project_id is distinct from old.project_id or new.plan_id is distinct from old.plan_id then
      raise exception 'Uma tarefa não muda de projeto nem de plano.';
    end if;
    if new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
      raise exception 'Autoria da tarefa não pode ser alterada.';
    end if;
  end if;

  if new.plan_id is not null and not exists (
    select 1 from public.work_plans wp where wp.id = new.plan_id and wp.project_id = new.project_id
  ) then
    raise exception 'O plano não pertence a este projeto.';
  end if;

  if not exists (
    select 1 from public.task_buckets b
    where b.id = new.bucket_id
      and b.project_id = new.project_id
      and b.plan_id is not distinct from new.plan_id
  ) then
    raise exception 'A coluna escolhida é de outro quadro.';
  end if;

  if new.activity_id is not null and (
    new.plan_id is null or not exists (
      select 1 from public.schedule_activities a
      where a.id = new.activity_id and a.plan_id = new.plan_id
    )
  ) then
    raise exception 'A atividade ligada precisa ser do cronograma do mesmo plano.';
  end if;

  -- Situação: quem e quando concluiu ficam registrados; reabrir limpa.
  if new.status = 'CONCLUIDA' and (tg_op = 'INSERT' or old.status <> 'CONCLUIDA') then
    new.completed_at := now();
    new.completed_by := (select auth.uid());
  elsif new.status <> 'CONCLUIDA' then
    new.completed_at := null;
    new.completed_by := null;
  elsif tg_op = 'UPDATE' then
    new.completed_at := old.completed_at;
    new.completed_by := old.completed_by;
  end if;

  if tg_op = 'INSERT' and (
    select count(*) from public.tasks t
    where t.project_id = new.project_id and t.plan_id is not distinct from new.plan_id
  ) >= 2000 then
    raise exception 'O quadro chegou ao limite de 2.000 tarefas.';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger trg_task_rules
  before insert or update on public.tasks
  for each row execute function public.enforce_task_rules();

-- Responsáveis: membros ativos do projeto ou a coordenação do laboratório; no máximo 10.
create or replace function public.enforce_task_assignee_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_project uuid;
begin
  select t.project_id into v_project from public.tasks t where t.id = new.task_id;
  if not exists (
    select 1 from public.memberships m
    where m.project_id = v_project and m.user_id = new.profile_id
      and m.status = 'ACTIVE'::public.membership_status
  ) and not exists (
    select 1 from public.umbrella_projects up join public.laboratories l on l.id = up.lab_id
    where up.id = v_project and new.profile_id in (l.coordinator_id, l.vice_coordinator_id)
  ) then
    raise exception 'O responsável precisa ser membro ativo do projeto.';
  end if;
  if (select count(*) from public.task_assignees ta where ta.task_id = new.task_id) >= 10 then
    raise exception 'Uma tarefa pode ter no máximo 10 responsáveis.';
  end if;
  return new;
end;
$$;

create trigger trg_task_assignee_rules
  before insert on public.task_assignees
  for each row execute function public.enforce_task_assignee_rules();

create or replace function public.enforce_task_checklist_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.title := btrim(new.title);
  if tg_op = 'UPDATE' and new.task_id is distinct from old.task_id then
    raise exception 'O item não muda de tarefa.';
  end if;
  if tg_op = 'INSERT'
     and (select count(*) from public.task_checklist_items c where c.task_id = new.task_id) >= 30 then
    raise exception 'A lista de verificação pode ter no máximo 30 itens.';
  end if;
  return new;
end;
$$;

create trigger trg_task_checklist_rules
  before insert or update on public.task_checklist_items
  for each row execute function public.enforce_task_checklist_rules();

create or replace function public.enforce_lab_task_label_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  if tg_op = 'UPDATE' and new.lab_id is distinct from old.lab_id then
    raise exception 'O rótulo não muda de laboratório.';
  end if;
  if tg_op = 'INSERT'
     and (select count(*) from public.lab_task_labels l where l.lab_id = new.lab_id) >= 30 then
    raise exception 'O laboratório pode ter no máximo 30 rótulos.';
  end if;
  return new;
end;
$$;

create trigger trg_lab_task_label_rules
  before insert or update on public.lab_task_labels
  for each row execute function public.enforce_lab_task_label_rules();

create or replace function public.enforce_task_label_link_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.tasks t
    join public.umbrella_projects up on up.id = t.project_id
    join public.lab_task_labels l on l.lab_id = up.lab_id
    where t.id = new.task_id and l.id = new.label_id
  ) then
    raise exception 'O rótulo é de outro laboratório.';
  end if;
  if (select count(*) from public.task_label_links x where x.task_id = new.task_id) >= 10 then
    raise exception 'Uma tarefa pode ter no máximo 10 rótulos.';
  end if;
  return new;
end;
$$;

create trigger trg_task_label_link_rules
  before insert on public.task_label_links
  for each row execute function public.enforce_task_label_link_rules();

create or replace function public.enforce_task_comment_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.body := btrim(new.body);
  if tg_op = 'UPDATE' then
    if new.task_id is distinct from old.task_id or new.author_id is distinct from old.author_id
       or new.created_at is distinct from old.created_at then
      raise exception 'Só o texto do comentário pode mudar.';
    end if;
    new.edited_at := now();
  end if;
  return new;
end;
$$;

create trigger trg_task_comment_rules
  before insert or update on public.task_comments
  for each row execute function public.enforce_task_comment_rules();

create or replace function public.enforce_task_attachment_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.storage_path !~ ('^' || new.task_id::text || '/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$') then
    raise exception 'Caminho do anexo fora do permitido para esta tarefa.';
  end if;
  if not exists (
    select 1 from storage.objects o where o.bucket_id = 'tarefas' and o.name = new.storage_path
  ) then
    raise exception 'O arquivo não foi encontrado. Envie de novo.';
  end if;
  if (select count(*) from public.task_attachments a where a.task_id = new.task_id) >= 10 then
    raise exception 'Uma tarefa pode ter no máximo 10 anexos.';
  end if;
  new.file_name := btrim(new.file_name);
  return new;
end;
$$;

create trigger trg_task_attachment_rules
  before insert on public.task_attachments
  for each row execute function public.enforce_task_attachment_rules();

revoke all on function public.enforce_task_bucket_rules() from public, anon, authenticated;
revoke all on function public.enforce_task_rules() from public, anon, authenticated;
revoke all on function public.enforce_task_assignee_rules() from public, anon, authenticated;
revoke all on function public.enforce_task_checklist_rules() from public, anon, authenticated;
revoke all on function public.enforce_lab_task_label_rules() from public, anon, authenticated;
revoke all on function public.enforce_task_label_link_rules() from public, anon, authenticated;
revoke all on function public.enforce_task_comment_rules() from public, anon, authenticated;
revoke all on function public.enforce_task_attachment_rules() from public, anon, authenticated;

-- Auditoria: exclusão de tarefa e troca de responsáveis (as movimentações do dia a dia, não).
create trigger trg_audit_tasks_delete
  after delete on public.tasks
  for each row execute function public.record_audit_log();

create or replace function public.audit_task_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_linha public.task_assignees := case when tg_op = 'DELETE' then old else new end;
begin
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('task_assignees', v_linha.task_id,
          case when tg_op = 'DELETE' then 'RESPONSAVEL_REMOVIDO' else 'RESPONSAVEL_ATRIBUIDO' end,
          (select auth.uid()), jsonb_build_object('profile_id', v_linha.profile_id));
  return v_linha;
end;
$$;

revoke all on function public.audit_task_assignee() from public, anon, authenticated;

create trigger trg_audit_task_assignees
  after insert or delete on public.task_assignees
  for each row execute function public.audit_task_assignee();

-- ============================================================================
-- C5. RLS
-- ============================================================================
alter table public.task_buckets enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignees enable row level security;
alter table public.task_checklist_items enable row level security;
alter table public.lab_task_labels enable row level security;
alter table public.task_label_links enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_attachments enable row level security;

revoke all on public.task_buckets, public.tasks, public.task_assignees, public.task_checklist_items,
  public.lab_task_labels, public.task_label_links, public.task_comments, public.task_attachments
  from public, anon;
grant select, insert, update, delete on public.task_buckets, public.tasks, public.task_assignees,
  public.task_checklist_items, public.lab_task_labels, public.task_label_links,
  public.task_comments, public.task_attachments to authenticated;

create policy task_buckets_select on public.task_buckets for select to authenticated
  using (public.can_view_task_scope(project_id, plan_id));
create policy task_buckets_insert on public.task_buckets for insert to authenticated
  with check (public.can_manage_task_board(project_id, plan_id));
create policy task_buckets_update on public.task_buckets for update to authenticated
  using (public.can_manage_task_board(project_id, plan_id))
  with check (public.can_manage_task_board(project_id, plan_id));
create policy task_buckets_delete on public.task_buckets for delete to authenticated
  using (public.can_manage_task_board(project_id, plan_id));

-- Pelas colunas da própria linha (e não por can_view_task(id)): no RETURNING de um insert, uma
-- função stable relê a tabela com a fotografia de antes e não enxerga a linha nova (403).
create policy tasks_select on public.tasks for select to authenticated
  using (public.can_view_task_scope(project_id, plan_id) or public.is_task_assignee_or_mentor(id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (created_by = (select auth.uid()) and public.can_create_task(project_id, plan_id));
create policy tasks_update on public.tasks for update to authenticated
  using (public.can_edit_task(id))
  with check (public.can_edit_task(id));
create policy tasks_delete on public.tasks for delete to authenticated
  using (public.can_manage_task(id));

create policy task_assignees_select on public.task_assignees for select to authenticated
  using (public.can_view_task(task_id));
-- Quem cria a tarefa atribui na criação; depois, só quem gerencia.
create policy task_assignees_insert on public.task_assignees for insert to authenticated
  with check (public.can_manage_task(task_id));
create policy task_assignees_delete on public.task_assignees for delete to authenticated
  using (public.can_manage_task(task_id));

create policy task_checklist_select on public.task_checklist_items for select to authenticated
  using (public.can_view_task(task_id));
create policy task_checklist_insert on public.task_checklist_items for insert to authenticated
  with check (public.can_edit_task(task_id));
create policy task_checklist_update on public.task_checklist_items for update to authenticated
  using (public.can_edit_task(task_id)) with check (public.can_edit_task(task_id));
create policy task_checklist_delete on public.task_checklist_items for delete to authenticated
  using (public.can_edit_task(task_id));

create policy lab_task_labels_select on public.lab_task_labels for select to authenticated
  using (public.can_view_lab_labels(lab_id));
create policy lab_task_labels_insert on public.lab_task_labels for insert to authenticated
  with check (public.is_lab_coordinator(lab_id));
create policy lab_task_labels_update on public.lab_task_labels for update to authenticated
  using (public.is_lab_coordinator(lab_id)) with check (public.is_lab_coordinator(lab_id));
create policy lab_task_labels_delete on public.lab_task_labels for delete to authenticated
  using (public.is_lab_coordinator(lab_id));

create policy task_label_links_select on public.task_label_links for select to authenticated
  using (public.can_view_task(task_id));
create policy task_label_links_insert on public.task_label_links for insert to authenticated
  with check (public.can_edit_task(task_id));
create policy task_label_links_delete on public.task_label_links for delete to authenticated
  using (public.can_edit_task(task_id));

create policy task_comments_select on public.task_comments for select to authenticated
  using (public.can_view_task(task_id));
create policy task_comments_insert on public.task_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and public.can_comment_task(task_id));
create policy task_comments_update on public.task_comments for update to authenticated
  using (author_id = (select auth.uid()) and public.can_view_task(task_id))
  with check (author_id = (select auth.uid()));
create policy task_comments_delete on public.task_comments for delete to authenticated
  using (
    (author_id = (select auth.uid()) and public.can_view_task(task_id))
    or public.can_manage_task(task_id)
  );

create policy task_attachments_select on public.task_attachments for select to authenticated
  using (public.can_view_task(task_id));
create policy task_attachments_insert on public.task_attachments for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and public.can_edit_task(task_id));
create policy task_attachments_delete on public.task_attachments for delete to authenticated
  using (public.can_edit_task(task_id));

create policy tarefas_select on storage.objects for select to authenticated
  using (bucket_id = 'tarefas' and public.can_view_task(public.storage_task_id(name)));
create policy tarefas_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'tarefas' and public.can_edit_task(public.storage_task_id(name)));
create policy tarefas_delete on storage.objects for delete to authenticated
  using (bucket_id = 'tarefas' and public.can_edit_task(public.storage_task_id(name)));

-- ============================================================================
-- C6. Quadro novo nasce com três colunas
-- ============================================================================
create or replace function public.ensure_task_board(p_project uuid, p_plan uuid default null)
returns setof public.task_buckets
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.can_view_task_scope(p_project, p_plan) then
    raise exception 'Você não pode ver este quadro.' using errcode = '42501';
  end if;
  if p_plan is not null and not exists (
    select 1 from public.work_plans wp where wp.id = p_plan and wp.project_id = p_project
  ) then
    raise exception 'O plano não pertence a este projeto.';
  end if;
  if not exists (
    select 1 from public.task_buckets b
    where b.project_id = p_project and b.plan_id is not distinct from p_plan
  ) then
    -- Só quem organiza o quadro cria as colunas iniciais; os demais veem o quadro vazio.
    if public.can_manage_task_board(p_project, p_plan) then
      insert into public.task_buckets (project_id, plan_id, name, position)
      values (p_project, p_plan, 'A fazer', 1),
             (p_project, p_plan, 'Fazendo', 2),
             (p_project, p_plan, 'Feito', 3);
    end if;
  end if;
  return query
    select * from public.task_buckets b
    where b.project_id = p_project and b.plan_id is not distinct from p_plan
    order by b.position, b.created_at;
end;
$$;

revoke all on function public.ensure_task_board(uuid, uuid) from public, anon;
grant execute on function public.ensure_task_board(uuid, uuid) to authenticated;

-- ============================================================================
-- C7. Permissões para a interface (as mesmas regras do banco, sem repetir no front)
-- ============================================================================
-- Campos calculados da tarefa (PostgREST: select=...,pode_editar,pode_gerenciar).
create or replace function public.pode_editar(t public.tasks)
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.can_edit_task(t.id);
$$;

create or replace function public.pode_gerenciar(t public.tasks)
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.can_manage_task(t.id);
$$;

create or replace function public.my_task_board_permissions(p_project uuid, p_plan uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'ver', public.can_view_task_scope(p_project, p_plan),
    'criar', public.can_create_task(p_project, p_plan),
    'organizar', public.can_manage_task_board(p_project, p_plan),
    'comentar', public.is_project_coordinator(p_project)
      or public.has_project_role(p_project, array['RESEARCHER'::public.member_role])
      or exists (
        select 1 from public.mentorships ms
        where ms.project_id = p_project and ms.mentor_id = (select auth.uid())
      ),
    'rotulos', public.is_lab_coordinator(
      (select up.lab_id from public.umbrella_projects up where up.id = p_project)
    )
  );
$$;

revoke all on function public.pode_editar(public.tasks) from public, anon;
revoke all on function public.pode_gerenciar(public.tasks) from public, anon;
revoke all on function public.my_task_board_permissions(uuid, uuid) from public, anon;
grant execute on function public.pode_editar(public.tasks) to authenticated;
grant execute on function public.pode_gerenciar(public.tasks) to authenticated;
grant execute on function public.my_task_board_permissions(uuid, uuid) to authenticated;
