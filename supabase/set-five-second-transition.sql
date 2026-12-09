-- À exécuter entre deux parties dans une base déjà installée.
-- Allonge la transition commune à 5 secondes entre les questions.

create or replace function public.advance_game_session(p_session_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_session public.game_sessions%rowtype;
  v_now timestamptz;
  v_next_start timestamptz;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  select * into v_session
  from public.game_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'session not found';
  end if;
  if v_session.state <> 'running' then
    return p_session_id;
  end if;

  loop
    v_now := clock_timestamp();
    exit when v_session.question_ends_at is null
      or v_session.question_ends_at > v_now;

    insert into public.answers (
      session_id,
      participant_id,
      question_index,
      status
    )
    select
      p.session_id,
      p.id,
      v_session.question_index,
      'missing'
    from public.participants p
    where p.session_id = p_session_id
    on conflict (session_id, participant_id, question_index) do nothing;

    if v_session.question_index + 1 >= v_session.question_count then
      update public.game_sessions
      set state = 'results',
          question_ends_at = null,
          finished_at = clock_timestamp(),
          updated_at = clock_timestamp()
      where id = p_session_id;
      exit;
    end if;

    v_next_start := v_session.question_ends_at + interval '5 seconds';
    update public.game_sessions
    set question_index = question_index + 1,
        question_started_at = v_next_start,
        question_ends_at = v_next_start + interval '7 seconds',
        updated_at = clock_timestamp()
    where id = p_session_id
    returning * into v_session;
  end loop;

  return p_session_id;
end;
$$;

grant execute on function public.advance_game_session(uuid) to authenticated;
