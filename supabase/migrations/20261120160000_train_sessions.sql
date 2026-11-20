-- Trama Train, first table (block 5 of docs/ARCHITETTURA.md §6): the training sessions of the calendar.
-- A session is a `training` event of the core plus what Train adds: its MD day, the planned RPE, the focus
-- and the content as a versioned document (`session/1`: one main group with the exercises, as in TrainMind
-- classic; `session/2` with groups comes with F7, docs/TRAIN_STAGIONE_E_GIOCATORI.md §3).
-- Read by the team's staff; written by owner, coach and staff only while the organisation has `train`
-- (expired = read only, docs/TRAINMIND_SCORPORO.md §12.4).

create table public.sessions (
  event_id    uuid primary key references public.events (id) on delete cascade,
  md          text null check (md in ('MD+1', 'MD+2', 'MD+3', 'MD-3', 'MD-2', 'MD-1', 'MD')),
  planned_rpe smallint null check (planned_rpe between 1 and 10),
  focus       text null check (focus is null or char_length(focus) <= 500),
  doc         jsonb null,
  updated_at  timestamptz not null default now(),
  constraint sessions_doc_schema check (doc is null or (jsonb_typeof(doc) = 'object' and coalesce(doc ->> 'schema', '') ~ '^session/[1-9][0-9]*$')),
  constraint sessions_doc_size check (doc is null or octet_length(doc::text) <= 524288)
);

create trigger sessions_touch before update on public.sessions
  for each row execute function public.touch_updated_at();

-- Organisation of an event, for the module's rights.
create function private.event_org(p_event uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select t.org_id from public.events e join public.teams t on t.id = e.team_id where e.id = p_event
$$;

-- A session belongs to a training event.
create function private.sessions_training_only() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.events e where e.id = new.event_id and e.kind = 'training') then
    raise exception 'una seduta va collegata a un allenamento' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger sessions_training_only before insert or update of event_id on public.sessions
  for each row execute function private.sessions_training_only();

alter table public.sessions enable row level security;

create policy sessions_select on public.sessions for select to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff', 'viewer']));
create policy sessions_write on public.sessions for all to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
         and private.has_module(private.event_org(event_id), 'train'))
  with check (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
              and private.has_module(private.event_org(event_id), 'train'));

revoke all on public.sessions from anon, authenticated;
grant select, insert, update, delete on public.sessions to authenticated;

revoke execute on function private.event_org(uuid), private.sessions_training_only() from public, anon;
grant execute on function private.event_org(uuid) to authenticated;
revoke execute on function private.sessions_training_only() from authenticated;
