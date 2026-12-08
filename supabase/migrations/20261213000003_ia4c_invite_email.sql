-- Fase 2A — IA-4c: enviar o convite do projeto por e-mail, pelo Gmail de quem convida
-- (decisão do responsável, 07/12/2026: sem serviço de e-mail próprio; o convite sai como uma
-- mensagem da própria coordenação, pela conta Google já conectada, com o escopo gmail.send).
--
-- prepare_invite_email roda com o token DA PRÓPRIA PESSOA (não o service role): confere que ela
-- gerencia os convites do projeto (is_project_coordinator, que exige aal2), que o convite ainda
-- vale e o limite diário; registra no audit_log só o convite e a quantidade (nunca os e-mails);
-- e devolve o que vai no texto do e-mail. A função conexoes-oauth então envia pelo Gmail.

create or replace function public.prepare_invite_email(p_code text, p_quantidade integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_i public.invites;
  v_hoje integer;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  select * into v_i from public.invites where code = p_code;
  if not found or not public.is_project_coordinator(v_i.project_id) then
    raise exception 'Convite não encontrado ou você não gerencia os convites deste projeto.'
      using errcode = '42501';
  end if;
  if v_i.expires_at <= pg_catalog.now() or v_i.uses >= v_i.max_uses then
    raise exception 'Este convite já não vale (vencido, revogado ou esgotado). Gere um convite novo.';
  end if;
  if p_quantidade is null or p_quantidade not between 1 and 20 then
    raise exception 'Envie para 1 a 20 e-mails de cada vez.';
  end if;
  select coalesce(sum((a.new_data ->> 'quantidade')::int), 0) into v_hoje
    from public.audit_log a
   where a.actor_id = v_user and a.action = 'CONVITE_POR_EMAIL'
     and a.created_at > pg_catalog.now() - interval '1 day';
  if v_hoje + p_quantidade > 100 then
    raise exception 'Limite de 100 convites por e-mail por dia atingido. Tente amanhã.';
  end if;

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('invites', v_i.id, 'CONVITE_POR_EMAIL', v_user,
          jsonb_build_object('quantidade', p_quantidade));

  return (
    select jsonb_build_object(
      'code', v_i.code,
      'role', v_i.role,
      'expires_at', v_i.expires_at,
      'timezone', l.timezone,
      'project_code', up.code,
      'project_title', up.title,
      'lab_name', l.name,
      'inviter_name', p.full_name
    )
    from public.umbrella_projects up
    join public.laboratories l on l.id = up.lab_id
    join public.profiles p on p.id = v_user
    where up.id = v_i.project_id
  );
end;
$$;

revoke all on function public.prepare_invite_email(text, integer) from public, anon;
grant execute on function public.prepare_invite_email(text, integer) to authenticated;
