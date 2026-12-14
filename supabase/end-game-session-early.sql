-- À exécuter dans Supabase avant d’utiliser le bouton de fin anticipée.

create or replace function public.end_game_session_early(p_session_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_session public.game_sessions%rowtype;
begin
  if not public.is_organizer() then
    raise exception 'organizer required';
  end if;

  select * into v_session
  from public.game_sessions
  where id = p_session_id
  for update;

  if not found or v_session.state <> 'running' then
    raise exception 'session must be running';
  end if;

  insert into public.answers (
    session_id,
    participant_id,
    question_index,
    status
  )
  select
    p.session_id,
    p.id,
    remaining.question_index,
    'missing'
  from public.participants p
  cross join generate_series(
    v_session.question_index,
    v_session.question_count - 1
  ) as remaining(question_index)
  where p.session_id = p_session_id
  on conflict (session_id, participant_id, question_index) do nothing;

  update public.game_sessions
  set state = 'results',
      question_ends_at = null,
      finished_at = clock_timestamp(),
      updated_at = clock_timestamp()
  where id = p_session_id;

  return p_session_id;
end;
$$;

grant execute on function public.end_game_session_early(uuid) to authenticated;
