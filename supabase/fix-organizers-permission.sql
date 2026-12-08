-- Correctif ciblé pour « permission denied for table organizers ».
-- À exécuter dans le SQL Editor Supabase.

grant select on table public.organizers to authenticated;

alter function public.is_organizer()
  security definer;

alter function public.is_organizer()
  set search_path = public, auth;

grant execute on function public.is_organizer() to authenticated;

-- Contrôle : la requête doit renvoyer true pour l’utilisateur organisateur.
-- select public.is_organizer();
