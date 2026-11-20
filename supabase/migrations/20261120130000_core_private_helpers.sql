-- Security advisor of Supabase (20/11/2026): the core's policy helpers were callable as RPC by any
-- signed-in user (player_team / event_team would tell the team of any known player or event id).
-- They move to the `private` schema, which the API does not expose. Policies refer to functions
-- by identity, so they keep working; the trigger that called them by name is rewritten.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter function public.is_org_member(uuid, text[]) set schema private;
alter function public.is_team_member(uuid, text[]) set schema private;
alter function public.is_own_player(uuid) set schema private;
alter function public.player_team(uuid) set schema private;
alter function public.event_team(uuid) set schema private;

create or replace function public.attendance_same_team() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.player_team(new.player_id) is distinct from private.event_team(new.event_id) then
    raise exception 'giocatore e evento di squadre diverse' using errcode = '23514';
  end if;
  return new;
end $$;

revoke execute on function public.attendance_same_team() from public, anon, authenticated;
