-- À exécuter dans le SQL Editor Supabase avant la prochaine création de groupes.
-- Les groupes 1 à 5 deviennent respectivement :
-- 1 Lucky Luke, 2 Les gens biens, 3 Ceux qui se trompent,
-- 4 Les abstentionnistes, 5 Les autres.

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
  v_ones_capacity integer;
  v_twos_capacity integer;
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
  v_ones_capacity := v_base_capacity + case when v_extra > 1 then 1 else 0 end;
  v_twos_capacity := v_base_capacity + case when v_extra > 2 then 1 else 0 end;
  v_abstainers_capacity := v_base_capacity + case when v_extra > 3 then 1 else 0 end;

  delete from public.group_assignments where session_id = p_session_id;

  with profiles as (
    select
      p.id as participant_id,
      count(a.*) filter (where a.status = 'answered') as answered_count,
      count(a.*) filter (where a.status = 'missing') as missing_count,
      count(a.*) filter (where a.status = 'answered' and a.choice = 0) as ones_count,
      count(a.*) filter (where a.status = 'answered' and a.choice = 1) as twos_count,
      coalesce(
        avg(a.response_ms) filter (where a.status = 'answered'),
        7000
      )::double precision as average_response_ms
    from public.participants p
    left join public.answers a
      on a.session_id = p.session_id and a.participant_id = p.id
    where p.session_id = p_session_id
    group by p.id
  ),
  lucky_ranked as (
    select p.*,
      row_number() over (
        order by average_response_ms, missing_count, participant_id
      ) as priority
    from profiles p
  ),
  lucky as (
    select participant_id from lucky_ranked
    where priority <= v_lucky_capacity
  ),
  abstainer_ranked as (
    select p.*,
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
    select participant_id from abstainer_ranked
    where priority <= v_abstainers_capacity
  ),
  ones_ranked as (
    select p.*,
      row_number() over (
        order by
          (ones_count - twos_count) desc,
          ones_count desc,
          missing_count,
          average_response_ms,
          participant_id
      ) as priority
    from profiles p
    where not exists (select 1 from lucky l where l.participant_id = p.participant_id)
      and not exists (select 1 from abstainers a where a.participant_id = p.participant_id)
  ),
  ones as (
    select participant_id from ones_ranked
    where priority <= v_ones_capacity
  ),
  twos_ranked as (
    select p.*,
      row_number() over (
        order by
          (twos_count - ones_count) desc,
          twos_count desc,
          missing_count,
          average_response_ms,
          participant_id
      ) as priority
    from profiles p
    where not exists (select 1 from lucky l where l.participant_id = p.participant_id)
      and not exists (select 1 from abstainers a where a.participant_id = p.participant_id)
      and not exists (select 1 from ones o where o.participant_id = p.participant_id)
  ),
  twos as (
    select participant_id from twos_ranked
    where priority <= v_twos_capacity
  ),
  assignments as (
    select participant_id, 1 as group_number from lucky
    union all
    select participant_id, 2 as group_number from ones
    union all
    select participant_id, 3 as group_number from twos
    union all
    select participant_id, 4 as group_number from abstainers
    union all
    select p.participant_id, 5 as group_number
    from profiles p
    where not exists (select 1 from lucky l where l.participant_id = p.participant_id)
      and not exists (select 1 from ones o where o.participant_id = p.participant_id)
      and not exists (select 1 from twos t where t.participant_id = p.participant_id)
      and not exists (select 1 from abstainers a where a.participant_id = p.participant_id)
  )
  insert into public.group_assignments (session_id, participant_id, group_number)
  select p_session_id, participant_id, group_number
  from assignments;

  return 5;
end;
$$;

grant execute on function public.create_groups(uuid) to authenticated;
