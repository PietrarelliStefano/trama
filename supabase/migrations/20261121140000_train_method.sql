-- Parity with TrainMind classic, first part: the team's method (what TrainMind kept in the team settings and
-- gave the AI: level, game systems with their stage, session structure, style of the days, game model as the
-- coach writes it, per phase what the coach wants and what the team does today with a priority, space per
-- player by type of work, staff, warm-up and final game, the coach's switches for the AI) and the week's
-- tactical plan and post-match review (TrainMind's `settimane[].sistemaPartita / ideaPartita / feedback`).
-- Both are JSON documents checked by the app (`@trama/core-data`), size-capped here. Read by the team's staff
-- and viewers, written by whoever plans (private.can_plan) while the organisation has `train`.

create table public.train_profiles (
  team_id    uuid primary key references public.teams (id) on delete cascade,
  profile    jsonb not null default '{}'::jsonb
             check (jsonb_typeof(profile) = 'object' and pg_column_size(profile) <= 65536),
  updated_at timestamptz not null default now()
);

create table public.train_weeks (
  team_id    uuid not null references public.teams (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),   -- the Monday
  plan       jsonb not null default '{}'::jsonb
             check (jsonb_typeof(plan) = 'object' and pg_column_size(plan) <= 32768),
  review     jsonb null
             check (review is null or (jsonb_typeof(review) = 'object' and pg_column_size(review) <= 32768)),
  updated_at timestamptz not null default now(),
  primary key (team_id, week_start)
);

create trigger train_profiles_touch before update on public.train_profiles
  for each row execute function public.touch_updated_at();
create trigger train_weeks_touch before update on public.train_weeks
  for each row execute function public.touch_updated_at();

alter table public.train_profiles enable row level security;
alter table public.train_weeks enable row level security;

create policy train_profiles_select on public.train_profiles for select to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff', 'viewer']));
create policy train_profiles_write on public.train_profiles for all to authenticated
  using (private.can_plan(team_id) and private.has_module(private.team_org(team_id), 'train'))
  with check (private.can_plan(team_id) and private.has_module(private.team_org(team_id), 'train'));

create policy train_weeks_select on public.train_weeks for select to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff', 'viewer']));
create policy train_weeks_write on public.train_weeks for all to authenticated
  using (private.can_plan(team_id) and private.has_module(private.team_org(team_id), 'train'))
  with check (private.can_plan(team_id) and private.has_module(private.team_org(team_id), 'train'));

grant select, insert, update, delete on public.train_profiles, public.train_weeks to authenticated;
