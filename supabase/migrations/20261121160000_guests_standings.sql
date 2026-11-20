-- Parity with TrainMind classic, third part.
-- Guests of a session (TrainMind's `ospiti`): players added only for one training (e.g. from the under 17),
-- kept with the session and not in the squad: a name and the positions, nothing else. Written by whoever
-- plans the session, read by the team's staff.
-- The league table (TrainMind's `squadra/classifica`): one per team, written by the staff with Squad or Train.

create table public.session_guests (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  positions  text[] not null default '{}' check (cardinality(positions) <= 3),
  created_at timestamptz not null default now()
);
create index session_guests_event on public.session_guests (event_id);

create table public.standings (
  team_id    uuid primary key references public.teams (id) on delete cascade,
  data       jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 32768),
  updated_at timestamptz not null default now()
);
create trigger standings_touch before update on public.standings
  for each row execute function public.touch_updated_at();

alter table public.session_guests enable row level security;
alter table public.standings enable row level security;

create policy session_guests_select on public.session_guests for select to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff', 'viewer']));
create policy session_guests_write on public.session_guests for all to authenticated
  using (private.can_plan(private.event_team(event_id)) and private.has_module(private.event_org(event_id), 'train'))
  with check (private.can_plan(private.event_team(event_id)) and private.has_module(private.event_org(event_id), 'train'));

create policy standings_select on public.standings for select to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff', 'viewer']));
create policy standings_write on public.standings for all to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff'])
         and (private.has_module(private.team_org(team_id), 'squad') or private.has_module(private.team_org(team_id), 'train')))
  with check (private.is_team_member(team_id, array['owner', 'coach', 'staff'])
              and (private.has_module(private.team_org(team_id), 'squad') or private.has_module(private.team_org(team_id), 'train')));

grant select, insert, update, delete on public.session_guests, public.standings to authenticated;
