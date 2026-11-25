-- Beta and admin dashboard, phase P1 (docs/BETA_ADMIN.md, approved 25/11/2026). We record actions, never
-- contents: a closed list of events with a few fixed-value properties, the reports the testers write and the
-- errors of the app. Every account is a tester (decision 3: those who sign up without an invitation land in the
-- cohort `spontanei`); a short notice tells them what is measured and they can object in the settings (decision
-- 1: notice, no consent). Only the admin (private.admins, filled by hand in the SQL editor) reads, and only
-- through the admin_* functions, which return counts and timelines, never a column of content.
-- Nothing here is reachable as a table through the API: every read and write goes through a function.

-- ── admin ───────────────────────────────────────────────────────────────

create table private.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
revoke all on private.admins from public, anon, authenticated;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins a where a.user_id = auth.uid())
$$;
revoke execute on function private.is_admin() from public, anon, authenticated;

create function private.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'riservato all''amministratore' using errcode = '42501';
  end if;
end $$;
revoke execute on function private.require_admin() from public, anon, authenticated;

-- ── testers ─────────────────────────────────────────────────────────────

create table public.beta_testers (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  cohort         text not null default 'spontanei' check (cohort ~ '^[a-z0-9][a-z0-9-]{0,29}$'),
  source         text not null default 'spontaneous' check (source in ('invited', 'spontaneous')),
  status         text not null default 'active' check (status in ('active', 'paused', 'left')),
  admin_note     text null check (admin_note is null or char_length(admin_note) <= 500),
  joined_at      timestamptz not null default now(),
  notice_seen_at timestamptz null,
  opted_out_at   timestamptz null
);
alter table public.beta_testers enable row level security;
revoke all on public.beta_testers from anon, authenticated;

-- The accounts that exist today are the colleagues already trying Trama (decision 3).
insert into public.beta_testers (user_id, cohort, source, joined_at)
select u.id, 'colleghi', 'invited', coalesce(u.created_at, now()) from auth.users u
on conflict do nothing;

/** The tester row of a user, created on first use (accounts made after this migration: `spontanei`). */
create function private.ensure_tester(p_user uuid) returns public.beta_testers
language plpgsql security definer set search_path = '' as $$
declare
  v public.beta_testers;
begin
  insert into public.beta_testers (user_id, joined_at)
  select p_user, coalesce((select u.created_at from auth.users u where u.id = p_user), now())
  on conflict (user_id) do nothing;
  select * into v from public.beta_testers where user_id = p_user;
  return v;
end $$;
revoke execute on function private.ensure_tester(uuid) from public, anon, authenticated;

/** What the app needs to know about the signed-in user: admin, notice already seen, measurement refused. */
create function public.my_beta() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.beta_testers;
begin
  if auth.uid() is null then return null; end if;
  v := private.ensure_tester(auth.uid());
  return jsonb_build_object('admin', private.is_admin(), 'noticeSeen', v.notice_seen_at is not null,
                            'optedOut', v.opted_out_at is not null);
end $$;

create function public.beta_notice_seen() returns void
language sql security definer set search_path = '' as $$
  select private.ensure_tester(auth.uid());
  update public.beta_testers set notice_seen_at = coalesce(notice_seen_at, now()) where user_id = auth.uid();
$$;

/** The right to object (decision 1): true = no more events from this account; false = measured again. */
create function public.beta_set_opt_out(p_out boolean) returns void
language sql security definer set search_path = '' as $$
  select private.ensure_tester(auth.uid());
  update public.beta_testers set opted_out_at = case when p_out then coalesce(opted_out_at, now()) end
  where user_id = auth.uid();
$$;

-- ── events ──────────────────────────────────────────────────────────────

-- The closed list (§5). Each property is a list of allowed strings, "int" (0–100000) or "bool". The same
-- object is in apps/web/src/telemetry/events.ts; a test compares it with the latest list in the migrations,
-- so a new event means a new migration that replaces this table's rows.
create table private.event_catalog (
  name  text primary key check (name ~ '^[a-z]+\.[a-z_]+$'),
  props jsonb not null check (jsonb_typeof(props) = 'object')
);
revoke all on private.event_catalog from public, anon, authenticated;

insert into private.event_catalog (name, props)
select key, value from jsonb_each($events$
{
  "app.open": { "entry": ["direct", "link", "pwa"] },
  "page.view": {},
  "notice.seen": {},
  "player.created": {},
  "event.created": { "kind": ["match", "training", "other"] },
  "attendance.saved": { "with_rpe": "bool" },
  "availability.saved": {},
  "session.saved": {},
  "session.printed": {},
  "week.saved": {},
  "weekmodel.saved": {},
  "drill.saved": {},
  "season.saved": {},
  "principle.saved": {},
  "rating.saved": {},
  "evaluation.saved": {},
  "fieldmode.synced": { "ops": "int" },
  "board.saved": {},
  "board.exported": { "format": ["mp4", "webm", "png", "pdf", "svg"] },
  "share.created": { "kind": ["session", "week"] },
  "ai.used": { "kind": ["week", "session", "chat", "review", "exercise", "drawing", "adapt", "board", "today"], "ok": "bool" },
  "import.done": { "source": ["trainmind", "ical"] },
  "callup.saved": {},
  "lineup.saved": {},
  "result.saved": {},
  "matchplan.saved": {},
  "staff.invited": {},
  "search.used": {},
  "feedback.sent": { "kind": ["problem", "idea", "question", "other"] }
}
$events$::jsonb);

create table public.usage_events (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  org_id      uuid null references public.orgs (id) on delete set null,
  session_id  uuid not null,
  name        text not null check (name ~ '^[a-z]+\.[a-z_]+$'),   -- checked against the catalog by track()
  props       jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and octet_length(props::text) <= 1024),
  route       text null check (route is null or (char_length(route) <= 200 and route ~ '^#/[A-Za-z0-9/:_-]*$')),
  device      text null check (device in ('phone', 'tablet', 'desktop')),
  standalone  boolean not null default false,
  app_version text null check (app_version is null or app_version ~ '^[A-Za-z0-9._-]{1,40}$'),
  created_at  timestamptz not null default now()
);
create index usage_events_user on public.usage_events (user_id, created_at);
create index usage_events_time on public.usage_events (created_at);
alter table public.usage_events enable row level security;
revoke all on public.usage_events from anon, authenticated;

/** Events that are not a real use: opening the app or a page, reading the notice. */
create function private.meaningful(p_name text) returns boolean
language sql immutable set search_path = '' as $$
  select p_name not in ('app.open', 'page.view', 'notice.seen')
$$;
revoke execute on function private.meaningful(text) from public, anon, authenticated;

/** Null when the event is in the list with allowed properties, otherwise why not. */
create function private.event_problem(p_name text, p_props jsonb) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_spec jsonb;
  k text;
  v jsonb;
  s jsonb;
begin
  select c.props into v_spec from private.event_catalog c where c.name = p_name;
  if v_spec is null then return 'evento sconosciuto: ' || coalesce(p_name, 'null'); end if;
  if jsonb_typeof(p_props) <> 'object' then return 'proprietà non valide'; end if;
  for k, v in select * from jsonb_each(p_props) loop
    s := v_spec -> k;
    if s is null then return 'proprietà non prevista: ' || k; end if;
    if jsonb_typeof(s) = 'array' then
      if jsonb_typeof(v) <> 'string' or not (s ? (v #>> '{}')) then return 'valore non previsto: ' || k; end if;
    elsif s = '"int"'::jsonb then
      if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric <> trunc((v #>> '{}')::numeric)
         or (v #>> '{}')::numeric not between 0 and 100000 then return 'numero non valido: ' || k; end if;
    elsif s = '"bool"'::jsonb then
      if jsonb_typeof(v) <> 'boolean' then return 'valore non valido: ' || k; end if;
    else
      return 'catalogo non valido: ' || k;
    end if;
  end loop;
  return null;
end $$;
revoke execute on function private.event_problem(text, jsonb) from public, anon, authenticated;

/**
 * A batch of events from the app: [{ name, props?, route?, at? }], at most 50. One event out of the list (or with
 * a property out of its list) refuses the whole batch: the client is wrong and a test should see it. Admins and
 * those who objected are skipped in silence; at most 3000 events a day per account.
 */
create function public.track(p_events jsonb, p_session uuid, p_device text default null,
                             p_standalone boolean default false, p_version text default null,
                             p_org uuid default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_tester public.beta_testers;
  v_org uuid;
  e jsonb;
  v_problem text;
  v_at timestamptz;
  v_n integer := 0;
begin
  if v_user is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 50 then
    raise exception 'al massimo 50 eventi per invio' using errcode = '22023';
  end if;
  for e in select * from jsonb_array_elements(p_events) loop
    v_problem := private.event_problem(e ->> 'name', coalesce(e -> 'props', '{}'::jsonb));
    if v_problem is not null then raise exception '%', v_problem using errcode = '22023'; end if;
  end loop;
  if private.is_admin() then return 0; end if;
  v_tester := private.ensure_tester(v_user);
  if v_tester.opted_out_at is not null then return 0; end if;
  if (select count(*) from public.usage_events u
      where u.user_id = v_user and u.created_at > now() - interval '1 day') >= 3000 then
    return 0;
  end if;
  -- The organisation only if the user belongs to it.
  v_org := case when p_org is not null and exists (select 1 from public.members m where m.org_id = p_org and m.user_id = v_user)
                then p_org end;
  for e in select * from jsonb_array_elements(p_events) loop
    v_at := now();
    begin
      if e ? 'at' then v_at := (e ->> 'at')::timestamptz; end if;
    exception when others then v_at := now();
    end;
    if v_at < now() - interval '1 day' or v_at > now() + interval '5 minutes' then v_at := now(); end if;
    insert into public.usage_events (user_id, org_id, session_id, name, props, route, device, standalone, app_version, created_at)
    values (v_user, v_org, p_session, e ->> 'name', coalesce(e -> 'props', '{}'::jsonb), e ->> 'route',
            p_device, coalesce(p_standalone, false), p_version, v_at);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ── errors ──────────────────────────────────────────────────────────────

create table public.client_errors (
  id          bigint generated always as identity primary key,
  user_id     uuid null references auth.users (id) on delete cascade,
  fingerprint text not null check (fingerprint ~ '^[A-Za-z0-9]{1,64}$'),
  message     text not null check (char_length(message) <= 300),
  stack       text null check (stack is null or char_length(stack) <= 4000),
  route       text null check (route is null or char_length(route) <= 200),
  app_version text null check (app_version is null or char_length(app_version) <= 40),
  device      text null check (device in ('phone', 'tablet', 'desktop')),
  browser     text null check (browser is null or char_length(browser) <= 20),
  created_at  timestamptz not null default now()
);
create index client_errors_time on public.client_errors (created_at);
create index client_errors_user on public.client_errors (user_id, created_at);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;

/** An error of the app (also for those who objected: it is needed to make the app work). 200 a day per account. */
create function public.report_error(p_fingerprint text, p_message text, p_stack text default null,
                                    p_route text default null, p_version text default null,
                                    p_device text default null, p_browser text default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  if (select count(*) from public.client_errors c
      where c.user_id = auth.uid() and c.created_at > now() - interval '1 day') >= 200 then
    return;
  end if;
  insert into public.client_errors (user_id, fingerprint, message, stack, route, app_version, device, browser)
  values (auth.uid(), left(regexp_replace(coalesce(p_fingerprint, ''), '[^A-Za-z0-9]', '', 'g'), 64),
          left(coalesce(p_message, ''), 300), left(p_stack, 4000), left(p_route, 200), left(p_version, 40),
          case when p_device in ('phone', 'tablet', 'desktop') then p_device end, left(p_browser, 20));
end $$;

-- ── reports («Segnala») ─────────────────────────────────────────────────

create table public.feedback (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  org_id          uuid null references public.orgs (id) on delete set null,
  kind            text not null check (kind in ('problem', 'idea', 'question', 'other')),
  body            text not null check (char_length(btrim(body)) between 1 and 2000),
  route           text null check (route is null or char_length(route) <= 200),
  app_version     text null check (app_version is null or char_length(app_version) <= 40),
  device          text null check (device in ('phone', 'tablet', 'desktop')),
  screenshot_path text null,   -- P2: private bucket `feedback`
  status          text not null default 'new' check (status in ('new', 'read', 'in_progress', 'done', 'dismissed')),
  admin_reply     text null check (admin_reply is null or char_length(admin_reply) <= 2000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index feedback_user on public.feedback (user_id, created_at);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

create function public.send_feedback(p_kind text, p_body text, p_route text default null,
                                     p_version text default null, p_device text default null,
                                     p_org uuid default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  if (select count(*) from public.feedback f where f.user_id = auth.uid() and f.created_at > now() - interval '1 day') >= 30 then
    raise exception 'troppe segnalazioni oggi: riprova domani' using errcode = '22023';
  end if;
  perform private.ensure_tester(auth.uid());
  insert into public.feedback (user_id, org_id, kind, body, route, app_version, device)
  values (auth.uid(),
          case when p_org is not null and exists (select 1 from public.members m where m.org_id = p_org and m.user_id = auth.uid())
               then p_org end,
          p_kind, btrim(p_body), left(p_route, 200), left(p_version, 40),
          case when p_device in ('phone', 'tablet', 'desktop') then p_device end)
  returning id into v_id;
  return v_id;
end $$;

/** The reports the user sent, with status and reply. */
create function public.my_feedback() returns table (id uuid, kind text, body text, status text, admin_reply text,
                                                     created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id, f.kind, f.body, f.status, f.admin_reply, f.created_at from public.feedback f
  where f.user_id = auth.uid() order by f.created_at desc limit 20
$$;

-- ── what the admin reads ────────────────────────────────────────────────

/** Teams the user works on (owner, coach or staff; a member without team works on all the organisation's). */
create function private.user_teams(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct t.id from public.members m
  join public.teams t on t.org_id = m.org_id and (m.team_id is null or m.team_id = t.id)
  where m.user_id = p_user and m.role in ('owner', 'coach', 'staff')
$$;
revoke execute on function private.user_teams(uuid) from public, anon, authenticated;

/** Day in Rome (the rules of the database reason in Rome's time zone). */
create function private.rome_day(p_at timestamptz) returns date
language sql immutable set search_path = '' as $$ select (p_at at time zone 'Europe/Rome')::date $$;
revoke execute on function private.rome_day(timestamptz) from public, anon, authenticated;

/**
 * The seven steps (§6), each with the moment it was reached or null: entered, team ready (15 players and an
 * event), first session with an exercise, first board, a week with 3 sessions, used on the field (attendance on
 * 3 trainings or field mode), habitual (active in 3 of the last 4 weeks; dated today while it holds).
 */
create function private.tester_steps(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with teams as (select private.user_teams(p_user) as id),
  ready as (
    select min(greatest(x.fifteenth, x.first_event)) as at from (
      select (select p.created_at from public.players p where p.team_id = t.id order by p.created_at offset 14 limit 1) as fifteenth,
             (select min(e.created_at) from public.events e where e.team_id = t.id) as first_event
      from teams t) x
    where x.fifteenth is not null and x.first_event is not null
  ),
  sess as (
    select e.starts_at, e.created_at from public.sessions s
    join public.events e on e.id = s.event_id
    where e.team_id in (select id from teams)
      and s.doc is not null
      and (jsonb_path_exists(s.doc, '$.groups[*].items[0]') or jsonb_path_exists(s.doc, '$.items[0]'))
  ),
  week as (
    select min(w) as at from (
      select date_trunc('week', starts_at at time zone 'Europe/Rome') as w from sess
      group by 1 having count(*) >= 3) x
  ),
  field as (
    select least(
      (select e.starts_at from public.events e
       where e.team_id in (select id from teams) and e.kind = 'training'
         and exists (select 1 from public.attendance a where a.event_id = e.id)
       order by e.starts_at offset 2 limit 1),
      (select min(u.created_at) from public.usage_events u where u.user_id = p_user and u.name = 'fieldmode.synced')
    ) as at
  ),
  habit as (
    select count(distinct date_trunc('week', u.created_at at time zone 'Europe/Rome')) >= 3 as ok
    from public.usage_events u
    where u.user_id = p_user and private.meaningful(u.name) and u.created_at > now() - interval '28 days'
  )
  select jsonb_build_object(
    'entered', (select b.joined_at from public.beta_testers b where b.user_id = p_user),
    'teamReady', (select at from ready),
    'firstSession', (select min(created_at) from sess),
    'firstBoard', (select min(b.created_at) from public.boards b where b.owner_id = p_user),
    'weekPlanned', (select at from week),
    'onField', (select at from field),
    'habitual', case when (select ok from habit) then now() end)
$$;
revoke execute on function private.tester_steps(uuid) from public, anon, authenticated;

/** One row per tester (§7.2): who, cohort, state, last use, the 14 days, steps, products, devices. */
create function public.admin_testers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(t.r order by (t.r ->> 'lastSeen') desc nulls last) from (
      select jsonb_build_object(
        'userId', b.user_id,
        'name', coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), nullif(u.raw_user_meta_data ->> 'name', ''),
                         split_part(u.email, '@', 1)),
        'email', u.email,
        'cohort', b.cohort,
        'source', b.source,
        'status', b.status,
        'joinedAt', b.joined_at,
        'lastSeen', greatest(act.last_event, u.last_sign_in_at),
        'days', act.days,
        'activeDays', act.active_days,
        'optedOut', b.opted_out_at is not null,
        'orgs', coalesce((select jsonb_agg(distinct o.name) from public.members m join public.orgs o on o.id = m.org_id
                          where m.user_id = b.user_id and m.role in ('owner', 'coach', 'staff')), '[]'::jsonb),
        'steps', private.tester_steps(b.user_id),
        'products', act.products,
        'devices', act.devices,
        'feedbackOpen', (select count(*) from public.feedback f where f.user_id = b.user_id and f.status in ('new', 'read', 'in_progress')),
        'errors7', (select count(*) from public.client_errors c where c.user_id = b.user_id and c.created_at > now() - interval '7 days')
      ) as r
      from public.beta_testers b
      join auth.users u on u.id = b.user_id
      cross join lateral (
        select
          (select max(e.created_at) from public.usage_events e where e.user_id = b.user_id) as last_event,
          (select jsonb_agg(exists (select 1 from public.usage_events e
                                    where e.user_id = b.user_id and private.meaningful(e.name)
                                      and private.rome_day(e.created_at) = d::date) order by d)
           from generate_series(private.rome_day(now()) - 13, private.rome_day(now()), interval '1 day') d) as days,
          (select count(distinct private.rome_day(e.created_at)) from public.usage_events e
           where e.user_id = b.user_id and private.meaningful(e.name) and e.created_at > now() - interval '14 days') as active_days,
          (select coalesce(jsonb_agg(distinct p), '[]'::jsonb) from (
             select case
               when e.name ~ '^(session|week|weekmodel|drill|season|principle|rating|evaluation|fieldmode|attendance|availability)\.' then 'train'
               when e.name ~ '^board\.' then 'board'
               when e.name ~ '^(callup|lineup|result|matchplan)\.' then 'squad'
               when e.name ~ '^ai\.' then 'ai' end as p
             from public.usage_events e where e.user_id = b.user_id and e.created_at > now() - interval '28 days') x
           where p is not null) as products,
          (select coalesce(jsonb_agg(distinct e.device), '[]'::jsonb) from public.usage_events e
           where e.user_id = b.user_id and e.device is not null and e.created_at > now() - interval '28 days') as devices
      ) act
      where not exists (select 1 from private.admins a where a.user_id = b.user_id)
    ) t
  ), '[]'::jsonb);
end $$;

/** The numbers of the overview (§7.1) for the last p_days days, with the 28-day series and the cohorts. */
create function public.admin_overview(p_days integer default 7) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_days integer := greatest(1, least(coalesce(p_days, 7), 90));
  v_from timestamptz := now() - make_interval(days => v_days);
  v_prev timestamptz := now() - make_interval(days => 2 * v_days);
begin
  perform private.require_admin();
  return (
    with testers as (
      select b.* from public.beta_testers b
      where b.status <> 'left' and not exists (select 1 from private.admins a where a.user_id = b.user_id)
    ),
    ev as (
      select e.* from public.usage_events e
      where e.user_id in (select user_id from testers) and private.meaningful(e.name) and e.created_at > now() - interval '120 days'
    ),
    g as (
      select user_id, date_trunc('week', joined_at at time zone 'Europe/Rome') as w from testers
      where joined_at > now() - interval '8 weeks'
    ),
    cc as (
      select g.w, k, count(*) as total,
             count(*) filter (where exists (
               select 1 from ev where ev.user_id = g.user_id
                 and (ev.created_at at time zone 'Europe/Rome') >= g.w + make_interval(weeks => k)
                 and (ev.created_at at time zone 'Europe/Rome') < g.w + make_interval(weeks => k + 1))) as active
      from g cross join generate_series(0, 4) k
      group by g.w, k
    )
    select jsonb_build_object(
      'days', v_days,
      'testers', (select count(*) from testers),
      'active', (select count(distinct user_id) from ev where created_at > v_from),
      'activePrev', (select count(distinct user_id) from ev where created_at > v_prev and created_at <= v_from),
      'newTesters', (select count(*) from testers where joined_at > v_from),
      'activated', (select count(*) from testers t where private.tester_steps(t.user_id) ->> 'weekPlanned' is not null),
      'feedbackNew', (select count(*) from public.feedback f where f.status = 'new'),
      'feedbackNewByKind', coalesce((select jsonb_object_agg(kind, n) from (
          select f.kind, count(*) as n from public.feedback f where f.status = 'new' group by f.kind) k), '{}'::jsonb),
      'errors24', (select count(*) from public.client_errors c where c.created_at > now() - interval '24 hours'),
      'errorUsers24', (select count(distinct user_id) from public.client_errors c where c.created_at > now() - interval '24 hours'),
      'daily', (select jsonb_agg(jsonb_build_object('day', d::date,
                  'n', (select count(distinct user_id) from ev where private.rome_day(created_at) = d::date)) order by d)
                from generate_series(private.rome_day(now()) - 27, private.rome_day(now()), interval '1 day') d),
      'products', jsonb_build_object(
        'train', (select count(distinct user_id) from ev where created_at > v_from
                    and name ~ '^(session|week|weekmodel|drill|season|principle|rating|evaluation|fieldmode|attendance|availability)\.'),
        'board', (select count(distinct user_id) from ev where created_at > v_from and name ~ '^board\.'),
        'squad', (select count(distinct user_id) from ev where created_at > v_from and name ~ '^(callup|lineup|result|matchplan)\.'),
        'ai', (select count(distinct user_id) from ev where created_at > v_from and name ~ '^ai\.')),
      'cohorts', coalesce((
        select jsonb_agg(jsonb_build_object('week', c.w::date, 'n', c.n, 'cells', c.cells) order by c.w)
        from (
          select w, max(total) as n,
                 jsonb_agg(case when w + make_interval(weeks => k) > (now() at time zone 'Europe/Rome') then null
                                else round(100.0 * active / total) end order by k) as cells
          from cc group by w
        ) c), '[]'::jsonb)
    )
  );
end $$;

/** One tester (§7.3): profile, rights, counts from the existing tables, steps, days, uses, timeline, reports, errors. */
create function public.admin_tester(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.beta_testers b where b.user_id = p_user) then
    raise exception 'tester non trovato' using errcode = 'P0002';
  end if;
  return (
    with teams as (select private.user_teams(p_user) as id)
    select jsonb_build_object(
      'profile', (select jsonb_build_object(
          'userId', b.user_id,
          'name', coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), nullif(u.raw_user_meta_data ->> 'name', ''),
                           split_part(u.email, '@', 1)),
          'email', u.email, 'cohort', b.cohort, 'source', b.source, 'status', b.status, 'note', b.admin_note,
          'joinedAt', b.joined_at, 'noticeSeenAt', b.notice_seen_at, 'optedOutAt', b.opted_out_at,
          'lastSignIn', u.last_sign_in_at)
        from public.beta_testers b join auth.users u on u.id = b.user_id where b.user_id = p_user),
      'orgs', coalesce((select jsonb_agg(jsonb_build_object('name', o.name, 'kind', o.kind,
            'teams', coalesce((select jsonb_agg(t.name || ' ' || t.season order by t.name) from public.teams t
                               where t.org_id = o.id and t.id in (select id from teams)), '[]'::jsonb),
            'rights', coalesce((select jsonb_agg(jsonb_build_object('module', e.module, 'tier', e.tier,
                         'active', e.status in ('trialing', 'active', 'grace') and (e.valid_until is null or e.valid_until > now()))
                         order by e.module) from public.entitlements e where e.org_id = o.id), '[]'::jsonb)) order by o.name)
          from public.orgs o
          where exists (select 1 from public.members m where m.org_id = o.id and m.user_id = p_user and m.role in ('owner', 'coach', 'staff'))),
        '[]'::jsonb),
      'counts', jsonb_build_object(
        'players', (select count(*) from public.players p where p.team_id in (select id from teams)),
        'events', (select count(*) from public.events e where e.team_id in (select id from teams)),
        'sessions', (select count(*) from public.sessions s join public.events e on e.id = s.event_id
                     where e.team_id in (select id from teams)),
        'attendance', (select count(distinct a.event_id) from public.attendance a join public.events e on e.id = a.event_id
                       where e.team_id in (select id from teams)),
        'boards', (select count(*) from public.boards b where b.owner_id = p_user),
        'exports', (select count(*) from public.usage_events u where u.user_id = p_user and u.name = 'board.exported'),
        'ai', (select count(*) from public.ai_usage a where a.user_id = p_user),
        'staff', (select count(distinct m2.user_id) from public.members m
                  join public.members m2 on m2.org_id = m.org_id and m2.user_id <> p_user and m2.role in ('coach', 'staff', 'viewer')
                  where m.user_id = p_user and m.role = 'owner')),
      'steps', private.tester_steps(p_user),
      'heat', (select jsonb_agg(jsonb_build_object('day', d::date,
                 'n', (select count(*) from public.usage_events u where u.user_id = p_user and private.meaningful(u.name)
                         and private.rome_day(u.created_at) = d::date)) order by d)
               from generate_series(private.rome_day(now()) - 55, private.rome_day(now()), interval '1 day') d),
      'features', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'n', n) order by n desc, name) from (
          select u.name, count(*) as n from public.usage_events u
          where u.user_id = p_user and private.meaningful(u.name) group by u.name) f), '[]'::jsonb),
      'devices', coalesce((select jsonb_agg(jsonb_build_object('device', device, 'standalone', standalone, 'n', n) order by n desc) from (
          select u.device, u.standalone, count(*) as n from public.usage_events u
          where u.user_id = p_user and u.device is not null and u.created_at > now() - interval '56 days'
          group by u.device, u.standalone) d), '[]'::jsonb),
      'timeline', coalesce((select jsonb_agg(jsonb_build_object('at', created_at, 'name', name, 'props', props, 'route', route,
                                                               'device', device, 'session', session_id) order by created_at desc) from (
          select * from public.usage_events u where u.user_id = p_user and u.name <> 'page.view'
          order by u.created_at desc limit 200) t), '[]'::jsonb),
      'feedback', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'body', f.body, 'status', f.status,
                                                               'route', f.route, 'device', f.device, 'reply', f.admin_reply,
                                                               'at', f.created_at) order by f.created_at desc)
          from public.feedback f where f.user_id = p_user), '[]'::jsonb),
      'errors', coalesce((select jsonb_agg(jsonb_build_object('fingerprint', fingerprint, 'message', message, 'n', n, 'last', last)
                                           order by last desc) from (
          select c.fingerprint, max(c.message) as message, count(*) as n, max(c.created_at) as last
          from public.client_errors c where c.user_id = p_user and c.created_at > now() - interval '30 days'
          group by c.fingerprint) e), '[]'::jsonb)
    )
  );
end $$;

/** Cohort, status and private note of a tester. */
create function public.admin_set_tester(p_user uuid, p_cohort text, p_status text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.beta_testers
  set cohort = lower(btrim(p_cohort)), status = p_status, admin_note = nullif(btrim(coalesce(p_note, '')), '')
  where user_id = p_user;
  if not found then raise exception 'tester non trovato' using errcode = 'P0002'; end if;
end $$;

-- ── retention (B8) ──────────────────────────────────────────────────────

create function private.purge_beta() returns void
language sql security definer set search_path = '' as $$
  delete from public.usage_events where created_at < now() - interval '12 months';
  delete from public.client_errors where created_at < now() - interval '90 days';
$$;
revoke execute on function private.purge_beta() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('trama-purge-beta', '29 3 * * *', 'select private.purge_beta()');
  end if;
end $$;

-- ── privileges of the API functions ─────────────────────────────────────

revoke execute on function public.my_beta(), public.beta_notice_seen(), public.beta_set_opt_out(boolean),
  public.track(jsonb, uuid, text, boolean, text, uuid),
  public.report_error(text, text, text, text, text, text, text),
  public.send_feedback(text, text, text, text, text, uuid), public.my_feedback(),
  public.admin_testers(), public.admin_overview(integer), public.admin_tester(uuid),
  public.admin_set_tester(uuid, text, text, text)
  from public, anon;
grant execute on function public.my_beta(), public.beta_notice_seen(), public.beta_set_opt_out(boolean),
  public.track(jsonb, uuid, text, boolean, text, uuid),
  public.report_error(text, text, text, text, text, text, text),
  public.send_feedback(text, text, text, text, text, uuid), public.my_feedback(),
  public.admin_testers(), public.admin_overview(integer), public.admin_tester(uuid),
  public.admin_set_tester(uuid, text, text, text)
  to authenticated;
