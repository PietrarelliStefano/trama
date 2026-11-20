-- Fix (20/11/2026): creating a team from the app failed with «new row violates row-level security
-- policy for table "teams"». The client inserts with RETURNING, so the new row must pass the SELECT
-- policy; that policy called private.is_team_member(id), which looks the team up in `teams` and, within
-- the same statement, does not see the row being inserted yet. The policy now decides from the row's own
-- columns (org_id, id) and the members table only.

create function private.is_member_of_team(p_org uuid, p_team uuid, p_roles text[] default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.org_id = p_org and m.user_id = auth.uid() and (m.team_id is null or m.team_id = p_team)
      and (p_roles is null or m.role = any (p_roles))
  )
$$;

revoke execute on function private.is_member_of_team(uuid, uuid, text[]) from public, anon;
grant execute on function private.is_member_of_team(uuid, uuid, text[]) to authenticated;

drop policy teams_select on public.teams;
create policy teams_select on public.teams for select to authenticated
  using (private.is_member_of_team(org_id, id));

drop policy teams_update on public.teams;
create policy teams_update on public.teams for update to authenticated
  using (private.is_member_of_team(org_id, id, array['owner', 'coach']))
  with check (private.is_member_of_team(org_id, id, array['owner', 'coach']));
