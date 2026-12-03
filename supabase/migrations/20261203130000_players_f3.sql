-- Corsia 6, G2 (docs/PIANO_GIOCATORI.md §4): F3 from the players (TRAIN_STAGIONE_E_GIOCATORI.md §2 F3) and Web Push
-- reminders, behind the `players` switch of G1.
--
-- - attendance.rpe_source / rpe_at: who wrote the RPE last. submit_rpe (player or guardian) only for a present player,
--   from the end of the event to 24 hours after; any other write of the RPE (staff, field mode) marks it 'staff'.
-- - submit_wellness: the morning questionnaire from the app (consent and day rules of the table stay as they are).
-- - my_day: what the player's app shows today (wellness done or not, never past values; events with the RPE window).
-- - push_subscriptions (own rows), push_outbox (no values: kind, event, day). private.queue_reminders puts in the queue
--   the morning wellness reminder and the RPE reminder after an event; push_take / push_gone are for the secret key
--   only (api/push.ts sends the messages). pg_cron runs private.push_tick every 10 minutes; it calls api/push through
--   pg_net only when private.push_settings has the address and the secret (Stefano): until then nothing leaves.

-- ── RPE from the players ───────────────────────────────────────────────

alter table public.attendance
  add column rpe_source text null check (rpe_source in ('player', 'staff')),
  add column rpe_at     timestamptz null;

create function private.attendance_rpe_source() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.rpe is null then
    new.rpe_source := null;
    new.rpe_at := null;
  elsif tg_op = 'INSERT' or new.rpe is distinct from old.rpe then
    new.rpe_source := coalesce(nullif(current_setting('trama.rpe_source', true), ''), 'staff');
    new.rpe_at := now();
  else
    new.rpe_source := old.rpe_source;
    new.rpe_at := old.rpe_at;
  end if;
  return new;
end $$;
create trigger attendance_rpe_source before insert or update on public.attendance
  for each row execute function private.attendance_rpe_source();

-- End of an event: start + duration (90 minutes when missing).
create function private.event_end(p_event uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select starts_at + make_interval(mins => coalesce(duration_min, 90)::integer) from public.events where id = p_event
$$;

create function public.submit_rpe(p_event uuid, p_player uuid, p_rpe smallint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_end timestamptz := private.event_end(p_event);
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if not private.is_own_player(p_player) then raise exception 'permessi insufficienti' using errcode = '42501'; end if;
  if p_rpe is null or p_rpe not between 1 and 10 then raise exception 'l''RPE va da 1 a 10' using errcode = '23514'; end if;
  if v_end is null or private.event_team(p_event) is distinct from private.player_team(p_player) then
    raise exception 'allenamento non trovato' using errcode = '22023';
  end if;
  if now() < v_end then raise exception 'l''RPE si inserisce dopo la fine dell''allenamento' using errcode = '23514'; end if;
  if now() > v_end + interval '24 hours' then
    raise exception 'l''RPE si inserisce entro 24 ore dalla fine: ora lo può correggere solo lo staff' using errcode = '23514';
  end if;
  if not exists (select 1 from public.attendance a where a.event_id = p_event and a.player_id = p_player
                 and a.status in ('present', 'late')) then
    raise exception 'RPE solo per chi era presente: se eri presente chiedi allo staff di correggere la presenza'
      using errcode = '23514';
  end if;
  perform set_config('trama.rpe_source', 'player', true);
  update public.attendance set rpe = p_rpe where event_id = p_event and player_id = p_player;
  perform set_config('trama.rpe_source', '', true);
end $$;

-- ── wellness from the players ──────────────────────────────────────────

create function public.submit_wellness(p_player uuid, p_day date, p_sleep smallint, p_stress smallint, p_fatigue smallint,
                                       p_soreness smallint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if not private.is_own_player(p_player) then raise exception 'permessi insufficienti' using errcode = '42501'; end if;
  if not private.has_consent(p_player, 'wellness') then
    raise exception 'serve il consenso al benessere (sezione Privacy)' using errcode = '42501';
  end if;
  insert into public.wellness (player_id, day, sleep, stress, fatigue, soreness, source)
  values (p_player, p_day, p_sleep, p_stress, p_fatigue, p_soreness, 'player')
  on conflict (player_id, day) do update
    set sleep = excluded.sleep, stress = excluded.stress, fatigue = excluded.fatigue, soreness = excluded.soreness,
        note = null, source = 'player';
end $$;

-- The player's day: wellness of today done or not (no values), and the events of yesterday and today with the window.
create function public.my_day(p_player uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with today as (select (now() at time zone 'Europe/Rome')::date as d)
  select jsonb_build_object(
    'day', (select d from today),
    'wellnessConsent', private.has_consent(p_player, 'wellness'),
    'wellnessDone', exists (select 1 from public.wellness w, today where w.player_id = p_player and w.day = today.d),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'kind', e.kind, 'title', e.title, 'startsAt', e.starts_at,
        'endsAt', private.event_end(e.id),
        'status', a.status, 'rpe', a.rpe, 'rpeSource', a.rpe_source,
        'rpeOpen', a.status in ('present', 'late') and now() between private.event_end(e.id)
                     and private.event_end(e.id) + interval '24 hours'
      ) order by e.starts_at)
      from public.events e
      left join public.attendance a on a.event_id = e.id and a.player_id = p_player, today
      where e.team_id = private.player_team(p_player)
        and (e.starts_at at time zone 'Europe/Rome')::date between today.d - 1 and today.d), '[]'::jsonb))
  where private.is_own_player(p_player)
$$;

-- ── Web Push ───────────────────────────────────────────────────────────

create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  endpoint   text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh     text not null check (char_length(p256dh) between 40 and 200),
  auth       text not null check (char_length(auth) between 10 and 100),
  created_at timestamptz not null default now(),
  last_ok_at timestamptz null
);
create index push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy push_subscriptions_own on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
revoke all on public.push_subscriptions from anon, authenticated;
grant select on public.push_subscriptions to authenticated;

-- What to send, never values. One reminder of a kind per user, event and day.
create table public.push_outbox (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('wellness', 'rpe', 'callup')),
  ref        uuid null,
  day        date not null,
  created_at timestamptz not null default now(),
  sent_at    timestamptz null
);
create unique index push_outbox_once on public.push_outbox (user_id, kind, coalesce(ref, '00000000-0000-0000-0000-000000000000'::uuid), day);
alter table public.push_outbox enable row level security;
revoke all on public.push_outbox from anon, authenticated;

-- Accounts linked to players of organisations with the switch on (themselves, or guardians).
create function private.player_accounts_of(p_player uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.user_id from public.players p join public.teams t on t.id = p.team_id
  where p.id = p_player and p.user_id is not null and private.feature_on(t.org_id, 'players')
  union
  select g.user_id from public.player_guardians g join public.players p on p.id = g.player_id
  join public.teams t on t.id = p.team_id
  where g.player_id = p_player and private.feature_on(t.org_id, 'players')
$$;

-- The device of the signed-in user, only for someone linked to a player (switch on). Same address: it moves to this user.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if not exists (select 1 from public.players p where private.is_own_player(p.id)
                 and (p.user_id = auth.uid() or exists (select 1 from public.player_guardians g
                                                         where g.player_id = p.id and g.user_id = auth.uid()))) then
    raise exception 'i promemoria sono per i giocatori e i genitori' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    created_at = now(), last_ok_at = null;
end $$;

create function public.delete_push_subscription(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- Morning wellness (8:00–11:00 in Rome, who has the consent and has not filled it in) and RPE (from 30 minutes after the
-- end of an event to 24 hours, present players without their own RPE). Only accounts with a device; queue kept 7 days.
create function private.queue_reminders() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamp := now() at time zone 'Europe/Rome';
  v_count integer := 0;
  n integer;
begin
  delete from public.push_outbox where created_at < now() - interval '7 days';
  if extract(hour from v_now) between 8 and 10 then
    insert into public.push_outbox (user_id, kind, ref, day)
    select distinct u, 'wellness', p.id, v_now::date
    from public.players p
    cross join lateral private.player_accounts_of(p.id) u
    where private.has_consent(p.id, 'wellness')
      and not exists (select 1 from public.wellness w where w.player_id = p.id and w.day = v_now::date)
      and exists (select 1 from public.push_subscriptions s where s.user_id = u)
    on conflict do nothing;
    get diagnostics n = row_count;
    v_count := v_count + n;
  end if;
  insert into public.push_outbox (user_id, kind, ref, day)
  select distinct u, 'rpe', e.id, (e.starts_at at time zone 'Europe/Rome')::date
  from public.events e
  join public.attendance a on a.event_id = e.id and a.status in ('present', 'late') and a.rpe_source is distinct from 'player'
  cross join lateral private.player_accounts_of(a.player_id) u
  where e.starts_at > now() - interval '2 days'
    and now() between private.event_end(e.id) + interval '30 minutes' and private.event_end(e.id) + interval '24 hours'
    and exists (select 1 from public.push_subscriptions s where s.user_id = u)
  on conflict do nothing;
  get diagnostics n = row_count;
  return v_count + n;
end $$;

-- For api/push.ts with the secret key: claims what to send now (one row per device) and marks it sent.
create function public.push_take(p_limit integer default 200)
returns table (kind text, ref uuid, endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with claimed as (
    update public.push_outbox o set sent_at = now()
    where o.id in (select id from public.push_outbox where sent_at is null order by id limit greatest(1, least(p_limit, 1000))
                   for update skip locked)
    returning o.user_id, o.kind, o.ref
  )
  select c.kind, c.ref, s.endpoint, s.p256dh, s.auth from claimed c join public.push_subscriptions s on s.user_id = c.user_id;
end $$;

-- Devices that answered «gone» (404/410) are forgotten; the others were reached now.
create function public.push_report(p_ok text[], p_gone text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = any (coalesce(p_gone, '{}'));
  update public.push_subscriptions set last_ok_at = now() where endpoint = any (coalesce(p_ok, '{}'));
$$;

-- Where api/push.ts is and its secret (written by Stefano from the SQL editor; empty = nothing is called).
create table private.push_settings (
  id     smallint primary key default 1 check (id = 1),
  url    text not null check (url ~ '^https://'),
  secret text not null check (char_length(secret) >= 16)
);
revoke all on private.push_settings from public, anon, authenticated;

create function private.push_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  s private.push_settings;
begin
  perform private.queue_reminders();
  select * into s from private.push_settings where id = 1;
  if s.url is null or not exists (select 1 from public.push_outbox where sent_at is null) then return; end if;
  if exists (select 1 from pg_extension where extname = 'pg_net') then
    execute 'select net.http_post(url := $1, headers := $2, body := ''{}''::jsonb)'
      using s.url, jsonb_build_object('Authorization', 'Bearer ' || s.secret, 'Content-Type', 'application/json');
  end if;
end $$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('trama-push', '*/10 * * * *', 'select private.push_tick()');
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end $$;

-- ── privileges ─────────────────────────────────────────────────────────

revoke execute on function private.attendance_rpe_source(), private.event_end(uuid), private.player_accounts_of(uuid),
  private.queue_reminders(), private.push_tick() from public, anon, authenticated;
revoke execute on function public.submit_rpe(uuid, uuid, smallint),
  public.submit_wellness(uuid, date, smallint, smallint, smallint, smallint), public.my_day(uuid),
  public.save_push_subscription(text, text, text), public.delete_push_subscription(text),
  public.push_take(integer), public.push_report(text[], text[]) from public, anon;
grant execute on function public.submit_rpe(uuid, uuid, smallint),
  public.submit_wellness(uuid, date, smallint, smallint, smallint, smallint), public.my_day(uuid),
  public.save_push_subscription(text, text, text), public.delete_push_subscription(text) to authenticated;
revoke execute on function public.push_take(integer), public.push_report(text[], text[]) from authenticated;
grant execute on function public.push_take(integer), public.push_report(text[], text[]) to service_role;
