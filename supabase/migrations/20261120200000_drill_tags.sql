-- Trama Train F2 (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F2, §3): tags of the library exercises for the
-- suggestions: objective, load 1–3, players min/max, space, MD days, age categories, and the principles of
-- the game model they train. The library is Trama Board's: tags are written by owner, coach and staff with
-- `train` or `board` active; read by the organisation's staff.

create table public.drill_meta (
  drill_id    uuid primary key references public.drills (id) on delete cascade,
  objective   text null check (objective in ('technical', 'tactical', 'physical', 'mixed')),
  load_level  smallint null check (load_level between 1 and 3),
  players_min smallint null check (players_min between 1 and 60),
  players_max smallint null check (players_max between 1 and 60),
  space_w     numeric(5, 1) null check (space_w > 0 and space_w <= 120),
  space_h     numeric(5, 1) null check (space_h > 0 and space_h <= 120),
  md_days     smallint[] not null default '{}',
  categories  text[] not null default '{}',
  constraint drill_meta_players check (players_max is null or players_min is null or players_max >= players_min),
  constraint drill_meta_md check (md_days <@ array[-4, -3, -2, -1, 0, 1, 2, 3]::smallint[]),
  constraint drill_meta_categories check (cardinality(categories) <= 12)
);

create table public.drill_principles (
  drill_id     uuid not null references public.drills (id) on delete cascade,
  principle_id uuid not null references public.principles (id) on delete cascade,
  primary key (drill_id, principle_id)
);

create function private.drill_org(p_drill uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select org_id from public.drills where id = p_drill
$$;

-- A drill's principles belong to the drill's organisation.
create function private.drill_principles_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select org_id from public.principles where id = new.principle_id) is distinct from private.drill_org(new.drill_id) then
    raise exception 'il principio non è del modello di gioco della società' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger drill_principles_check before insert or update on public.drill_principles
  for each row execute function private.drill_principles_check();

alter table public.drill_meta enable row level security;
alter table public.drill_principles enable row level security;

create policy drill_meta_select on public.drill_meta for select to authenticated
  using (private.is_org_member(private.drill_org(drill_id), array['owner', 'coach', 'staff', 'viewer']));
create policy drill_meta_write on public.drill_meta for all to authenticated
  using (private.is_org_member(private.drill_org(drill_id), array['owner', 'coach', 'staff'])
         and (private.has_module(private.drill_org(drill_id), 'train') or private.has_module(private.drill_org(drill_id), 'board')))
  with check (private.is_org_member(private.drill_org(drill_id), array['owner', 'coach', 'staff'])
              and (private.has_module(private.drill_org(drill_id), 'train') or private.has_module(private.drill_org(drill_id), 'board')));

create policy drill_principles_select on public.drill_principles for select to authenticated
  using (private.is_org_member(private.drill_org(drill_id), array['owner', 'coach', 'staff', 'viewer']));
create policy drill_principles_write on public.drill_principles for all to authenticated
  using (private.is_org_member(private.drill_org(drill_id), array['owner', 'coach', 'staff'])
         and (private.has_module(private.drill_org(drill_id), 'train') or private.has_module(private.drill_org(drill_id), 'board')))
  with check (private.is_org_member(private.drill_org(drill_id), array['owner', 'coach', 'staff'])
              and (private.has_module(private.drill_org(drill_id), 'train') or private.has_module(private.drill_org(drill_id), 'board')));

revoke all on public.drill_meta, public.drill_principles from anon, authenticated;
grant select, insert, update, delete on public.drill_meta, public.drill_principles to authenticated;
revoke execute on function private.drill_org(uuid), private.drill_principles_check() from public, anon;
grant execute on function private.drill_org(uuid) to authenticated;
revoke execute on function private.drill_principles_check() from authenticated;
