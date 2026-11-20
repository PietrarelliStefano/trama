-- F11, permissions by staff function (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F11), first part: the analyst and
-- the team manager read the planning but do not change it (sessions, season, cycles). Owner and coach always
-- plan; staff plans unless their function is analyst or team manager. Finer rules (the fitness coach only on
-- the recovery group, the goalkeeping coach only on the goalkeepers) come with the session editor by group.

create function private.can_plan(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m join public.teams t on t.org_id = m.org_id
    where t.id = p_team and m.user_id = auth.uid() and (m.team_id is null or m.team_id = p_team)
      and (m.role in ('owner', 'coach')
           or (m.role = 'staff' and coalesce(m.staff_function, '') not in ('analyst', 'team_manager')))
  )
$$;
revoke execute on function private.can_plan(uuid) from public, anon;
grant execute on function private.can_plan(uuid) to authenticated;

drop policy sessions_write on public.sessions;
create policy sessions_write on public.sessions for all to authenticated
  using (private.can_plan(private.event_team(event_id)) and private.has_module(private.event_org(event_id), 'train'))
  with check (private.can_plan(private.event_team(event_id)) and private.has_module(private.event_org(event_id), 'train'));

drop policy seasons_write on public.seasons;
create policy seasons_write on public.seasons for all to authenticated
  using (private.can_plan(team_id) and private.has_module(private.team_org(team_id), 'train'))
  with check (private.can_plan(team_id) and private.has_module(private.team_org(team_id), 'train'));

drop policy cycles_write on public.cycles;
create policy cycles_write on public.cycles for all to authenticated
  using (private.can_plan(private.season_team(season_id)) and private.has_module(private.team_org(private.season_team(season_id)), 'train'))
  with check (private.can_plan(private.season_team(season_id)) and private.has_module(private.team_org(private.season_team(season_id)), 'train'));

drop policy cycle_principles_write on public.cycle_principles;
create policy cycle_principles_write on public.cycle_principles for all to authenticated
  using (private.can_plan(private.cycle_team(cycle_id)) and private.has_module(private.team_org(private.cycle_team(cycle_id)), 'train'))
  with check (private.can_plan(private.cycle_team(cycle_id)) and private.has_module(private.team_org(private.cycle_team(cycle_id)), 'train'));
