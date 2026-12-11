-- Jeu de test déterministe pour vérifier la répartition des 25 participants.
--
-- IMPORTANT
-- - Exécutez ce script uniquement hors partie active : il crée une session en état
--   "résultats", et la règle "une seule session active" interdit de la cumuler.
-- - Il crée 25 comptes anonymes techniques dans auth.users avec des UUID fixes.
-- - Pour supprimer le jeu après le test, utilisez la requête de nettoyage à la fin.

begin;

do $$
declare
  v_organizer_id uuid;
  v_session_id uuid := '99999999-9999-4999-8999-999999999999'::uuid;
begin
  if exists (
    select 1
    from public.game_sessions
    where state in ('waiting', 'running', 'results')
  ) then
    raise exception
      'Une session est déjà active. Terminez-la et réinitialisez-la avant le test.';
  end if;

  select user_id
  into v_organizer_id
  from public.organizers
  order by created_at
  limit 1;

  if v_organizer_id is null then
    raise exception 'Aucun organisateur n’est enregistré dans public.organizers.';
  end if;

  perform set_config(
    'request.jwt.claim.sub',
    v_organizer_id::text,
    true
  );

  insert into auth.users (
    id,
    aud,
    role,
    raw_app_meta_data,
    raw_user_meta_data,
    is_anonymous,
    created_at,
    updated_at
  )
  select
    ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
    'authenticated',
    'authenticated',
    '{"provider":"anonymous","providers":["anonymous"]}'::jsonb,
    jsonb_build_object('test_user', true, 'test_number', n),
    true,
    clock_timestamp(),
    clock_timestamp()
  from generate_series(1, 25) n
  on conflict (id) do update
  set raw_user_meta_data = excluded.raw_user_meta_data,
      updated_at = clock_timestamp();

  insert into public.game_sessions (
    id,
    session_code,
    state,
    question_count,
    question_order,
    question_index,
    question_started_at,
    question_ends_at,
    created_by,
    started_at,
    finished_at
  )
  values (
    v_session_id,
    'AB25CD',
    'results',
    21,
    array[
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
      11, 12, 13, 14, 15, 16, 17, 18, 19, 20
    ],
    20,
    null,
    null,
    v_organizer_id,
    clock_timestamp() - interval '5 minutes',
    clock_timestamp()
  );

  insert into public.participants (id, session_id, nickname, joined_at)
  select
    ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
    v_session_id,
    'Test ' || lpad(n::text, 2, '0'),
    clock_timestamp() - make_interval(secs => 26 - n)
  from generate_series(1, 25) n;

  insert into public.answers (
    session_id,
    participant_id,
    question_index,
    choice,
    status,
    answered_at,
    response_ms
  )
  select
    v_session_id,
    ('00000000-0000-4000-8000-' || lpad(p.n::text, 12, '0'))::uuid,
    q.n,
    case
      -- Profils rapides et mainstream : réponse majoritaire.
      when p.n between 1 and 5 then q.n % 2
      -- Abstentionnistes : réponses majoritaires sur les rares questions répondues.
      when p.n between 6 and 10 then q.n % 2
      -- Mainstream avec quelques écarts.
      when p.n between 11 and 15 then
        case when q.n % 7 = 0 then 1 - (q.n % 2) else q.n % 2 end
      -- Atypiques : réponse inverse de la majorité.
      when p.n between 16 and 20 then 1 - (q.n % 2)
      -- Équilibristes : moitié majorité, moitié minorité.
      else
        case when q.n % 2 = p.n % 2 then q.n % 2 else 1 - (q.n % 2) end
    end,
    'answered',
    clock_timestamp() - make_interval(secs => (21 - q.n) * 10),
    case
      when p.n between 1 and 5 then 500 + p.n * 60 + q.n * 10
      when p.n between 6 and 10 then 4100 + (p.n - 6) * 100 + q.n * 15
      when p.n between 11 and 15 then 1900 + (p.n - 11) * 120 + q.n * 20
      when p.n between 16 and 20 then 2500 + (p.n - 16) * 110 + q.n * 15
      else 2800 + (p.n - 21) * 100 + q.n * 20
    end
  from generate_series(1, 25) p(n)
  cross join generate_series(0, 20) q(n)
  where not (
    p.n between 6 and 10
    and q.n < 15
  );

  insert into public.answers (
    session_id,
    participant_id,
    question_index,
    status
  )
  select
    v_session_id,
    ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
    question_index,
    'missing'
  from generate_series(6, 10) n
  cross join generate_series(0, 14) question_index;

  perform public.create_groups(v_session_id);
end;
$$;

commit;

-- Aperçu des profils calculés.
select
  p.nickname,
  count(a.*) filter (where a.status = 'answered') as reponses,
  count(a.*) filter (where a.status = 'missing') as absences,
  round(avg(a.response_ms) filter (where a.status = 'answered') / 1000.0, 2)
    as temps_moyen_s
from public.participants p
join public.answers a
  on a.session_id = p.session_id
 and a.participant_id = p.id
where p.session_id = '99999999-9999-4999-8999-999999999999'
group by p.nickname
order by p.nickname;

-- Résultat de la répartition.
select
  case g.group_number
    when 1 then 'Lucky Luke'
    when 2 then 'Mainstream'
    when 3 then 'Atypiques'
    when 4 then 'Les abstentionnistes'
    when 5 then 'Les équilibristes'
  end as groupe,
  g.group_number,
  p.nickname
from public.group_assignments g
join public.participants p
  on p.session_id = g.session_id
 and p.id = g.participant_id
where g.session_id = '99999999-9999-4999-8999-999999999999'
order by g.group_number, p.nickname;

-- Résumé : chaque ligne doit contenir 5 personnes.
select
  group_number,
  count(*) as participants
from public.group_assignments
where session_id = '99999999-9999-4999-8999-999999999999'
group by group_number
order by group_number;

-- NETTOYAGE APRÈS LE TEST
-- Supprime la session, ses participants, réponses et groupes, mais aussi les
-- 25 comptes anonymes techniques créés par ce script.
--
-- begin;
-- delete from public.game_sessions
-- where id = '99999999-9999-4999-8999-999999999999';
-- delete from auth.users
-- where id in (
--   select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
--   from generate_series(1, 25) n
-- );
-- commit;
