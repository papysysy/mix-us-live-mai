-- Correctif complet des permissions requises par le frontend.
-- À exécuter dans le SQL Editor Supabase avec le compte propriétaire du projet.

begin;

grant usage on schema public to anon, authenticated;

-- Les écritures directes restent interdites : toutes passent par des fonctions
-- SECURITY DEFINER. RLS continue de filtrer les lectures ci-dessous.
grant select on table public.organizers to authenticated;
grant select on table public.game_sessions to authenticated;
grant select on table public.participants to authenticated;
grant select on table public.answers to authenticated;
grant select on table public.group_assignments to authenticated;

grant execute on function public.get_server_time() to anon, authenticated;
grant execute on function public.is_organizer() to authenticated;
grant execute on function public.create_game_session(integer) to authenticated;
grant execute on function public.join_game_session(uuid, text) to authenticated;
grant execute on function public.start_game_session(uuid) to authenticated;
grant execute on function public.advance_game_session(uuid) to authenticated;
grant execute on function public.submit_answer(uuid, integer, integer) to authenticated;
grant execute on function public.create_groups(uuid) to authenticated;
grant execute on function public.finish_game_session(uuid) to authenticated;
grant execute on function public.reset_game_session(uuid) to authenticated;

-- Confirmer explicitement RLS sans élargir les politiques.
alter table public.organizers enable row level security;
alter table public.game_sessions enable row level security;
alter table public.participants enable row level security;
alter table public.answers enable row level security;
alter table public.group_assignments enable row level security;

commit;

-- Pour vérifier les GRANT depuis le SQL Editor :
-- select grantee, table_name, privilege_type
-- from information_schema.role_table_grants
-- where table_schema = 'public'
--   and table_name in (
--     'organizers',
--     'game_sessions',
--     'participants',
--     'answers',
--     'group_assignments'
--   )
-- order by table_name, grantee, privilege_type;
