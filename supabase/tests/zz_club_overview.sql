-- Corsia 6, G5 (docs/PIANO_CLUB.md §3): view of the sporting director behind the `club` switch; never wellness or names.

reset role;
create schema if not exists tests;
grant usage on schema tests to anon, authenticated;
create or replace function tests.ok(label text, condition boolean) returns void
language plpgsql as $$
begin
  if condition is not true then raise exception 'FAIL %', label; end if;
  raise notice 'ok - %', label;
end $$;
create or replace function tests.expect_error(label text, statement text, pattern text) returns void
language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlerrm !~* pattern then raise exception 'FAIL % : errore inatteso «%»', label, sqlerrm; end if;
    raise notice 'ok - %', label;
    return;
  end;
  raise exception 'FAIL % : nessun errore', label;
end $$;
grant execute on all functions in schema tests to anon, authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000c5a1', 'ds-g5@example.test'),
  ('00000000-0000-0000-0000-00000000c5a2', 'mister-g5@example.test');
create table tests.g5 (key text primary key, id uuid);
grant select, insert on tests.g5 to authenticated;

\set as_ds 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000c5a1'', false);'
\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000c5a2'', false);'

:as_ds
insert into tests.g5 values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.g5 where key = 'org'), 'Allievi', '2026/27') returning id)
  insert into tests.g5 select 'a', id from t;
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.g5 where key = 'org'), 'Giovanissimi', '2026/27') returning id)
  insert into tests.g5 select 'b', id from t;
with p as (insert into public.players (team_id, first_name, last_name, birth_year) values
  ((select id from tests.g5 where key = 'a'), 'Primo', 'Uno', 2010) returning id) insert into tests.g5 select 'p1', id from p;
with p as (insert into public.players (team_id, first_name, last_name, birth_year) values
  ((select id from tests.g5 where key = 'a'), 'Secondo', 'Due', 2010) returning id) insert into tests.g5 select 'p2', id from p;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values
  ((select id from tests.g5 where key = 'a'), 'training', now() - interval '2 days', 90) returning id) insert into tests.g5 select 'e', id from e;
insert into public.attendance (event_id, player_id, status, rpe) values
  ((select id from tests.g5 where key = 'e'), (select id from tests.g5 where key = 'p1'), 'present', 6),
  ((select id from tests.g5 where key = 'e'), (select id from tests.g5 where key = 'p2'), 'absent', null);
reset role;
-- A coach of one team only.
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.g5 where key = 'org'), (select id from tests.g5 where key = 'a'), '00000000-0000-0000-0000-00000000c5a2', 'coach');

:as_ds
select tests.expect_error('spento: niente vista della società',
  $q$select public.club_overview((select id from tests.g5 where key = 'org'), current_date - 28, current_date)$q$, 'non è attiva');
reset role;
insert into private.org_features (org_id, feature, enabled_by) values ((select id from tests.g5 where key = 'org'), 'club', 'test');

:as_ds
select tests.ok('due squadre, l''allenamento con un RPE e una presenza su due',
  (select jsonb_array_length(o) = 2
          and o -> 0 ->> 'name' = 'Allievi' and (o -> 0 ->> 'players')::int = 2
          and o -> 0 -> 'events' -> 0 -> 'rpes' = '[6]'::jsonb
          and (o -> 0 -> 'events' -> 0 ->> 'present')::int = 1 and (o -> 0 -> 'events' -> 0 ->> 'recorded')::int = 2
          and jsonb_array_length(o -> 1 -> 'events') = 0
   from public.club_overview((select id from tests.g5 where key = 'org'), current_date - 28, current_date) o));
select tests.ok('nessun nome, nessun id di giocatore, nessun benessere',
  public.club_overview((select id from tests.g5 where key = 'org'), current_date - 28, current_date)::text
    !~* ('Uno|Due|wellness|sleep|' || (select id from tests.g5 where key = 'p1')::text));
select tests.expect_error('periodo oltre i 3 mesi',
  $q$select public.club_overview((select id from tests.g5 where key = 'org'), current_date - 200, current_date)$q$, 'periodo');

:as_coach
select tests.expect_error('l''allenatore di una sola squadra non vede la società',
  $q$select public.club_overview((select id from tests.g5 where key = 'org'), current_date - 28, current_date)$q$, 'permessi');

reset role;
delete from public.orgs where id = (select id from tests.g5 where key = 'org');
