-- Trama Squad, match plan (docs/SQUAD_BASE.md §4): one document `match-plan/1` per match (key concepts, boards of
-- the phases and of the set pieces with their notes, penalty takers, short names), with the line-up's rules: read
-- by the team's staff, written by owner, coach and staff while the organisation has `squad`.

create table public.match_plans (
  event_id   uuid primary key references public.events (id) on delete cascade,
  doc        jsonb not null check (jsonb_typeof(doc) = 'object' and doc ->> 'schema' = 'match-plan/1'
                                   and pg_column_size(doc) <= 524288),
  updated_at timestamptz not null default now()
);

create trigger match_plans_touch before update on public.match_plans
  for each row execute function public.touch_updated_at();

-- Only matches have a plan.
create function private.match_plans_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.events where id = new.event_id and kind = 'match') then
    raise exception 'il piano gara è solo per le partite' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger match_plans_check before insert or update on public.match_plans
  for each row execute function private.match_plans_check();

alter table public.match_plans enable row level security;

create policy match_plans_select on public.match_plans for select to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff', 'viewer']));
create policy match_plans_write on public.match_plans for all to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
         and private.has_module(private.event_org(event_id), 'squad'))
  with check (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
              and private.has_module(private.event_org(event_id), 'squad'));

grant select, insert, update, delete on public.match_plans to authenticated;
