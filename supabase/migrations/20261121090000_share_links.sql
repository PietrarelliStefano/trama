-- Trama Train F5, sharing (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F5, §3, §4): read-only links, revocable,
-- 30 days by default. `session`: the session for the players (time, place, focus, exercises and drawings of
-- one group or all), never staff notes, loads, teams or names. `week`: the week for the club's sporting
-- director (sessions, attendance as counts, RPE as team means, matches), never names or wellness.
-- Created and revoked by owner, coach and staff with `train`; anyone with the slug reads through `get_shared`.

create table public.share_links (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  kind       text not null check (kind in ('session', 'week')),
  target_id  uuid not null,
  target_ref text null check (target_ref is null or char_length(target_ref) <= 40),
  slug       text not null unique,
  expires_at timestamptz not null default now() + interval '30 days',
  revoked_at timestamptz null,
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now()
);

alter table public.share_links enable row level security;
create policy share_links_select on public.share_links for select to authenticated
  using (private.is_org_member(org_id, array['owner', 'coach', 'staff', 'viewer']));
revoke all on public.share_links from anon, authenticated;
grant select on public.share_links to authenticated;

-- Creates a link; `p_target` is the event (session) or the team (week), `p_ref` the group id or the Monday.
create function public.create_share(p_kind text, p_target uuid, p_ref text default null, p_days integer default 30)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
  v_slug text;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if p_kind = 'session' then
    select team_id into v_team from public.events where id = p_target and kind = 'training';
  elsif p_kind = 'week' then
    v_team := p_target;
    if p_ref is null or p_ref !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'settimana non valida' using errcode = '22023'; end if;
  else
    raise exception 'tipo di link sconosciuto' using errcode = '22023';
  end if;
  if v_team is null or not private.is_team_member(v_team, array['owner', 'coach', 'staff'])
     or not private.has_module(private.team_org(v_team), 'train') then
    raise exception 'permessi insufficienti' using errcode = '42501';
  end if;
  v_slug := substr(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_'), 1, 22);
  insert into public.share_links (org_id, kind, target_id, target_ref, slug, expires_at)
  values (private.team_org(v_team), p_kind, p_target, p_ref, v_slug, now() + make_interval(days => greatest(1, least(p_days, 365))));
  return v_slug;
end $$;

create function public.revoke_share(p_slug text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.share_links set revoked_at = now()
  where slug = p_slug and revoked_at is null
    and private.is_org_member(org_id, array['owner', 'coach', 'staff']);
  if not found then raise exception 'link non trovato' using errcode = '42501'; end if;
end $$;

-- What a link shows, only publishable fields; null when it does not exist, is expired or revoked.
create function public.get_shared(p_slug text) returns jsonb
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
        from jsonb_array_elements(case when v_doc ->> 'schema' = 'session/2' then v_doc -> 'groups'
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
        from jsonb_array_elements(case when s.doc ->> 'schema' = 'session/2' then (s.doc -> 'groups' -> 0 -> 'items')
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

revoke execute on function public.create_share(text, uuid, text, integer), public.revoke_share(text), public.get_shared(text) from public;
grant execute on function public.create_share(text, uuid, text, integer), public.revoke_share(text) to authenticated;
grant execute on function public.get_shared(text) to anon, authenticated;
