-- Version on the saves (C2): raised by the database when the document changes, never by the columns beside it;
-- a write with a stale version touches no row (the app turns that into the conflict dialog).

reset role;
create schema if not exists tests;
grant usage on schema tests to anon, authenticated;
create or replace function tests.ok(label text, condition boolean) returns void
language plpgsql as $$
begin
  if condition is not true then raise exception 'FAIL %', label; end if;
  raise notice 'ok - %', label;
end $$;
grant execute on all functions in schema tests to anon, authenticated;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000c2c01', 'coach-versions@example.test');
create table tests.ver_ids (key text primary key, id uuid);
grant select, insert on tests.ver_ids to authenticated;
create table tests.ver_rows (key text primary key, n integer);
grant select, insert, update on tests.ver_rows to authenticated;
\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c2c01'', false);'

:as_coach
insert into tests.ver_ids values ('org', public.ensure_personal_org());
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
select (select id from tests.ver_ids where key = 'org'), m, 'pro', 'active', 'manual'
from unnest(array['train', 'squad']) m
on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;

:as_coach
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.ver_ids where key = 'org'), 'U17 Versioni', '2026/27') returning id)
  insert into tests.ver_ids select 'team', id from t;
with p as (insert into public.players (team_id, last_name) values ((select id from tests.ver_ids where key = 'team'), 'Giocatore Uno') returning id)
  insert into tests.ver_ids select 'player', id from p;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values ((select id from tests.ver_ids where key = 'team'), 'training', '2026-11-24 18:00+01', 90) returning id)
  insert into tests.ver_ids select 'training', id from e;
with e as (insert into public.events (team_id, kind, starts_at, duration_min, match) values ((select id from tests.ver_ids where key = 'team'), 'match', '2026-11-29 15:00+01', 90, '{"opponent": "Squadra Esempio", "home": true}') returning id)
  insert into tests.ver_ids select 'match', id from e;

-- ── sessions ──
-- As the client: insert with RETURNING, the version comes back.
with s as (
  insert into public.sessions (event_id, focus, doc, version)
  values ((select id from tests.ver_ids where key = 'training'), 'Uscita', '{"schema": "session/2", "groups": []}', 7)
  returning version)
  insert into tests.ver_rows select 'session_insert', version from s;
select tests.ok('una seduta nuova parte dalla versione 1, qualunque cosa mandi il client',
  (select n from tests.ver_rows where key = 'session_insert') = 1);

with s as (
  update public.sessions set focus = 'Uscita a 3', version = 1
   where event_id = (select id from tests.ver_ids where key = 'training') and version = 1
  returning version)
  insert into tests.ver_rows select 'session_update', version from s;
select tests.ok('salvare con la versione letta alza la versione',
  (select n from tests.ver_rows where key = 'session_update') = 2);

with s as (
  update public.sessions set focus = 'Sovrascritta'
   where event_id = (select id from tests.ver_ids where key = 'training') and version = 1
  returning version)
  insert into tests.ver_rows select 'session_stale', count(*) from s;
select tests.ok('con una versione vecchia non si tocca nessuna riga (conflitto)',
  (select n from tests.ver_rows where key = 'session_stale') = 0
  and (select focus from public.sessions where event_id = (select id from tests.ver_ids where key = 'training')) = 'Uscita a 3');

update public.sessions set version = 99 where event_id = (select id from tests.ver_ids where key = 'training');
select tests.ok('il client non sceglie la versione',
  (select version from public.sessions where event_id = (select id from tests.ver_ids where key = 'training')) = 2);

update public.sessions set outcome = '{"items": {"main:e1": {"rating": "good"}}}'
 where event_id = (select id from tests.ver_ids where key = 'training');
select tests.ok('l''esito della seduta non alza la versione del documento',
  (select version from public.sessions where event_id = (select id from tests.ver_ids where key = 'training')) = 2);

insert into public.attendance (event_id, player_id, status, rpe)
values ((select id from tests.ver_ids where key = 'training'), (select id from tests.ver_ids where key = 'player'), 'present', 6);
select tests.ok('le presenze non alzano la versione del documento',
  (select version from public.sessions where event_id = (select id from tests.ver_ids where key = 'training')) = 2);

-- Field mode changes the document (granular, without a version): it raises it.
update public.sessions set doc = jsonb_set(doc, '{notes}', '"campo bagnato"')
 where event_id = (select id from tests.ver_ids where key = 'training');
select tests.ok('una modifica del documento dalla modalità campo alza la versione',
  (select version from public.sessions where event_id = (select id from tests.ver_ids where key = 'training')) = 3);

-- ── match_plans ──
insert into public.match_plans (event_id, doc)
values ((select id from tests.ver_ids where key = 'match'), '{"schema": "match-plan/1", "concepts": []}');
with s as (
  update public.match_plans set doc = '{"schema": "match-plan/1", "concepts": [{"title": "Pressione"}]}'
   where event_id = (select id from tests.ver_ids where key = 'match') and version = 1
  returning version)
  insert into tests.ver_rows select 'plan_update', version from s;
select tests.ok('piano gara: la versione sale con il documento',
  (select n from tests.ver_rows where key = 'plan_update') = 2);
with s as (
  update public.match_plans set doc = '{"schema": "match-plan/1", "concepts": []}'
   where event_id = (select id from tests.ver_ids where key = 'match') and version = 1
  returning version)
  insert into tests.ver_rows select 'plan_stale', count(*) from s;
select tests.ok('piano gara: una versione vecchia non tocca la riga',
  (select n from tests.ver_rows where key = 'plan_stale') = 0);

-- ── train_weeks ──
insert into public.train_weeks (team_id, week_start, plan, version)
values ((select id from tests.ver_ids where key = 'team'), '2026-11-23', '{"idea": "Uscita a 3"}', 5);
select tests.ok('settimana nuova alla versione 1',
  (select version from public.train_weeks where team_id = (select id from tests.ver_ids where key = 'team')) = 1);
update public.train_weeks set review = '{"worked": "pressione"}'
 where team_id = (select id from tests.ver_ids where key = 'team') and version = 1;
select tests.ok('settimana: il dopo-partita alza la versione',
  (select version from public.train_weeks where team_id = (select id from tests.ver_ids where key = 'team')) = 2);
with s as (
  update public.train_weeks set plan = '{"idea": "Sovrascritta"}'
   where team_id = (select id from tests.ver_ids where key = 'team') and version = 1
  returning version)
  insert into tests.ver_rows select 'week_stale', count(*) from s;
select tests.ok('settimana: una versione vecchia non tocca la riga',
  (select n from tests.ver_rows where key = 'week_stale') = 0
  and (select plan ->> 'idea' from public.train_weeks where team_id = (select id from tests.ver_ids where key = 'team')) = 'Uscita a 3');

reset role;
-- Other files count rows of the whole database: leave nothing behind.
delete from public.orgs where id = (select id from tests.ver_ids where key = 'org');
