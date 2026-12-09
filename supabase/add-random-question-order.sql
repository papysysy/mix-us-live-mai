-- À exécuter une seule fois dans Supabase, entre deux parties.
-- Stocke un ordre unique et partagé pour chaque session.

begin;

alter table public.game_sessions
  add column if not exists question_order integer[];

update public.game_sessions s
set question_order = (
  select array_agg(question_number order by question_number)
  from generate_series(0, s.question_count - 1) as ordered(question_number)
)
where question_order is null;

alter table public.game_sessions
  alter column question_order set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'game_sessions_question_order_length'
      and conrelid = 'public.game_sessions'::regclass
  ) then
    alter table public.game_sessions
      add constraint game_sessions_question_order_length
      check (cardinality(question_order) = question_count);
  end if;
end;
$$;

create or replace function public.create_game_session(p_question_count integer)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_session_id uuid;
  v_question_order integer[];
begin
  if not public.is_organizer() then
    raise exception 'organizer required';
  end if;
  if p_question_count < 1 or p_question_count > 50 then
    raise exception 'question count must be between 1 and 50';
  end if;

  select array_agg(question_number order by random())
  into v_question_order
  from generate_series(0, p_question_count - 1) as shuffled(question_number);

  insert into public.game_sessions (question_count, question_order, created_by)
  values (p_question_count, v_question_order, auth.uid())
  returning id into v_session_id;

  return v_session_id;
end;
$$;

grant execute on function public.create_game_session(integer) to authenticated;

commit;
