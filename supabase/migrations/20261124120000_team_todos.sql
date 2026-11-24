-- «Da fare» in Oggi you can manage (24/11, request of Stefano). One row is either a task written by the staff
-- (`text`, an optional day `due`, `done_at` once ticked) or what the staff did with an automatic item of the
-- list (`key`, e.g. `result:<event id>`: `snoozed_until` = put off to that day, `done_at` = ignored).
-- Read by the team's staff and viewers, written by owner, coach and staff (Oggi is shared by the products).

create table public.team_todos (
  id            uuid primary key default gen_random_uuid(),
  team_id       uuid not null references public.teams (id) on delete cascade,
  key           text check (key ~ '^[a-z]+:[A-Za-z0-9_-]{1,80}$'),
  text          text check (char_length(btrim(text)) between 1 and 300),
  due           date,
  snoozed_until date,
  done_at       timestamptz,
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at    timestamptz not null default now(),
  constraint team_todos_one_kind check ((key is null) <> (text is null)),
  constraint team_todos_key unique (team_id, key)
);
create index team_todos_team on public.team_todos (team_id);

create trigger team_todos_touch before update on public.team_todos
  for each row execute function public.touch_updated_at();

alter table public.team_todos enable row level security;

create policy team_todos_select on public.team_todos for select to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff', 'viewer']));
create policy team_todos_write on public.team_todos for all to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff']))
  with check (private.is_team_member(team_id, array['owner', 'coach', 'staff']));

revoke all on public.team_todos from anon, authenticated;
grant select, insert, update, delete on public.team_todos to authenticated;
