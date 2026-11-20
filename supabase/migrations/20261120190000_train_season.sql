-- Trama Train F1 (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F1, §3): the organisation's game model (principles
-- by phase, sub-principles one level down), the team's season split into consecutive cycles without overlaps,
-- and the principles each cycle highlights (1–6, weight 1–3). Read by the organisation's staff (the season by
-- the team's staff), written by owner, coach and staff while the organisation has `train`.
-- Overlaps are refused by a trigger (no btree_gist needed); a cycle stays inside its season.

create table public.principles (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs (id) on delete cascade,
  parent_id   uuid null references public.principles (id) on delete cascade,
  phase       text not null check (phase in ('possession', 'non_possession', 'transition_pos', 'transition_neg', 'set_pieces')),
  name        text not null check (char_length(name) between 1 and 80),
  description text null check (description is null or char_length(description) <= 1000),
  sort        smallint not null default 0
);
create index principles_org on public.principles (org_id, phase, sort);

create table public.seasons (
  id        uuid primary key default gen_random_uuid(),
  team_id   uuid not null references public.teams (id) on delete cascade,
  name      text not null check (char_length(name) between 1 and 40),
  starts_on date not null,
  ends_on   date not null,
  constraint seasons_dates check (ends_on > starts_on)
);
create index seasons_team on public.seasons (team_id, starts_on);

create table public.cycles (
  id        uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  name      text not null check (char_length(name) between 1 and 80),
  starts_on date not null,
  ends_on   date not null,
  goals     text null check (goals is null or char_length(goals) <= 2000),
  constraint cycles_dates check (ends_on >= starts_on)
);
create index cycles_season on public.cycles (season_id, starts_on);

create table public.cycle_principles (
  cycle_id     uuid not null references public.cycles (id) on delete cascade,
  principle_id uuid not null references public.principles (id) on delete cascade,
  weight       smallint not null default 2 check (weight between 1 and 3),
  primary key (cycle_id, principle_id)
);

-- ── consistency ─────────────────────────────────────────────────────────

-- Sub-principles: one level only, same organisation and phase as the parent.
create function private.principles_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.principles;
begin
  if new.parent_id is not null then
    select * into p from public.principles where id = new.parent_id;
    if p.parent_id is not null then
      raise exception 'un sotto-principio non può avere a sua volta sotto-principi' using errcode = '23514';
    end if;
    if p.org_id <> new.org_id or p.phase <> new.phase then
      raise exception 'un sotto-principio sta nella stessa fase del principio' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger principles_check before insert or update on public.principles
  for each row execute function private.principles_check();

-- Seasons of a team do not overlap.
create function private.seasons_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.seasons s where s.team_id = new.team_id and s.id <> new.id
             and daterange(s.starts_on, s.ends_on, '[]') && daterange(new.starts_on, new.ends_on, '[]')) then
    raise exception 'la stagione si sovrappone a un''altra stagione della squadra' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger seasons_check before insert or update on public.seasons
  for each row execute function private.seasons_check();

-- Cycles stay inside their season and do not overlap.
create function private.cycles_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s public.seasons;
begin
  select * into s from public.seasons where id = new.season_id;
  if new.starts_on < s.starts_on or new.ends_on > s.ends_on then
    raise exception 'il ciclo deve stare dentro la stagione' using errcode = '23514';
  end if;
  if exists (select 1 from public.cycles c where c.season_id = new.season_id and c.id <> new.id
             and daterange(c.starts_on, c.ends_on, '[]') && daterange(new.starts_on, new.ends_on, '[]')) then
    raise exception 'il ciclo si sovrappone a un altro ciclo' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger cycles_check before insert or update on public.cycles
  for each row execute function private.cycles_check();

-- At most 6 highlighted principles per cycle, of the season's organisation.
create function private.cycle_principles_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.cycle_principles where cycle_id = new.cycle_id and principle_id <> new.principle_id) >= 6 then
    raise exception 'al massimo 6 principi in evidenza per ciclo' using errcode = '23514';
  end if;
  if (select p.org_id from public.principles p where p.id = new.principle_id) is distinct from
     (select t.org_id from public.cycles c join public.seasons s on s.id = c.season_id join public.teams t on t.id = s.team_id
      where c.id = new.cycle_id) then
    raise exception 'il principio non è del modello di gioco della squadra' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger cycle_principles_check before insert or update on public.cycle_principles
  for each row execute function private.cycle_principles_check();

-- ── access ──────────────────────────────────────────────────────────────

create function private.season_team(p_season uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select team_id from public.seasons where id = p_season
$$;
create function private.cycle_team(p_cycle uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.team_id from public.cycles c join public.seasons s on s.id = c.season_id where c.id = p_cycle
$$;
create function private.team_org(p_team uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select org_id from public.teams where id = p_team
$$;

alter table public.principles enable row level security;
alter table public.seasons enable row level security;
alter table public.cycles enable row level security;
alter table public.cycle_principles enable row level security;

create policy principles_select on public.principles for select to authenticated
  using (private.is_org_member(org_id, array['owner', 'coach', 'staff', 'viewer']));
create policy principles_write on public.principles for all to authenticated
  using (private.is_org_member(org_id, array['owner', 'coach', 'staff']) and private.has_module(org_id, 'train'))
  with check (private.is_org_member(org_id, array['owner', 'coach', 'staff']) and private.has_module(org_id, 'train'));

create policy seasons_select on public.seasons for select to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff', 'viewer']));
create policy seasons_write on public.seasons for all to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff']) and private.has_module(private.team_org(team_id), 'train'))
  with check (private.is_team_member(team_id, array['owner', 'coach', 'staff']) and private.has_module(private.team_org(team_id), 'train'));

create policy cycles_select on public.cycles for select to authenticated
  using (private.is_team_member(private.season_team(season_id), array['owner', 'coach', 'staff', 'viewer']));
create policy cycles_write on public.cycles for all to authenticated
  using (private.is_team_member(private.season_team(season_id), array['owner', 'coach', 'staff'])
         and private.has_module(private.team_org(private.season_team(season_id)), 'train'))
  with check (private.is_team_member(private.season_team(season_id), array['owner', 'coach', 'staff'])
              and private.has_module(private.team_org(private.season_team(season_id)), 'train'));

create policy cycle_principles_select on public.cycle_principles for select to authenticated
  using (private.is_team_member(private.cycle_team(cycle_id), array['owner', 'coach', 'staff', 'viewer']));
create policy cycle_principles_write on public.cycle_principles for all to authenticated
  using (private.is_team_member(private.cycle_team(cycle_id), array['owner', 'coach', 'staff'])
         and private.has_module(private.team_org(private.cycle_team(cycle_id)), 'train'))
  with check (private.is_team_member(private.cycle_team(cycle_id), array['owner', 'coach', 'staff'])
              and private.has_module(private.team_org(private.cycle_team(cycle_id)), 'train'));

revoke all on public.principles, public.seasons, public.cycles, public.cycle_principles from anon, authenticated;
grant select, insert, update, delete on public.principles, public.seasons, public.cycles, public.cycle_principles to authenticated;

revoke execute on function private.principles_check(), private.seasons_check(), private.cycles_check(),
  private.cycle_principles_check(), private.season_team(uuid), private.cycle_team(uuid), private.team_org(uuid)
  from public, anon;
grant execute on function private.season_team(uuid), private.cycle_team(uuid), private.team_org(uuid) to authenticated;
revoke execute on function private.principles_check(), private.seasons_check(), private.cycles_check(),
  private.cycle_principles_check() from authenticated;
