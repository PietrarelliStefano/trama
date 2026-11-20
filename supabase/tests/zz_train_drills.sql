-- Library of exercises (block 6): staff of the organisation reads and writes (with `board`), the player
-- does not see it, every change raises the version, other organisations see nothing. Runs after the others.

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
  ('00000000-0000-0000-0000-0000000000d1', 'coach-drills@example.test'),
  ('00000000-0000-0000-0000-0000000000d2', 'player-drills@example.test'),
  ('00000000-0000-0000-0000-0000000000d3', 'other-drills@example.test');
create table tests.drill_ids (key text primary key, id uuid);
grant select, insert on tests.drill_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000d1'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000d2'', false);'
\set as_other 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000d3'', false);'

:as_coach
insert into tests.drill_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.drill_ids where key = 'org'), 'U15', '2026/27') returning id)
  insert into tests.drill_ids select 'team', id from t;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.drill_ids where key = 'org'), (select id from tests.drill_ids where key = 'team'), '00000000-0000-0000-0000-0000000000d2', 'player');
with d as (
  insert into public.drills (org_id, name, phase, minutes, exercise, board)
  values ((select id from tests.drill_ids where key = 'org'), 'Rondo 4c2', 'iniziale', 15, '{"coaching": "Corpo aperto"}', '{"schema": "board/2"}')
  returning id, version
) insert into tests.drill_ids select 'drill', id from d;
select tests.ok('lo staff salva un esercizio in libreria (restituito come fa l''app)', (select count(*) from tests.drill_ids where key = 'drill') = 1);
select tests.expect_error('la lavagna dell''esercizio è un documento versionato',
  $q$insert into public.drills (org_id, name, board) values ((select id from tests.drill_ids where key = 'org'), 'X', '{"phases": []}')$q$,
  'drills_board_schema');
update public.drills set minutes = 20 where id = (select id from tests.drill_ids where key = 'drill');
select tests.ok('ogni modifica alza la versione', (select version from public.drills where id = (select id from tests.drill_ids where key = 'drill')) = 2);
:as_player
select tests.ok('il giocatore non vede la libreria', (select count(*) from public.drills) = 0);
:as_other
select tests.ok('un''altra organizzazione non vede la libreria', (select count(*) from public.drills) = 0);
select tests.expect_error('e non ci scrive',
  $q$insert into public.drills (org_id, name) values ((select id from tests.drill_ids where key = 'org'), 'Intruso')$q$,
  'row-level security');
reset role;
update public.entitlements set status = 'expired' where org_id = (select id from tests.drill_ids where key = 'org') and module = 'board';
:as_coach
update public.drills set minutes = 30;
select tests.ok('senza Board attivo la libreria è in sola lettura', (select minutes from public.drills) = 20);
