-- How the exercises of a session went (TrainMind's «Dopo» tab, parity block of 23/11): for each exercise,
-- by "<group>:<item>" as the field timers, whether it was done (default yes) and the coach's rating
-- («funzionato» = good, «da rivedere» = review). Kept beside the session document, so `session/2` and the
-- functions that read it (field mode, share links, staff groups) do not change. Written by whoever writes the
-- session (its RLS).

alter table public.sessions add column outcome jsonb null;
alter table public.sessions add constraint sessions_outcome_shape
  check (outcome is null or (jsonb_typeof(outcome) = 'object' and octet_length(outcome::text) <= 65536));

-- Uses of the organisation's library exercises (TrainMind's `usi`, `ultimoUso`, `valutazione`): exercises
-- taken from the library (`drillId`) in sessions already held (someone present), not marked as skipped; the
-- rating is the latest one given. Computed from the sessions, so a drill is never rewritten (its version
-- stays: no «newer in the library» after a use). Invoker's rights: each sees what the RLS lets them see.
create function public.drill_usage(p_org uuid)
returns table (drill_id uuid, uses integer, last_used date, rating text)
language sql stable security invoker set search_path = '' as $$
  with items as (
    select (e.starts_at at time zone 'Europe/Rome')::date as day,
           g ->> 'id' as gid,
           i ->> 'id' as iid,
           i ->> 'drillId' as drill,
           s.outcome
    from public.sessions s
    join public.events e on e.id = s.event_id
    join public.teams t on t.id = e.team_id
    cross join lateral jsonb_array_elements(
      case
        when s.doc ->> 'schema' = 'session/2' then s.doc -> 'groups'
        when s.doc ->> 'schema' = 'session/1'
          then jsonb_build_array(jsonb_build_object('id', 'main', 'items', s.doc -> 'items'))
        else '[]'::jsonb
      end) g
    cross join lateral jsonb_array_elements(coalesce(g -> 'items', '[]'::jsonb)) i
    where t.org_id = p_org
      and e.starts_at <= now()
      and i ->> 'drillId' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and exists (select 1 from public.attendance a where a.event_id = e.id and a.status in ('present', 'late'))
  ),
  marked as (
    select drill, day, outcome -> 'items' -> (gid || ':' || iid) as o from items
  )
  select drill::uuid,
         count(*)::integer,
         max(day),
         (array_agg(o ->> 'rating' order by day desc) filter (where o ->> 'rating' in ('good', 'review')))[1]
  from marked
  where coalesce(o ->> 'done', 'true') <> 'false'
  group by drill
$$;
revoke all on function public.drill_usage(uuid) from public, anon;
grant execute on function public.drill_usage(uuid) to authenticated;
