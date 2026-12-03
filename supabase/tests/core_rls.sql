-- RLS and constraint tests for the core (docs/TRAINMIND_SCORPORO.md §5): who sees and edits
-- organisations, teams, members, squad, calendar, attendance and availability.
-- Run by scripts/test-db.sh after boards_rls.sql (helpers in schema `tests`). Stops at the first failure.

reset role;
create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

create or replace function tests.expect_error(label text, statement text, pattern text) returns void
language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlerrm !~* pattern then
      raise exception 'FAIL % : errore inatteso «%»', label, sqlerrm;
    end if;
    raise notice 'ok - %', label;
    return;
  end;
  raise exception 'FAIL % : nessun errore', label;
end $$;

create or replace function tests.ok(label text, condition boolean) returns void
language plpgsql as $$
begin
  if condition is not true then
    raise exception 'FAIL %', label;
  end if;
  raise notice 'ok - %', label;
end $$;

grant execute on all functions in schema tests to anon, authenticated;

-- People (anonymous fixtures): owner, coach of team 1, viewer, a player with an account, a guardian, a stranger.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'coach@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'viewer@example.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'player@example.test'),
  ('00000000-0000-0000-0000-0000000000a5', 'guardian@example.test'),
  ('00000000-0000-0000-0000-0000000000a6', 'stranger@example.test');

create table tests.ids (key text primary key, id uuid);
grant select, insert on tests.ids to authenticated;

\set as_owner 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000a1'', false);'
\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000a2'', false);'
\set as_viewer 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000a3'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000a4'', false);'
\set as_guardian 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000a5'', false);'
\set as_stranger 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000a6'', false);'
\set as_anon 'reset role; set role anon; select set_config(''request.jwt.claim.sub'', '''', false);'

-- ── organisations ───────────────────────────────────────────────────────
:as_owner
insert into tests.ids values ('club', public.create_org('Società di prova'));
insert into tests.ids values ('personal', public.ensure_personal_org());
select tests.ok('create_org rende proprietario chi la crea',
  (select role from public.members where org_id = (select id from tests.ids where key = 'club')) = 'owner');
select tests.ok('lo spazio personale si crea una volta sola',
  public.ensure_personal_org() = (select id from tests.ids where key = 'personal')
  and (select count(*) from public.orgs where kind = 'personal') = 1);
select tests.expect_error('le organizzazioni non si inseriscono a mano',
  $q$insert into public.orgs (name, kind) values ('x', 'club')$q$, 'permission denied');
select tests.expect_error('il tipo di organizzazione non si cambia',
  $q$update public.orgs set kind = 'personal'$q$, 'permission denied');
update public.orgs set name = 'Società di prova ASD' where id = (select id from tests.ids where key = 'club');
select tests.ok('il proprietario rinomina l''organizzazione',
  (select name from public.orgs where id = (select id from tests.ids where key = 'club')) = 'Società di prova ASD');

-- ── teams ───────────────────────────────────────────────────────────────
insert into public.teams (id, org_id, name, season, match_weekday) values
  ('00000000-0000-0000-0000-0000000000b1', (select id from tests.ids where key = 'club'), 'Juniores U19', '2026/27', 7),
  ('00000000-0000-0000-0000-0000000000b2', (select id from tests.ids where key = 'club'), 'Allievi U17', '2026/27', 7);
select tests.expect_error('la stagione ha il formato 2026/27',
  $q$insert into public.teams (org_id, name, season) values ((select id from tests.ids where key = 'club'), 'x', '2026')$q$,
  'teams_season_check');

-- ── members ─────────────────────────────────────────────────────────────
insert into public.members (org_id, team_id, user_id, role, staff_function) values
  ((select id from tests.ids where key = 'club'), '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2', 'coach', 'head_coach'),
  ((select id from tests.ids where key = 'club'), '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a3', 'viewer', 'analyst'),
  ((select id from tests.ids where key = 'club'), '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a4', 'player', null),
  ((select id from tests.ids where key = 'club'), '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a5', 'guardian', null);
select tests.expect_error('un proprietario vale per tutta l''organizzazione',
  $q$insert into public.members (org_id, team_id, user_id, role) values ((select id from tests.ids where key = 'club'), '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a6', 'owner')$q$,
  'members_owner_org');
select tests.expect_error('la funzione dello staff solo per lo staff',
  $q$update public.members set staff_function = 'fitness' where user_id = '00000000-0000-0000-0000-0000000000a4'$q$,
  'members_function_staff');
select tests.expect_error('la squadra del membro è della sua organizzazione',
  $q$insert into public.members (org_id, team_id, user_id, role) values ((select id from tests.ids where key = 'personal'), '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a6', 'coach')$q$,
  'non appartiene');
select tests.expect_error('serve almeno un proprietario',
  $q$update public.members set role = 'coach' where user_id = '00000000-0000-0000-0000-0000000000a1' and org_id = (select id from tests.ids where key = 'club')$q$,
  'almeno un proprietario');
select tests.expect_error('l''ultimo proprietario non esce',
  $q$delete from public.members where user_id = '00000000-0000-0000-0000-0000000000a1' and org_id = (select id from tests.ids where key = 'club')$q$,
  'almeno un proprietario');

-- ── squad, guardians, calendar ─────────────────────────────────────────
:as_coach
select tests.ok('l''allenatore vede l''organizzazione e solo la sua squadra',
  (select count(*) from public.orgs) = 1
  and (select array_agg(name) from public.teams) = array['Juniores U19']);
insert into public.players (id, team_id, last_name, number, birth_year, user_id) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Giocatore Uno', 9, 2008, '00000000-0000-0000-0000-0000000000a4'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', 'Giocatore Due', 4, 2009, null);
insert into public.player_guardians values ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a5');
insert into public.events (id, team_id, kind, starts_at, duration_min, match) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', 'training', '2026-11-24 18:00+01', 90, null),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b1', 'match', '2026-11-29 15:00+01', 90, '{"opponent": "Avversaria", "home": true}');
insert into public.attendance values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', 'present', 6, null),
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c2', 'late', 5, null);
insert into public.availability (player_id, status, from_date, matches, note) values
  ('00000000-0000-0000-0000-0000000000c2', 'suspended', '2026-11-25', 1, 'squalifica');
select tests.ok('l''allenatore scrive rosa, calendario, presenze e disponibilità',
  (select count(*) from public.players) = 2 and (select count(*) from public.events) = 2
  and (select count(*) from public.attendance) = 2 and (select count(*) from public.availability) = 1);
select tests.expect_error('l''allenatore non mette giocatori in un''altra squadra',
  $q$insert into public.players (team_id, last_name) values ('00000000-0000-0000-0000-0000000000b2', 'X')$q$, 'row-level security');
select tests.expect_error('l''allenatore non nomina proprietari',
  $q$insert into public.members (org_id, user_id, role) values ((select org_id from public.teams limit 1), '00000000-0000-0000-0000-0000000000a6', 'owner')$q$, 'row-level security');
select tests.expect_error('l''allenatore non aggiunge membri a squadre non sue',
  $q$insert into public.members (org_id, team_id, user_id, role) values ((select org_id from public.teams limit 1), '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a6', 'staff')$q$, 'row-level security');
select tests.expect_error('l''allenatore non crea squadre (solo proprietari e allenatori di tutta la società)',
  $q$insert into public.teams (org_id, name, season) values ((select org_id from public.teams limit 1), 'Prima squadra', '2026/27')$q$, 'row-level security');
select tests.expect_error('la partita ha i dati della partita, l''allenamento no',
  $q$insert into public.events (team_id, kind, starts_at, match) values ('00000000-0000-0000-0000-0000000000b1', 'training', now(), '{}')$q$, 'events_match_kind');
insert into public.events (team_id, kind, starts_at, source, source_uid)
  values ('00000000-0000-0000-0000-0000000000b1', 'training', now(), 'ical', 'uid-1');
select tests.expect_error('un evento importato due volte non si duplica',
  $q$insert into public.events (team_id, kind, starts_at, source, source_uid) values ('00000000-0000-0000-0000-0000000000b1', 'training', now(), 'ical', 'uid-1')$q$,
  'events_source_unique');
select tests.expect_error('i minori: solo l''anno di nascita, non la data',
  $q$update public.players set birth_year = 20080101 where id = '00000000-0000-0000-0000-0000000000c1'$q$, 'out of range|players_birth_year_check');

-- An event and a player of team 2, to check attendance across teams.
:as_owner
insert into public.players (id, team_id, last_name) values ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b2', 'Giocatore Tre');
select tests.expect_error('presenza di un giocatore a un evento di un''altra squadra',
  $q$insert into public.attendance values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c3', 'present', null, null)$q$,
  'squadre diverse');
select tests.expect_error('un giocatore non cambia squadra',
  $q$update public.players set team_id = '00000000-0000-0000-0000-0000000000b1' where id = '00000000-0000-0000-0000-0000000000c3'$q$,
  'permission denied');

-- ── viewer: reads, never writes ─────────────────────────────────────────
:as_viewer
select tests.ok('chi osserva vede rosa e presenze della squadra',
  (select count(*) from public.players) = 2 and (select count(*) from public.attendance) = 2);
select tests.expect_error('chi osserva non modifica la rosa',
  $q$insert into public.players (team_id, last_name) values ('00000000-0000-0000-0000-0000000000b1', 'X')$q$, 'row-level security');
update public.attendance set rpe = 10;
select tests.ok('chi osserva non cambia le presenze', (select max(rpe) from public.attendance) = 6);

-- ── switch off (docs/PIANO_GIOCATORI.md §0): players and guardians see nothing ──
:as_player
select tests.ok('con gli account dei giocatori spenti il giocatore non vede né rosa né calendario',
  (select count(*) from public.players) = 0 and (select count(*) from public.events) = 0 and (select count(*) from public.teams) = 0);
:as_guardian
select tests.ok('con gli account dei giocatori spenti il genitore non vede il figlio', (select count(*) from public.players) = 0);
reset role;
insert into private.org_features (org_id, feature, enabled_by) values ((select id from tests.ids where key = 'club'), 'players', 'test');

-- ── player and guardian: only their own ────────────────────────────────
:as_player
select tests.ok('il giocatore vede solo sé stesso nella rosa',
  (select array_agg(last_name) from public.players) = array['Giocatore Uno']);
select tests.ok('il giocatore vede il calendario della squadra', (select count(*) from public.events) = 3);
select tests.ok('il giocatore vede solo la propria presenza',
  (select count(*) from public.attendance) = 1 and (select count(*) from public.availability) = 0);
select tests.ok('il giocatore vede solo la propria iscrizione tra i membri', (select count(*) from public.members) = 1);
update public.attendance set rpe = 1;
update public.players set number = 10;
:as_owner
select tests.ok('il giocatore non modifica la propria presenza né la rosa',
  (select rpe from public.attendance where player_id = '00000000-0000-0000-0000-0000000000c1') = 6
  and (select number from public.players where id = '00000000-0000-0000-0000-0000000000c1') = 9);

:as_guardian
select tests.ok('il genitore vede solo il figlio, la sua presenza e la sua disponibilità',
  (select array_agg(last_name) from public.players) = array['Giocatore Due']
  and (select count(*) from public.attendance) = 1 and (select count(*) from public.availability) = 1);

-- ── outsiders ───────────────────────────────────────────────────────────
:as_stranger
select tests.ok('un estraneo non vede nulla',
  (select count(*) from public.orgs) = 0 and (select count(*) from public.teams) = 0
  and (select count(*) from public.players) = 0 and (select count(*) from public.events) = 0
  and (select count(*) from public.members) = 0);
select tests.expect_error('un estraneo non si aggiunge a una società',
  $q$insert into public.members (org_id, user_id, role) values ((select id from tests.ids where key = 'club'), '00000000-0000-0000-0000-0000000000a6', 'coach')$q$, 'row-level security');
delete from public.events;
:as_owner
select tests.ok('un estraneo non cancella il calendario', (select count(*) from public.events) = 3);

:as_anon
select tests.expect_error('un anonimo non legge la rosa', $q$select count(*) from public.players$q$, 'permission denied');
select tests.expect_error('un anonimo non crea organizzazioni', $q$select public.create_org('x')$q$, 'permission denied');
reset role;
select tests.ok('nessuno esegue le funzioni dei trigger',
  not has_function_privilege('authenticated', 'public.members_keep_owner()', 'execute')
  and not has_function_privilege('anon', 'public.attendance_same_team()', 'execute'));

-- ── leaving, deleting ───────────────────────────────────────────────────
:as_coach
delete from public.members where user_id = '00000000-0000-0000-0000-0000000000a2';
select tests.ok('chi non è proprietario può uscire dalla società', (select count(*) from public.teams) = 0);

reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';
select tests.ok('l''unico proprietario può comunque eliminare il proprio account',
  not exists (select 1 from public.members where user_id = '00000000-0000-0000-0000-0000000000a1'));
delete from public.orgs where id = (select id from tests.ids where key = 'club');
select tests.ok('eliminare la società elimina squadre, rosa, calendario e presenze',
  (select count(*) from public.teams) = 0 and (select count(*) from public.players) = 0
  and (select count(*) from public.events) = 0 and (select count(*) from public.attendance) = 0
  and (select count(*) from public.members where org_id = (select id from tests.ids where key = 'club')) = 0);

-- ── helpers out of the API (migration 20261120130000) ──────────────────
select tests.ok('le funzioni delle policy non sono nello schema esposto dall''API',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname in ('is_org_member', 'is_team_member', 'is_own_player', 'player_team', 'event_team'))
  and not has_schema_privilege('anon', 'private', 'usage'));
