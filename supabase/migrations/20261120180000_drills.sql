-- Library of exercises of an organisation (block 6; docs/TRAINMIND_SCORPORO.md §4 and §6, accoppiamento 2).
-- An exercise has its texts (name, phase, minutes, space, players, description, coaching…) and its drawing
-- as a Trama Board document (`board/n`). Sessions keep a copy plus `drillId` and `drillVersion`: changing the
-- library does not change past sessions; `version` grows at every change so the app can offer the new one.
-- The library belongs to Trama Board (free plan included): read by the organisation's staff, written by
-- owner, coach and staff while the organisation has `board`.

create table public.drills (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 120),
  category   text null check (category is null or char_length(category) <= 60),
  phase      text null check (phase is null or char_length(phase) <= 40),
  minutes    smallint null check (minutes between 1 and 240),
  exercise   jsonb not null default '{}'::jsonb,
  board      jsonb null,
  version    integer not null default 1,
  created_by uuid not null default auth.uid() references auth.users (id),
  updated_at timestamptz not null default now(),
  constraint drills_exercise_object check (jsonb_typeof(exercise) = 'object'),
  constraint drills_board_schema check (board is null or (jsonb_typeof(board) = 'object' and coalesce(board ->> 'schema', '') ~ '^board/[1-9][0-9]*$')),
  constraint drills_size check (octet_length(exercise::text) + coalesce(octet_length(board::text), 0) <= 524288)
);
create index drills_org on public.drills (org_id, name);

create function private.drills_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  new.created_by := old.created_by;
  new.org_id := old.org_id;
  return new;
end $$;
create trigger drills_version before update on public.drills
  for each row execute function private.drills_version();

alter table public.drills enable row level security;

create policy drills_select on public.drills for select to authenticated
  using (private.is_org_member(org_id, array['owner', 'coach', 'staff', 'viewer']));
create policy drills_write on public.drills for all to authenticated
  using (private.is_org_member(org_id, array['owner', 'coach', 'staff']) and private.has_module(org_id, 'board'))
  with check (private.is_org_member(org_id, array['owner', 'coach', 'staff']) and private.has_module(org_id, 'board'));

revoke all on public.drills from anon, authenticated;
grant select, insert, update, delete on public.drills to authenticated;
revoke execute on function private.drills_version() from public, anon, authenticated;
