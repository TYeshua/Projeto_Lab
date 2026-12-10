-- Fase 2B — H7: paletas de cores (60/30/10) e tema guardados no perfil, e a paleta do laboratório.
--
--  - profiles.palette (jsonb) e profiles.theme ('sistema', 'claro', 'escuro'): valem em todos
--    os aparelhos da pessoa (o app guarda uma cópia local para abrir sem piscar).
--  - laboratories.palette (jsonb): a coordenação e a vice definem; vale nas páginas do
--    laboratório para quem não escolheu paleta pessoal, e é a opção "Paleta do laboratório".
--  - Formato: {"tipo":"pronta","id":"floresta"} | {"tipo":"laboratorio"} (só no perfil) |
--    {"tipo":"propria","base":"#rrggbb","principal":"#rrggbb","destaque":"#rrggbb"}; null = padrão.
--  - A geração dos tokens e o ajuste de contraste ficam no app (lib/paletas.ts, T-UI-01).
--  - Aparência não passa pelo assistente de IA (nenhuma ferramenta nova; a IA não lê nem muda).

create or replace function public._paleta_valida(p jsonb, p_permite_lab boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or (
    jsonb_typeof(p) = 'object' and case p ->> 'tipo'
      when 'pronta' then (p ->> 'id') in ('petroleo', 'grafite', 'floresta', 'marinho', 'vinho',
                                          'ardosia', 'terracota', 'ameixa')
                     and (select count(*) from jsonb_object_keys(p)) = 2
      when 'laboratorio' then p_permite_lab and (select count(*) from jsonb_object_keys(p)) = 1
      when 'propria' then coalesce((p ->> 'base') ~* '^#[0-9a-f]{6}$', false)
                      and coalesce((p ->> 'principal') ~* '^#[0-9a-f]{6}$', false)
                      and coalesce((p ->> 'destaque') ~* '^#[0-9a-f]{6}$', false)
                      and (select count(*) from jsonb_object_keys(p)) = 4
      else false
    end
  );
$$;
-- As restrições das tabelas rodam com a permissão de quem grava: função pura, liberada.
revoke all on function public._paleta_valida(jsonb, boolean) from public, anon;
grant execute on function public._paleta_valida(jsonb, boolean) to authenticated;

alter table public.profiles
  add column palette jsonb,
  add column theme text,
  add constraint profiles_palette_chk check (public._paleta_valida(palette, true)),
  add constraint profiles_theme_chk check (theme is null or theme in ('sistema', 'claro', 'escuro'));

alter table public.laboratories
  add column palette jsonb,
  add constraint laboratories_palette_chk check (public._paleta_valida(palette, false));

comment on column public.profiles.palette is 'Fase 2B (H7): paleta pessoal (null = padrão do app).';
comment on column public.profiles.theme is 'Fase 2B (H7): tema claro, escuro ou do sistema.';
comment on column public.laboratories.palette is 'Fase 2B (H7): paleta do laboratório.';

-- A própria pessoa muda a aparência (o assistente de IA não).
create or replace function public.set_my_appearance(p_palette jsonb, p_theme text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or (select auth.jwt()) ->> 'client_id' is not null then
    raise exception 'A aparência se muda só pelo app.' using errcode = '42501';
  end if;
  if not public._paleta_valida(p_palette, true) then
    raise exception 'Paleta inválida.' using errcode = '22023';
  end if;
  if p_theme is not null and p_theme not in ('sistema', 'claro', 'escuro') then
    raise exception 'Tema inválido.' using errcode = '22023';
  end if;
  update public.profiles set palette = p_palette, theme = p_theme where id = (select auth.uid());
end;
$$;

-- Paleta do laboratório: coordenação e vice, com a segunda etapa.
create or replace function public.set_lab_palette(p_lab uuid, p_palette jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select auth.jwt()) ->> 'client_id' is not null or not public.is_lab_coordinator(p_lab) then
    raise exception 'Só a coordenação do laboratório muda a paleta.' using errcode = '42501';
  end if;
  if not public._paleta_valida(p_palette, false) then
    raise exception 'Paleta inválida.' using errcode = '22023';
  end if;
  update public.laboratories set palette = p_palette where id = p_lab;
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('laboratories', p_lab, 'PALETA_DO_LABORATORIO', (select auth.uid()),
          jsonb_build_object('paleta', p_palette));
end;
$$;

revoke all on function public.set_my_appearance(jsonb, text) from public, anon;
revoke all on function public.set_lab_palette(uuid, jsonb) from public, anon;
grant execute on function public.set_my_appearance(jsonb, text) to authenticated;
grant execute on function public.set_lab_palette(uuid, jsonb) to authenticated;
