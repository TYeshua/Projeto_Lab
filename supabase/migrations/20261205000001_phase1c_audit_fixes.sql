-- Auditoria da Fase 1C (auditor). Corrige:
--  D1 Convite de REVISOR com aprovação automática: um QR code de turma gerado com o papel errado
--     daria a qualquer pessoa acesso de revisão a todos os planos e relatórios do projeto.
--     Revisor agora sempre passa pela aprovação da coordenação, e o convite de revisor vale no máximo 10 usos.
--  D2 Escritas diretas que sobraram da Fase 0 (mesmo princípio do A1 e do C8):
--     memberships (insert/delete), invites (insert/update/delete) e report_slots (insert/update/delete).
--     O app já usa só as RPCs; prazos nascem apenas em approve_plan (A7 da Fase 1C).

-- ============================================================================
-- D1. Revisor nunca entra direto
-- ============================================================================
create or replace function public.enforce_invite_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role = 'REVIEWER'::public.member_role and new.auto_approve then
    raise exception 'Convite de revisor não pode ter aprovação automática: aprove cada revisor.';
  end if;

  if new.role = 'REVIEWER'::public.member_role and new.max_uses > 10 then
    raise exception 'Convite de revisor pode ter no máximo 10 usos.';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_invite_rules() from public, anon, authenticated;

create trigger enforce_invite_rules
  before insert or update of role, auto_approve, max_uses on public.invites
  for each row execute function public.enforce_invite_rules();

-- ============================================================================
-- D2. Sem escrita direta em participações, convites e prazos
-- ============================================================================
drop policy memberships_insert on public.memberships;
drop policy memberships_delete on public.memberships;
revoke insert, delete on public.memberships from anon, authenticated;

drop policy invites_insert on public.invites;
drop policy invites_update on public.invites;
drop policy invites_delete on public.invites;
revoke insert, update, delete on public.invites from anon, authenticated;

drop policy report_slots_insert on public.report_slots;
drop policy report_slots_update on public.report_slots;
drop policy report_slots_delete on public.report_slots;
revoke insert, update, delete on public.report_slots from anon, authenticated;
