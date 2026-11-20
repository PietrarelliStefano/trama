-- Trama Train F3, first part (docs/TRAIN_STAGIONE_E_GIOCATORI.md §3 F3, §5.2, §8): consents and wellness.
-- Decision of 20/11/2026: until players have accounts (phase C) the coach can enter the wellness of a
-- player by hand (source 'staff'), with an optional short note on how the player is. It is health data
-- (art. 9 GDPR) in every case: nothing is written or shown without an active consent, which the staff can
-- record when collected on paper (granted_as 'staff', with who and when); revoked = the staff stops seeing.
-- Visible only to owner, coach and staff with function head coach, assistant or fitness coach; the player
-- (or guardian) sees their own. Kept 12 months (private.purge_wellness, daily with pg_cron where present).

create table public.consents (
  id             uuid primary key default gen_random_uuid(),
  player_id      uuid not null references public.players (id) on delete cascade,
  kind           text not null check (kind in ('wellness', 'video')),
  granted_by     uuid not null default auth.uid() references auth.users (id),
  granted_as     text not null check (granted_as in ('player', 'guardian', 'staff')),
  policy_version text not null check (char_length(policy_version) between 1 and 40),
  granted_at     timestamptz not null default now(),
  revoked_at     timestamptz null,
  revoked_by     uuid null references auth.users (id)
);
create unique index consents_active on public.consents (player_id, kind) where revoked_at is null;

create table public.wellness (
  player_id  uuid not null references public.players (id) on delete cascade,
  day        date not null,
  sleep      smallint not null check (sleep between 1 and 7),
  stress     smallint not null check (stress between 1 and 7),
  fatigue    smallint not null check (fatigue between 1 and 7),
  soreness   smallint not null check (soreness between 1 and 7),
  hooper     smallint generated always as (sleep + stress + fatigue + soreness) stored,
  note       text null check (note is null or char_length(note) <= 300),
  source     text not null check (source in ('player', 'staff')),
  entered_by uuid not null default auth.uid() references auth.users (id),
  entered_at timestamptz not null default now(),
  primary key (player_id, day)
);

-- Who of the staff sees wellness and readiness (§8: coach, assistant, fitness coach).
create function private.sees_wellness(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m join public.teams t on t.org_id = m.org_id
    where t.id = p_team and m.user_id = auth.uid() and (m.team_id is null or m.team_id = p_team)
      and (m.role in ('owner', 'coach') or (m.role = 'staff' and m.staff_function in ('head_coach', 'assistant', 'fitness')))
  )
$$;

create function private.has_consent(p_player uuid, p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.consents c where c.player_id = p_player and c.kind = p_kind and c.revoked_at is null)
$$;

create function private.player_org(p_player uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select t.org_id from public.players p join public.teams t on t.id = p.team_id where p.id = p_player
$$;

-- Who writes is who is signed in; the day is never in the future (Europe/Rome); a player writes today or yesterday.
create function private.wellness_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Rome')::date;
begin
  new.entered_by := auth.uid();
  new.entered_at := now();
  if new.day > today then
    raise exception 'il benessere non si inserisce per un giorno futuro' using errcode = '23514';
  end if;
  if new.source = 'player' and new.day < today - 1 then
    raise exception 'il giocatore inserisce il benessere di oggi o di ieri' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger wellness_check before insert or update on public.wellness
  for each row execute function private.wellness_check();

-- A consent is a record: it is never deleted, only revoked; the fields of the grant do not change.
create function private.consents_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.granted_by := auth.uid();
    new.granted_at := now();
    new.revoked_at := null;
    new.revoked_by := null;
    return new;
  end if;
  if (new.player_id, new.kind, new.granted_by, new.granted_as, new.policy_version, new.granted_at)
     is distinct from (old.player_id, old.kind, old.granted_by, old.granted_as, old.policy_version, old.granted_at)
     or old.revoked_at is not null or new.revoked_at is null then
    raise exception 'un consenso si può solo revocare' using errcode = '23514';
  end if;
  new.revoked_at := now();
  new.revoked_by := auth.uid();
  return new;
end $$;
create trigger consents_check before insert or update on public.consents
  for each row execute function private.consents_check();

alter table public.consents enable row level security;
alter table public.wellness enable row level security;

create policy consents_select on public.consents for select to authenticated
  using (private.is_own_player(player_id) or private.sees_wellness(private.player_team(player_id)));
create policy consents_insert on public.consents for insert to authenticated
  with check (
    (granted_as in ('player', 'guardian') and private.is_own_player(player_id))
    or (granted_as = 'staff' and private.sees_wellness(private.player_team(player_id))));
create policy consents_revoke on public.consents for update to authenticated
  using (private.is_own_player(player_id) or private.sees_wellness(private.player_team(player_id)))
  with check (private.is_own_player(player_id) or private.sees_wellness(private.player_team(player_id)));

create policy wellness_select on public.wellness for select to authenticated
  using (private.is_own_player(player_id)
         or (private.sees_wellness(private.player_team(player_id)) and private.has_consent(player_id, 'wellness')));
create policy wellness_write on public.wellness for all to authenticated
  using (private.has_consent(player_id, 'wellness') and (
           (source = 'player' and private.is_own_player(player_id))
           or (source = 'staff' and private.sees_wellness(private.player_team(player_id))
               and private.has_module(private.player_org(player_id), 'train'))))
  with check (private.has_consent(player_id, 'wellness') and (
           (source = 'player' and private.is_own_player(player_id))
           or (source = 'staff' and private.sees_wellness(private.player_team(player_id))
               and private.has_module(private.player_org(player_id), 'train'))));

revoke all on public.consents, public.wellness from anon, authenticated;
grant select, insert, update on public.consents to authenticated;
grant select, insert, update, delete on public.wellness to authenticated;

-- Retention: 12 months.
create function private.purge_wellness() returns integer
language sql security definer set search_path = '' as $$
  with d as (delete from public.wellness where day < (now() at time zone 'Europe/Rome')::date - 365 returning 1)
  select count(*)::integer from d
$$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('trama-purge-wellness', '17 3 * * *', 'select private.purge_wellness()');
  end if;
end $$;

revoke execute on function private.sees_wellness(uuid), private.has_consent(uuid, text), private.player_org(uuid),
  private.wellness_check(), private.consents_check(), private.purge_wellness() from public, anon;
grant execute on function private.sees_wellness(uuid), private.has_consent(uuid, text), private.player_org(uuid) to authenticated;
revoke execute on function private.wellness_check(), private.consents_check(), private.purge_wellness() from authenticated;
