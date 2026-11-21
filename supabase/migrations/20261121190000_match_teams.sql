-- Match → Train link: the teams Trama Match can send analyses to (it has to choose one after signing in, before
-- it knows any organisation id): teams of the organisations where the user may send and `match` is active.

create function public.match_teams()
returns table (team_id uuid, org_id uuid, team_name text, org_name text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.org_id, t.name, o.name
  from public.teams t join public.orgs o on o.id = t.org_id
  where private.can_send_match(t.org_id)
  order by o.name, t.name
$$;
revoke execute on function public.match_teams() from public, anon;
grant execute on function public.match_teams() to authenticated;
