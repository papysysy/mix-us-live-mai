-- À exécuter une seule fois dans le SQL Editor Supabase.
-- Ajoute un code court d’accès aux sessions existantes et futures.

begin;

alter table public.game_sessions
  add column if not exists session_code text;

update public.game_sessions
set session_code = upper(substr(md5(id::text || created_at::text), 1, 6))
where session_code is null;

alter table public.game_sessions
  alter column session_code
  set default upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 6));

alter table public.game_sessions
  alter column session_code set not null;

create unique index if not exists unique_session_code
  on public.game_sessions (session_code);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'game_sessions_session_code_format'
      and conrelid = 'public.game_sessions'::regclass
  ) then
    alter table public.game_sessions
      add constraint game_sessions_session_code_format
      check (session_code ~ '^[A-F0-9]{6}$');
  end if;
end;
$$;

create or replace function public.find_game_session_by_code(p_code text)
returns uuid
language sql
stable
security definer
set search_path = public, auth
as $$
  select id
  from public.game_sessions
  where session_code = upper(btrim(p_code))
    and state = 'waiting'
  limit 1;
$$;

revoke all on function public.find_game_session_by_code(text)
  from public, anon, authenticated;
grant execute on function public.find_game_session_by_code(text)
  to anon, authenticated;

commit;
