-- À exécuter dans le SQL Editor Supabase entre deux parties.
-- 1. Autorise de 1 à 50 questions par session.
-- 2. Remplace la création des groupes par la méthode « conformité au groupe » :
--    1 Lucky Luke, 2 Mainstream, 3 Atypiques, 4 Abstentionnistes, 5 Équilibristes.

begin;

alter table public.game_sessions
  drop constraint if exists game_sessions_question_count_check;
alter table public.game_sessions
  add constraint game_sessions_question_count_check
  check (question_count between 1 and 50);

create or replace function public.create_game_session(p_question_count integer)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_session_id uuid;
begin
  if not public.is_organizer() then
    raise exception 'organizer required';
  end if;
  if p_question_count < 1 or p_question_count > 50 then
    raise exception 'question count must be between 1 and 50';
  end if;

  insert into public.game_sessions (question_count, created_by)
  values (p_question_count, auth.uid())
  returning id into v_session_id;

  return v_session_id;
end;
$$;

create or replace function public.create_groups(p_session_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_count integer;
  v_base_capacity integer;
  v_extra integer;
  v_lucky_capacity integer;
  v_mainstream_capacity integer;
  v_atypical_capacity integer;
  v_abstainers_capacity integer;
begin
  if not public.is_organizer() then
    raise exception 'organizer required';
  end if;
  if not exists (
    select 1 from public.game_sessions
    where id = p_session_id and state = 'results'
  ) then
    raise exception 'results are not available';
  end if;

  select count(*) into v_count
  from public.participants
  where session_id = p_session_id;

  if v_count < 5 then
    raise exception 'at least 5 participants are required';
  end if;

  v_base_capacity := v_count / 5;
  v_extra := v_count % 5;
  v_lucky_capacity := v_base_capacity + case when v_extra > 0 then 1 else 0 end;
  v_mainstream_capacity := v_base_capacity + case when v_extra > 1 then 1 else 0 end;
  v_atypical_capacity := v_base_capacity + case when v_extra > 2 then 1 else 0 end;
  v_abstainers_capacity := v_base_capacity + case when v_extra > 3 then 1 else 0 end;

  delete from public.group_assignments where session_id = p_session_id;

  with question_votes as (
    select
      question_index,
      count(*) filter (where choice = 0) as votes_first,
      count(*) filter (where choice = 1) as votes_second
    from public.answers
    where session_id = p_session_id and status = 'answered'
    group by question_index
  ),
  raw_profiles as (
    select
      p.id as participant_id,
      count(a.id) filter (where a.status = 'answered') as answered_count,
      count(a.id) filter (where a.status = 'missing') as missing_count,
      count(a.id) filter (
        where a.status = 'answered'
          and (
            (a.choice = 0 and q.votes_first > q.votes_second)
            or (a.choice = 1 and q.votes_second > q.votes_first)
          )
      ) as majority_count,
      count(a.id) filter (
        where a.status = 'answered'
          and (
            (a.choice = 0 and q.votes_first < q.votes_second)
            or (a.choice = 1 and q.votes_second < q.votes_first)
          )
      ) as minority_count,
      coalesce(avg(a.response_ms) filter (where a.status = 'answered'), 5000)::double precision
        as average_response_ms
    from public.participants p
    left join public.answers a
      on a.session_id = p.session_id and a.participant_id = p.id
    left join question_votes q
      on q.question_index = a.question_index
    where p.session_id = p_session_id
    group by p.id
  ),
  profiles as (
    select
      r.*,
      coalesce(
        r.majority_count::double precision
          / nullif(r.majority_count + r.minority_count, 0),
        0.5
      ) as conformity_ratio
    from raw_profiles r
  ),
  lucky_ranked as (
    select
      p.*,
      row_number() over (
        order by average_response_ms, missing_count, participant_id
      ) as priority
    from profiles p
  ),
  lucky as (
    select participant_id from lucky_ranked where priority <= v_lucky_capacity
  ),
  abstainer_ranked as (
    select
      p.*,
      row_number() over (
        order by
          missing_count desc,
          answered_count,
          average_response_ms desc,
          participant_id
      ) as priority
    from profiles p
    where not exists (select 1 from lucky l where l.participant_id = p.participant_id)
  ),
  abstainers as (
    select participant_id
    from abstainer_ranked
    where priority <= v_abstainers_capacity
  ),
  mainstream_ranked as (
    select
      p.*,
      row_number() over (
        order by
          conformity_ratio desc,
          majority_count desc,
          missing_count,
          average_response_ms,
          participant_id
      ) as priority
    from profiles p
    where not exists (select 1 from lucky l where l.participant_id = p.participant_id)
      and not exists (select 1 from abstainers a where a.participant_id = p.participant_id)
  ),
  mainstream as (
    select participant_id
    from mainstream_ranked
    where priority <= v_mainstream_capacity
  ),
  atypical_ranked as (
    select
      p.*,
      row_number() over (
        order by
          conformity_ratio,
          minority_count desc,
          missing_count,
          average_response_ms,
          participant_id
      ) as priority
    from profiles p
    where not exists (select 1 from lucky l where l.participant_id = p.participant_id)
      and not exists (select 1 from abstainers a where a.participant_id = p.participant_id)
      and not exists (select 1 from mainstream m where m.participant_id = p.participant_id)
  ),
  atypical as (
    select participant_id
    from atypical_ranked
    where priority <= v_atypical_capacity
  ),
  assignments as (
    select participant_id, 1 as group_number from lucky
    union all
    select participant_id, 2 as group_number from mainstream
    union all
    select participant_id, 3 as group_number from atypical
    union all
    select participant_id, 4 as group_number from abstainers
    union all
    select p.participant_id, 5 as group_number
    from profiles p
    where not exists (select 1 from lucky l where l.participant_id = p.participant_id)
      and not exists (select 1 from mainstream m where m.participant_id = p.participant_id)
      and not exists (select 1 from atypical t where t.participant_id = p.participant_id)
      and not exists (select 1 from abstainers a where a.participant_id = p.participant_id)
  )
  insert into public.group_assignments (session_id, participant_id, group_number)
  select
    p_session_id,
    participant_id,
    group_number
  from assignments;

  return 5;
end;
$$;

grant execute on function public.create_game_session(integer) to authenticated;
grant execute on function public.create_groups(uuid) to authenticated;

commit;
