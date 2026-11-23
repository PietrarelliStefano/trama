-- Session documents version 3 (`session/3`: each exercise can say how the teams of the day play it, TrainMind's
-- «Squadre / Sottogruppi A/B / Nessuna»). The functions that read the document take version 3 as version 2: the
-- groups, items and ids are the same. Bodies unchanged otherwise.

create or replace function private.apply_field_op(p_kind text, p jsonb, p_at timestamptz) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_event uuid := (p ->> 'eventId')::uuid;
  v_player uuid := nullif(p ->> 'playerId', '')::uuid;
  v_doc jsonb;
  v_status text;
begin
  if not exists (select 1 from public.events where id = v_event) then
    return 'evento non trovato';
  end if;
  if not private.is_team_member(private.event_team(v_event), array['owner', 'coach', 'staff'])
     or not private.has_module(private.event_org(v_event), 'train') then
    return 'permessi insufficienti';
  end if;
  if v_player is not null and private.player_team(v_player) is distinct from private.event_team(v_event) then
    return 'giocatore non della squadra';
  end if;

  if p_kind = 'attendance' then
    v_status := p ->> 'status';
    if v_status not in ('present', 'absent', 'excused', 'injured', 'late') then return 'stato non valido'; end if;
    insert into public.attendance as a (event_id, player_id, status, late_min, left_early_min, field_at)
    values (v_event, v_player, v_status, (p ->> 'lateMin')::smallint, (p ->> 'leftEarlyMin')::smallint, p_at)
    on conflict (event_id, player_id) do update
      set status = excluded.status, late_min = excluded.late_min, left_early_min = excluded.left_early_min,
          field_at = excluded.field_at
      where a.field_at is null or a.field_at <= excluded.field_at;
    return null;
  elsif p_kind = 'rpe' then
    select status into v_status from public.attendance where event_id = v_event and player_id = v_player;
    if v_status is null or v_status not in ('present', 'late') then
      return 'RPE per un giocatore non presente';
    end if;
    update public.attendance set rpe = (p ->> 'rpe')::smallint where event_id = v_event and player_id = v_player;
    return null;
  elsif p_kind = 'timer' then
    insert into public.session_timers as t (event_id, item_id, group_id, actual_seconds, updated_at)
    values (v_event, p ->> 'itemId', coalesce(p ->> 'groupId', 'main'), least((p ->> 'seconds')::integer, 14400), p_at)
    on conflict (event_id, group_id, item_id) do update
      set actual_seconds = excluded.actual_seconds, updated_at = excluded.updated_at
      where t.updated_at <= excluded.updated_at;
    return null;
  elsif p_kind = 'rating' then
    if (p -> 'value') is null or jsonb_typeof(p -> 'value') = 'null' then
      delete from public.session_ratings where event_id = v_event and player_id = v_player and rater = auth.uid();
    else
      insert into public.session_ratings (event_id, player_id, value, principle_id)
      values (v_event, v_player, (p ->> 'value')::smallint, nullif(p ->> 'principleId', '')::uuid)
      on conflict (event_id, player_id, rater) do update set value = excluded.value, principle_id = excluded.principle_id;
    end if;
    return null;
  elsif p_kind in ('note', 'group_move') then
    select doc into v_doc from public.sessions where event_id = v_event for update;
    if v_doc is null or v_doc ->> 'schema' not in ('session/2', 'session/3') then return 'seduta non trovata'; end if;
    if p_kind = 'note' then
      v_doc := jsonb_set(v_doc, '{notes}', to_jsonb(left(coalesce(p ->> 'text', ''), 500)));
    else
      if not exists (select 1 from jsonb_array_elements(v_doc -> 'groups') g where g ->> 'id' = p ->> 'groupId') then
        return 'gruppo non più nella seduta';
      end if;
      v_doc := jsonb_set(v_doc, '{groups}', (
        select jsonb_agg(case
          when g ->> 'id' = p ->> 'groupId' and g ->> 'id' <> 'main'
            then jsonb_set(g, '{playerIds}', ((case when jsonb_typeof(g -> 'playerIds') = 'array' then g -> 'playerIds' else '[]'::jsonb end) - (p ->> 'playerId')) || to_jsonb(p ->> 'playerId'))
          when jsonb_typeof(g -> 'playerIds') = 'array'
            then jsonb_set(g, '{playerIds}', (g -> 'playerIds') - (p ->> 'playerId'))
          else g end order by ord)
        from jsonb_array_elements(v_doc -> 'groups') with ordinality as x(g, ord)));
    end if;
    update public.sessions set doc = v_doc where event_id = v_event;
    return null;
  end if;
  return 'azione sconosciuta';
exception when others then
  return 'dati non validi: ' || sqlerrm;
end $$;

create or replace function public.get_shared(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  l public.share_links;
  v_team public.teams;
  v_out jsonb;
  v_doc jsonb;
begin
  select * into l from public.share_links where slug = p_slug and revoked_at is null and expires_at > now();
  if not found then return null; end if;
  if l.kind = 'session' then
    select t.* into v_team from public.teams t join public.events e on e.team_id = t.id where e.id = l.target_id;
    select doc into v_doc from public.sessions where event_id = l.target_id;
    select jsonb_build_object(
      'kind', 'session', 'team', v_team.name, 'title', e.title, 'startsAt', e.starts_at, 'durationMin', e.duration_min,
      'location', e.location, 'focus', s.focus, 'md', s.md,
      'groups', coalesce((
        select jsonb_agg(jsonb_build_object('name', g ->> 'name', 'items', coalesce((
          select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
            'name', i ->> 'name', 'phase', i ->> 'phase', 'minutes', i -> 'minutes', 'space', i ->> 'space',
            'players', i ->> 'players', 'description', i ->> 'description', 'coaching', i ->> 'coaching',
            'board', i -> 'board', 'schema', i -> 'schema')) order by n)
          from jsonb_array_elements(g -> 'items') with ordinality as y(i, n)), '[]'::jsonb)) order by ord)
        from jsonb_array_elements(case when v_doc ->> 'schema' in ('session/2', 'session/3') then v_doc -> 'groups'
                                       when v_doc ->> 'schema' = 'session/1' then jsonb_build_array(jsonb_build_object('id', 'main', 'name', 'Principale', 'items', v_doc -> 'items'))
                                       else '[]'::jsonb end) with ordinality as x(g, ord)
        where l.target_ref is null or g ->> 'id' = l.target_ref), '[]'::jsonb))
    into v_out
    from public.events e left join public.sessions s on s.event_id = e.id
    where e.id = l.target_id;
    return v_out;
  end if;
  -- week
  select * into v_team from public.teams where id = l.target_id;
  select jsonb_build_object(
    'kind', 'week', 'team', v_team.name, 'monday', l.target_ref,
    'events', coalesce(jsonb_agg(jsonb_build_object(
      'kind', e.kind, 'startsAt', e.starts_at, 'durationMin', e.duration_min, 'title', e.title,
      'opponent', e.match ->> 'opponent', 'goalsFor', e.match -> 'goalsFor', 'goalsAgainst', e.match -> 'goalsAgainst',
      'md', s.md, 'plannedRpe', s.planned_rpe, 'focus', s.focus,
      'exercises', coalesce((
        select jsonb_agg(jsonb_build_object('name', i ->> 'name', 'minutes', i -> 'minutes', 'principle', i ->> 'principle'))
        from jsonb_array_elements(case when s.doc ->> 'schema' in ('session/2', 'session/3') then (s.doc -> 'groups' -> 0 -> 'items')
                                       when s.doc ->> 'schema' = 'session/1' then s.doc -> 'items' else '[]'::jsonb end) i), '[]'::jsonb),
      'present', (select count(*) from public.attendance a where a.event_id = e.id and a.status in ('present', 'late')),
      'taken', (select count(*) from public.attendance a where a.event_id = e.id),
      'rpes', coalesce((select jsonb_agg(a.rpe) from public.attendance a where a.event_id = e.id and a.rpe is not null and a.status in ('present', 'late')), '[]'::jsonb)
    ) order by e.starts_at), '[]'::jsonb))
  into v_out
  from public.events e left join public.sessions s on s.event_id = e.id
  where e.team_id = l.target_id
    and e.starts_at >= (l.target_ref::date)::timestamp at time zone 'Europe/Rome'
    and e.starts_at < ((l.target_ref::date) + 7)::timestamp at time zone 'Europe/Rome';
  return v_out;
end $$;

create or replace function private.session_rest(p_doc jsonb, p_kinds text[]) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when p_doc is null or p_doc ->> 'schema' not in ('session/2', 'session/3') then p_doc
    else jsonb_set(p_doc, '{groups}', coalesce((
      select jsonb_agg(g order by ord) from jsonb_array_elements(p_doc -> 'groups') with ordinality as x(g, ord)
      where not (g ->> 'kind' = any (p_kinds))), '[]'::jsonb))
  end
$$;

create or replace function public.drill_usage(p_org uuid)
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
        when s.doc ->> 'schema' in ('session/2', 'session/3') then s.doc -> 'groups'
        when s.doc ->> 'schema' = 'session/1'
          then jsonb_build_array(jsonb_build_object('id', 'main', 'items', s.doc -> 'items'))
        else '[]'::jsonb
      end) g
    cross join lateral jsonb_array_elements(coalesce(g -> 'items', '[]'::jsonb)) i
    where t.org_id = p_org
      and e.starts_at <= now()
      and i ->> 'drillId' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and (s.outcome ->> 'status' = 'done'
           or exists (select 1 from public.attendance a where a.event_id = e.id and a.status in ('present', 'late')))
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
