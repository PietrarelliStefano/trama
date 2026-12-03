-- Trama Squad base: call-ups, line-up, figures only on matches of the team, written with `squad`, read by
-- the staff; the player sees their own call-up and figures, not the line-up. Runs after the others.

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
  ('00000000-0000-0000-0000-000000000cc1', 'coach-squad@example.test'),
  ('00000000-0000-0000-0000-000000000cc2', 'player-squad@example.test');
create table tests.squad_ids (key text primary key, id uuid);
grant select, insert on tests.squad_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000cc1'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000cc2'', false);'

:as_coach
insert into tests.squad_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.squad_ids where key = 'org'), 'U18', '2026/27') returning id)
  insert into tests.squad_ids select 'team', id from t;
with p as (insert into public.players (team_id, last_name, user_id) values ((select id from tests.squad_ids where key = 'team'), 'Uno', '00000000-0000-0000-0000-000000000cc2') returning id)
  insert into tests.squad_ids select 'p1', id from p;
with p as (insert into public.players (team_id, last_name) values ((select id from tests.squad_ids where key = 'team'), 'Due') returning id)
  insert into tests.squad_ids select 'p2', id from p;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.squad_ids where key = 'org'), (select id from tests.squad_ids where key = 'team'), '00000000-0000-0000-0000-000000000cc2', 'player');
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.squad_ids where key = 'team'), 'match', '2026-11-29 15:00+01') returning id)
  insert into tests.squad_ids select 'match', id from e;
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.squad_ids where key = 'team'), 'training', '2026-11-26 18:00+01') returning id)
  insert into tests.squad_ids select 'training', id from e;

select tests.expect_error('senza Trama Squad niente convocazioni',
  $q$insert into public.callups (event_id, player_id) values ((select id from tests.squad_ids where key = 'match'), (select id from tests.squad_ids where key = 'p1'))$q$,
  'row-level security');
reset role;
insert into private.org_features (org_id, feature, enabled_by) values ((select id from tests.squad_ids where key = 'org'), 'players', 'test');
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.squad_ids where key = 'org'), 'squad', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
with c as (insert into public.callups (event_id, player_id, response) values
  ((select id from tests.squad_ids where key = 'match'), (select id from tests.squad_ids where key = 'p1'), 'yes'),
  ((select id from tests.squad_ids where key = 'match'), (select id from tests.squad_ids where key = 'p2'), 'pending') returning responded_at)
  select tests.ok('convocati restituiti come fa l''app, con l''ora della risposta', (select count(*) from c where responded_at is not null) = 1);
select tests.expect_error('si convoca solo per una partita',
  $q$insert into public.callups (event_id, player_id) values ((select id from tests.squad_ids where key = 'training'), (select id from tests.squad_ids where key = 'p1'))$q$,
  'partita');
insert into public.lineups (event_id, doc) values ((select id from tests.squad_ids where key = 'match'), '{"schema": "lineup/1", "system": "1-4-3-3", "slots": [], "bench": []}');
select tests.expect_error('la distinta è un documento versionato',
  $q$update public.lineups set doc = '{"system": "1-4-4-2"}'$q$, 'lineups_doc_schema');
insert into public.match_players (event_id, player_id, goals, yellow) values
  ((select id from tests.squad_ids where key = 'match'), (select id from tests.squad_ids where key = 'p1'), 2, 1);
select tests.expect_error('al massimo due ammonizioni',
  $q$update public.match_players set yellow = 3$q$, 'check');
insert into public.discipline_rules (team_id, yellow_limit) values ((select id from tests.squad_ids where key = 'team'), 4);
:as_player
select tests.ok('il giocatore vede la propria convocazione e le proprie statistiche, non quelle degli altri',
  (select count(*) from public.callups) = 1 and (select count(*) from public.match_players) = 1);
select tests.ok('il giocatore non vede la distinta', (select count(*) from public.lineups) = 0);
update public.callups set response = 'no';
:as_coach
select tests.ok('il giocatore non cambia la risposta dalla tabella (arriverà la RPC)', (select response from public.callups where player_id = (select id from tests.squad_ids where key = 'p1')) = 'yes');
reset role;
update public.entitlements set status = 'expired' where org_id = (select id from tests.squad_ids where key = 'org') and module = 'squad';
:as_coach
update public.match_players set goals = 5;
select tests.ok('a Squad scaduto le statistiche restano in sola lettura', (select goals from public.match_players) = 2);
