-- Extra players also for a match (Stefano, 22/11): the guests of an event can be written by Train (any event, as before)
-- or by Squad on a match (players lent by another team for one match). They are never in the squad list, never in the
-- minutes of the result: they count in the call-up, the line-up and the match plan of that match only.

create or replace function private.event_kind(p_event uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select kind from public.events where id = p_event
$$;
revoke all on function private.event_kind(uuid) from public;
grant execute on function private.event_kind(uuid) to authenticated;

drop policy session_guests_write on public.session_guests;
create policy session_guests_write on public.session_guests for all to authenticated
  using (
    (private.can_plan(private.event_team(event_id)) and private.has_module(private.event_org(event_id), 'train'))
    or (private.event_kind(event_id) = 'match'
        and private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
        and private.has_module(private.event_org(event_id), 'squad'))
  )
  with check (
    (private.can_plan(private.event_team(event_id)) and private.has_module(private.event_org(event_id), 'train'))
    or (private.event_kind(event_id) = 'match'
        and private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
        and private.has_module(private.event_org(event_id), 'squad'))
  );
