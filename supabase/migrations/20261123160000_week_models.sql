-- Models of a week (23/11, «settimana più veloce»): the coach saves a week's trainings (days, times, length,
-- title, MD, planned RPE, focus, the session document without the teams) under a name and applies it to another
-- week. Read by the team's staff and viewers, written by owner, coach and staff with `train` (as the sessions).

create table public.week_models (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.teams (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  sessions   jsonb not null default '[]'::jsonb
             check (jsonb_typeof(sessions) = 'array' and jsonb_array_length(sessions) <= 14
                    and pg_column_size(sessions) <= 1048576),
  created_by uuid not null default auth.uid() references auth.users (id),
  updated_at timestamptz not null default now()
);
create index week_models_team on public.week_models (team_id, name);

create trigger week_models_touch before update on public.week_models
  for each row execute function public.touch_updated_at();

alter table public.week_models enable row level security;

create policy week_models_select on public.week_models for select to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff', 'viewer']));
create policy week_models_write on public.week_models for all to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff'])
         and private.has_module(private.team_org(team_id), 'train'))
  with check (private.is_team_member(team_id, array['owner', 'coach', 'staff'])
              and private.has_module(private.team_org(team_id), 'train'));

revoke all on public.week_models from anon, authenticated;
grant select, insert, update, delete on public.week_models to authenticated;
