-- Trama core (docs/TRAINMIND_SCORPORO.md §5): organisations, teams, members and roles, squad,
-- calendar, attendance, availability. Every module reads these tables; Train, Squad and Board add
-- their own on top (docs/TRAIN_STAGIONE_E_GIOCATORI.md §3).
--
-- Choices beyond §5 (docs/STATO.md, 20/11/2026):
-- - members get their own id: a primary key cannot contain the nullable team_id; uniqueness is
--   (org, user, team) with NULLS NOT DISTINCT;
-- - the staff function of F11 (members.staff_function) is here from the start;
-- - guardians are linked to players in player_guardians (a guardian sees only their child);
-- - orgs are created only through create_org / ensure_personal_org, which make the caller owner;
-- - the «at least one active module» rule of §12.4 waits for entitlements (phase B).
-- Migrations are only appended, never edited once applied.

-- ── tables ──────────────────────────────────────────────────────────────

create table public.orgs (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 120),
  kind       text not null check (kind in ('personal', 'club')),
  created_by uuid null references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.teams (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.orgs (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 120),
  season        text not null check (season ~ '^[0-9]{4}/[0-9]{2}$'),     -- "2026/27"
  category      text null check (category is null or char_length(category) <= 80),
  match_weekday smallint null check (match_weekday between 1 and 7),       -- ISO: 1 = Monday
  created_at    timestamptz not null default now()
);
create index teams_org on public.teams (org_id);

create table public.members (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.orgs (id) on delete cascade,
  team_id        uuid null references public.teams (id) on delete cascade,  -- null = the whole org
  user_id        uuid not null references auth.users (id) on delete cascade,
  role           text not null check (role in ('owner', 'coach', 'staff', 'viewer', 'player', 'guardian')),
  staff_function text null check (staff_function in
    ('head_coach', 'assistant', 'fitness', 'goalkeeping', 'analyst', 'team_manager')),
  created_at     timestamptz not null default now(),
  constraint members_unique unique nulls not distinct (org_id, user_id, team_id),
  -- Owners act on the whole organisation; a staff function belongs to staff roles only.
  constraint members_owner_org check (role <> 'owner' or team_id is null),
  constraint members_function_staff check (staff_function is null or role in ('owner', 'coach', 'staff', 'viewer'))
);
create index members_user on public.members (user_id);
create index members_team on public.members (team_id);

create table public.players (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.teams (id) on delete cascade,
  first_name text null check (first_name is null or char_length(first_name) <= 80),
  last_name  text not null check (char_length(last_name) between 1 and 80),
  number     smallint null check (number between 0 and 99),
  positions  text[] not null default '{}',
  foot       text null check (foot in ('left', 'right', 'both')),
  -- Only the year: it is enough for categories and keeps minors' data to a minimum.
  birth_year smallint null check (birth_year between 1900 and 2100),
  user_id    uuid null references auth.users (id) on delete set null,   -- the player's own account
  created_at timestamptz not null default now()
);
create index players_team on public.players (team_id);
create index players_user on public.players (user_id);

create table public.player_guardians (
  player_id uuid not null references public.players (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  primary key (player_id, user_id)
);
create index player_guardians_user on public.player_guardians (user_id);

create table public.events (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references public.teams (id) on delete cascade,
  kind         text not null check (kind in ('match', 'training', 'other')),
  starts_at    timestamptz not null,
  duration_min smallint null check (duration_min between 1 and 600),
  title        text null check (title is null or char_length(title) <= 200),
  location     text null check (location is null or char_length(location) <= 200),
  match        jsonb null check (match is null or jsonb_typeof(match) = 'object'),  -- opponent, home/away, competition, result
  source       text null,                                                         -- e.g. 'ical'
  source_uid   text null,
  created_at   timestamptz not null default now(),
  constraint events_match_kind check (match is null or kind = 'match'),
  constraint events_source check ((source is null) = (source_uid is null)),
  -- An iCal import updates instead of duplicating.
  constraint events_source_unique unique (team_id, source, source_uid)
);
create index events_team_start on public.events (team_id, starts_at);

create table public.attendance (
  event_id  uuid not null references public.events (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  status    text not null check (status in ('present', 'absent', 'excused', 'injured', 'late')),
  rpe       smallint null check (rpe between 1 and 10),       -- written by Train when active
  minutes   smallint null check (minutes between 0 and 600),
  primary key (event_id, player_id)
);
create index attendance_player on public.attendance (player_id);

create table public.availability (
  id        uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  status    text not null check (status in ('injured', 'ill', 'absent', 'suspended', 'doubtful')),
  from_date date not null,
  to_date   date null check (to_date is null or to_date >= from_date),
  matches   smallint null check (matches between 1 and 99),
  note      text null check (note is null or char_length(note) <= 500)   -- free text: no diagnosis required
);
create index availability_player on public.availability (player_id, from_date);

-- ── who is who (security definer: read members without going through their own RLS) ──

-- Roles that see and edit the whole squad and calendar of a team.
-- Staff that writes: owner, coach, staff. viewer reads only. player and guardian see their own.

-- True if the signed-in user has one of `roles` in the organisation (any team or the whole org).
create function public.is_org_member(p_org uuid, p_roles text[] default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.org_id = p_org and m.user_id = auth.uid() and (p_roles is null or m.role = any (p_roles))
  )
$$;

-- True if the signed-in user has one of `roles` for the team: on the team itself or on the whole org.
create function public.is_team_member(p_team uuid, p_roles text[] default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m join public.teams t on t.org_id = m.org_id
    where t.id = p_team and m.user_id = auth.uid() and (m.team_id is null or m.team_id = p_team)
      and (p_roles is null or m.role = any (p_roles))
  )
$$;

-- True if the player is the signed-in user, or their child (guardian link).
create function public.is_own_player(p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.players p where p.id = p_player and p.user_id = auth.uid())
      or exists (select 1 from public.player_guardians g where g.player_id = p_player and g.user_id = auth.uid())
$$;

-- Team of a player, of an event: for policies on child tables.
create function public.player_team(p_player uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select team_id from public.players where id = p_player
$$;

create function public.event_team(p_event uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select team_id from public.events where id = p_event
$$;

-- ── consistency (triggers) ─────────────────────────────────────────────

-- A member's team belongs to the member's organisation.
create function public.members_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.team_id is not null and not exists (
    select 1 from public.teams t where t.id = new.team_id and t.org_id = new.org_id
  ) then
    raise exception 'la squadra non appartiene a questa organizzazione' using errcode = '23503';
  end if;
  return new;
end $$;

create trigger members_check before insert or update of org_id, team_id on public.members
  for each row execute function public.members_check();

-- An organisation always keeps an owner. Deleting the whole organisation, or the owner's account
-- (right to erasure), is still possible: then the rows go with it.
create function public.members_keep_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner' or new.org_id <> old.org_id)
     and exists (select 1 from public.orgs o where o.id = old.org_id)
     and exists (select 1 from auth.users u where u.id = old.user_id)
     and not exists (
       select 1 from public.members m
       where m.org_id = old.org_id and m.role = 'owner' and m.id <> old.id
     ) then
    raise exception 'serve almeno un proprietario' using errcode = '23514';
  end if;
  return coalesce(new, old);
end $$;

create trigger members_keep_owner before update of role, org_id or delete on public.members
  for each row execute function public.members_keep_owner();

-- A team stays in its organisation (moving it would leave its members behind).
create function public.teams_fixed_org() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.org_id <> old.org_id then
    raise exception 'una squadra non cambia organizzazione' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger teams_fixed_org before update of org_id on public.teams
  for each row execute function public.teams_fixed_org();

-- Players and events stay in their team; attendance links a player and an event of the same team.
create function public.fixed_team() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.team_id <> old.team_id then
    raise exception 'non si sposta in un''altra squadra' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger players_fixed_team before update of team_id on public.players
  for each row execute function public.fixed_team();
create trigger events_fixed_team before update of team_id on public.events
  for each row execute function public.fixed_team();

create function public.attendance_same_team() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.player_team(new.player_id) is distinct from public.event_team(new.event_id) then
    raise exception 'giocatore e evento di squadre diverse' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger attendance_same_team before insert or update of event_id, player_id on public.attendance
  for each row execute function public.attendance_same_team();

-- ── creating organisations ──────────────────────────────────────────────

-- New organisation with the caller as owner. Returns its id.
create function public.create_org(p_name text, p_kind text default 'club') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
begin
  if auth.uid() is null then
    raise exception 'accesso richiesto' using errcode = '42501';
  end if;
  insert into public.orgs (name, kind, created_by) values (p_name, p_kind, auth.uid()) returning id into org;
  insert into public.members (org_id, user_id, role) values (org, auth.uid(), 'owner');
  return org;
end $$;

-- The caller's personal space (the single coach's organisation): found, or created once.
create function public.ensure_personal_org(p_name text default 'Spazio personale') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
begin
  if auth.uid() is null then
    raise exception 'accesso richiesto' using errcode = '42501';
  end if;
  -- One at a time per user, so two tabs signing in together do not make two.
  perform pg_advisory_xact_lock(hashtext('personal_org:' || auth.uid()::text));
  select o.id into org from public.orgs o
    join public.members m on m.org_id = o.id and m.user_id = auth.uid() and m.role = 'owner'
    where o.kind = 'personal' and o.created_by = auth.uid()
    order by o.created_at limit 1;
  if org is null then
    org := public.create_org(p_name, 'personal');
  end if;
  return org;
end $$;

-- ── row level security ──────────────────────────────────────────────────

alter table public.orgs enable row level security;
alter table public.teams enable row level security;
alter table public.members enable row level security;
alter table public.players enable row level security;
alter table public.player_guardians enable row level security;
alter table public.events enable row level security;
alter table public.attendance enable row level security;
alter table public.availability enable row level security;

-- orgs: members see it, owners rename and delete it; creation only through create_org.
create policy orgs_select on public.orgs for select to authenticated
  using (public.is_org_member(id));
create policy orgs_update on public.orgs for update to authenticated
  using (public.is_org_member(id, array['owner'])) with check (public.is_org_member(id, array['owner']));
create policy orgs_delete on public.orgs for delete to authenticated
  using (public.is_org_member(id, array['owner']));

-- teams: every member of the org sees the teams it can reach; owners and org-wide coaches manage them.
create policy teams_select on public.teams for select to authenticated
  using (public.is_team_member(id));
create policy teams_insert on public.teams for insert to authenticated
  with check (exists (
    select 1 from public.members m
    where m.org_id = teams.org_id and m.user_id = auth.uid() and m.team_id is null and m.role in ('owner', 'coach')
  ));
create policy teams_update on public.teams for update to authenticated
  using (public.is_team_member(id, array['owner', 'coach'])) with check (public.is_team_member(id, array['owner', 'coach']));
create policy teams_delete on public.teams for delete to authenticated
  using (public.is_org_member(org_id, array['owner']));

-- members: you see yourself; staff see the members of the org. Owners manage everyone;
-- a coach manages the non-owner members of the teams they coach.
create policy members_select on public.members for select to authenticated
  using (user_id = auth.uid() or public.is_org_member(org_id, array['owner', 'coach', 'staff', 'viewer']));
create policy members_insert on public.members for insert to authenticated
  with check (
    public.is_org_member(org_id, array['owner'])
    or (role <> 'owner' and team_id is not null and public.is_team_member(team_id, array['coach']))
  );
create policy members_update on public.members for update to authenticated
  using (
    public.is_org_member(org_id, array['owner'])
    or (role <> 'owner' and team_id is not null and public.is_team_member(team_id, array['coach']))
  )
  with check (
    public.is_org_member(org_id, array['owner'])
    or (role <> 'owner' and team_id is not null and public.is_team_member(team_id, array['coach']))
  );
create policy members_delete on public.members for delete to authenticated
  using (
    user_id = auth.uid()   -- anyone can leave (the last owner is kept by the trigger)
    or public.is_org_member(org_id, array['owner'])
    or (role <> 'owner' and team_id is not null and public.is_team_member(team_id, array['coach']))
  );

-- players: staff of the team see and edit; a player sees their own row, a guardian their child's.
create policy players_select on public.players for select to authenticated
  using (public.is_team_member(team_id, array['owner', 'coach', 'staff', 'viewer']) or public.is_own_player(id));
create policy players_write on public.players for all to authenticated
  using (public.is_team_member(team_id, array['owner', 'coach', 'staff']))
  with check (public.is_team_member(team_id, array['owner', 'coach', 'staff']));

create policy guardians_select on public.player_guardians for select to authenticated
  using (user_id = auth.uid() or public.is_team_member(public.player_team(player_id), array['owner', 'coach', 'staff', 'viewer']));
create policy guardians_write on public.player_guardians for all to authenticated
  using (public.is_team_member(public.player_team(player_id), array['owner', 'coach', 'staff']))
  with check (public.is_team_member(public.player_team(player_id), array['owner', 'coach', 'staff']));

-- events: everyone in the team sees the calendar (players and guardians included); staff edit it.
create policy events_select on public.events for select to authenticated
  using (public.is_team_member(team_id));
create policy events_write on public.events for all to authenticated
  using (public.is_team_member(team_id, array['owner', 'coach', 'staff']))
  with check (public.is_team_member(team_id, array['owner', 'coach', 'staff']));

-- attendance and availability: staff of the team; the player and the guardian read their own.
create policy attendance_select on public.attendance for select to authenticated
  using (public.is_team_member(public.event_team(event_id), array['owner', 'coach', 'staff', 'viewer'])
         or public.is_own_player(player_id));
create policy attendance_write on public.attendance for all to authenticated
  using (public.is_team_member(public.event_team(event_id), array['owner', 'coach', 'staff']))
  with check (public.is_team_member(public.event_team(event_id), array['owner', 'coach', 'staff']));

create policy availability_select on public.availability for select to authenticated
  using (public.is_team_member(public.player_team(player_id), array['owner', 'coach', 'staff', 'viewer'])
         or public.is_own_player(player_id));
create policy availability_write on public.availability for all to authenticated
  using (public.is_team_member(public.player_team(player_id), array['owner', 'coach', 'staff']))
  with check (public.is_team_member(public.player_team(player_id), array['owner', 'coach', 'staff']));

-- ── privileges ──────────────────────────────────────────────────────────
-- Supabase grants everything to anon and authenticated by default: anonymous users get nothing,
-- signed-in users only what the app needs (RLS decides the rows).

revoke all on public.orgs, public.teams, public.members, public.players, public.player_guardians,
  public.events, public.attendance, public.availability from anon, authenticated;

grant select, delete on public.orgs to authenticated;
grant update (name) on public.orgs to authenticated;
grant select, delete on public.teams to authenticated;
grant insert (id, org_id, name, season, category, match_weekday) on public.teams to authenticated;
grant update (name, season, category, match_weekday) on public.teams to authenticated;
grant select, delete on public.members to authenticated;
grant insert (org_id, team_id, user_id, role, staff_function) on public.members to authenticated;
grant update (role, staff_function) on public.members to authenticated;
grant select, delete on public.players to authenticated;
grant insert (id, team_id, first_name, last_name, number, positions, foot, birth_year, user_id) on public.players to authenticated;
grant update (first_name, last_name, number, positions, foot, birth_year, user_id) on public.players to authenticated;
grant select, insert, delete on public.player_guardians to authenticated;
grant select, delete on public.events to authenticated;
grant insert (id, team_id, kind, starts_at, duration_min, title, location, match, source, source_uid) on public.events to authenticated;
grant update (kind, starts_at, duration_min, title, location, match, source, source_uid) on public.events to authenticated;
grant select, insert, update, delete on public.attendance to authenticated;
grant select, insert, update, delete on public.availability to authenticated;

-- Functions: policy helpers and RPCs for signed-in users only; trigger functions for nobody.
revoke execute on function public.is_org_member(uuid, text[]), public.is_team_member(uuid, text[]),
  public.is_own_player(uuid), public.player_team(uuid), public.event_team(uuid),
  public.create_org(text, text), public.ensure_personal_org(text) from public, anon;
grant execute on function public.is_org_member(uuid, text[]), public.is_team_member(uuid, text[]),
  public.is_own_player(uuid), public.player_team(uuid), public.event_team(uuid),
  public.create_org(text, text), public.ensure_personal_org(text) to authenticated;
revoke execute on function public.members_check(), public.members_keep_owner(), public.teams_fixed_org(),
  public.fixed_team(), public.attendance_same_team() from public, anon, authenticated;
