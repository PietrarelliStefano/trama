-- Trama Squad base (docs/SQUAD_BASE.md): call-ups with the response, line-up (`lineup/1`), players' match
-- figures (goals, assists, cards; minutes stay on attendance), discipline rule of the team. Read by the team's
-- staff; written by owner, coach and staff while the organisation has `squad`. Players see their own call-up
-- and figures, never the line-up or the notes.

create table public.callups (
  event_id     uuid not null references public.events (id) on delete cascade,
  player_id    uuid not null references public.players (id) on delete cascade,
  response     text not null default 'pending' check (response in ('pending', 'yes', 'no', 'maybe')),
  note         text null check (note is null or char_length(note) <= 200),
  responded_at timestamptz null,
  created_at   timestamptz not null default now(),
  primary key (event_id, player_id)
);

create table public.lineups (
  event_id   uuid primary key references public.events (id) on delete cascade,
  doc        jsonb not null,
  updated_at timestamptz not null default now(),
  constraint lineups_doc_schema check (jsonb_typeof(doc) = 'object' and coalesce(doc ->> 'schema', '') ~ '^lineup/[1-9][0-9]*$'),
  constraint lineups_doc_size check (octet_length(doc::text) <= 65536)
);
create trigger lineups_touch before update on public.lineups
  for each row execute function public.touch_updated_at();

create table public.match_players (
  event_id  uuid not null references public.events (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  goals     smallint not null default 0 check (goals between 0 and 20),
  assists   smallint not null default 0 check (assists between 0 and 20),
  yellow    smallint not null default 0 check (yellow between 0 and 2),
  red       boolean not null default false,
  primary key (event_id, player_id)
);

create table public.discipline_rules (
  team_id      uuid primary key references public.teams (id) on delete cascade,
  yellow_limit smallint not null default 5 check (yellow_limit between 2 and 20),
  red_matches  smallint not null default 1 check (red_matches between 1 and 10)
);

-- Call-ups, line-ups and figures belong to a match of the player's team.
create function private.squad_match_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
begin
  select * into e from public.events where id = new.event_id;
  if e.kind is distinct from 'match' then
    raise exception 'convocazioni, distinta e statistiche vanno su una partita' using errcode = '23514';
  end if;
  -- `new.player_id` only exists on call-ups and figures: checked in a nested block.
  if tg_table_name <> 'lineups' then
    if private.player_team((to_jsonb(new) ->> 'player_id')::uuid) is distinct from e.team_id then
      raise exception 'il giocatore non è della squadra della partita' using errcode = '23514';
    end if;
  end if;
  if tg_table_name = 'callups' then
    if tg_op = 'INSERT' or new.response is distinct from old.response then
      new.responded_at := case when new.response = 'pending' then null else now() end;
    end if;
  end if;
  return new;
end $$;
create trigger callups_check before insert or update on public.callups
  for each row execute function private.squad_match_check();
create trigger lineups_check before insert or update on public.lineups
  for each row execute function private.squad_match_check();
create trigger match_players_check before insert or update on public.match_players
  for each row execute function private.squad_match_check();

alter table public.callups enable row level security;
alter table public.lineups enable row level security;
alter table public.match_players enable row level security;
alter table public.discipline_rules enable row level security;

create policy callups_select on public.callups for select to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff', 'viewer'])
         or private.is_own_player(player_id));
create policy callups_write on public.callups for all to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
         and private.has_module(private.event_org(event_id), 'squad'))
  with check (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
              and private.has_module(private.event_org(event_id), 'squad'));

create policy lineups_select on public.lineups for select to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff', 'viewer']));
create policy lineups_write on public.lineups for all to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
         and private.has_module(private.event_org(event_id), 'squad'))
  with check (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
              and private.has_module(private.event_org(event_id), 'squad'));

create policy match_players_select on public.match_players for select to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff', 'viewer'])
         or private.is_own_player(player_id));
create policy match_players_write on public.match_players for all to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
         and private.has_module(private.event_org(event_id), 'squad'))
  with check (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
              and private.has_module(private.event_org(event_id), 'squad'));

create policy discipline_rules_select on public.discipline_rules for select to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff', 'viewer']));
create policy discipline_rules_write on public.discipline_rules for all to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff']) and private.has_module(private.team_org(team_id), 'squad'))
  with check (private.is_team_member(team_id, array['owner', 'coach', 'staff']) and private.has_module(private.team_org(team_id), 'squad'));

revoke all on public.callups, public.lineups, public.match_players, public.discipline_rules from anon, authenticated;
grant select, insert, update, delete on public.callups, public.lineups, public.match_players, public.discipline_rules to authenticated;
revoke execute on function private.squad_match_check() from public, anon, authenticated;
