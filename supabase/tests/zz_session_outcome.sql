-- How the exercises went (sessions.outcome) and the library's uses computed from the sessions (drill_usage).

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

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000c0c91', 'coach-outcome@example.test');
create table tests.out_ids (key text primary key, id uuid);
grant select, insert on tests.out_ids to authenticated;
\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c0c91'', false);'

:as_coach
insert into tests.out_ids values ('org', public.ensure_personal_org());
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.out_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.out_ids where key = 'org'), 'board', 'pro', 'active', 'manual')
on conflict do nothing;
:as_coach
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.out_ids where key = 'org'), 'U17', '2026/27') returning id)
  insert into tests.out_ids select 'team', id from t;
with p as (insert into public.players (team_id, last_name) values ((select id from tests.out_ids where key = 'team'), 'Giocatore Uno') returning id)
  insert into tests.out_ids select 'player', id from p;
with d as (insert into public.drills (org_id, name) values ((select id from tests.out_ids where key = 'org'), 'Rondo 5c2') returning id)
  insert into tests.out_ids select 'drill', id from d;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values ((select id from tests.out_ids where key = 'team'), 'training', '2026-11-02 18:00+01', 90) returning id)
  insert into tests.out_ids select 'held1', id from e;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values ((select id from tests.out_ids where key = 'team'), 'training', '2026-11-09 18:00+01', 90) returning id)
  insert into tests.out_ids select 'held2', id from e;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values ((select id from tests.out_ids where key = 'team'), 'training', '2026-11-16 18:00+01', 90) returning id)
  insert into tests.out_ids select 'skipped', id from e;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values ((select id from tests.out_ids where key = 'team'), 'training', '2099-01-01 18:00+01', 90) returning id)
  insert into tests.out_ids select 'future', id from e;
insert into public.sessions (event_id, doc, outcome)
select id,
       jsonb_build_object('schema', 'session/2', 'groups', jsonb_build_array(jsonb_build_object(
         'id', 'main', 'name', 'Principale', 'kind', 'main', 'playerIds', 'rest',
         'items', jsonb_build_array(jsonb_build_object('id', 'e1', 'name', 'Rondo 5c2', 'drillId', (select id from tests.out_ids where key = 'drill')))))),
       case key
         when 'held1' then '{"items": {"main:e1": {"rating": "review"}}}'::jsonb
         when 'held2' then '{"items": {"main:e1": {"done": true, "rating": "good"}}}'::jsonb
         when 'skipped' then '{"items": {"main:e1": {"done": false, "rating": "review"}}}'::jsonb
         else null
       end
from tests.out_ids where key in ('held1', 'held2', 'skipped', 'future');
insert into public.attendance (event_id, player_id, status)
select id, (select id from tests.out_ids where key = 'player'), 'present'
from tests.out_ids where key in ('held1', 'held2', 'skipped', 'future');
select tests.ok('l''esito della seduta si salva accanto al documento',
  (select count(*) from public.sessions where outcome is not null) = 3);
select tests.expect_error('l''esito è un oggetto',
  $q$update public.sessions set outcome = '[]' where event_id = (select id from tests.out_ids where key = 'held1')$q$,
  'sessions_outcome_shape');
select tests.ok('usi contati sulle sedute svolte, non su quelle future né sugli esercizi saltati',
  (select uses from public.drill_usage((select id from tests.out_ids where key = 'org'))) = 2);
select tests.ok('ultimo uso e ultima valutazione',
  (select last_used = date '2026-11-09' and rating = 'good' from public.drill_usage((select id from tests.out_ids where key = 'org'))));
-- A session marked «Svolta» counts even without attendance (TrainMind's «Stato»).
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values ((select id from tests.out_ids where key = 'team'), 'training', '2026-11-12 18:00+01', 90) returning id)
  insert into tests.out_ids select 'marked', id from e;
insert into public.sessions (event_id, doc, outcome)
select id,
       jsonb_build_object('schema', 'session/2', 'groups', jsonb_build_array(jsonb_build_object(
         'id', 'main', 'name', 'Principale', 'kind', 'main', 'playerIds', 'rest',
         'items', jsonb_build_array(jsonb_build_object('id', 'e1', 'name', 'Rondo 5c2', 'drillId', (select id from tests.out_ids where key = 'drill')))))),
       '{"status": "done", "items": {}}'::jsonb
from tests.out_ids where key = 'marked';
select tests.ok('una seduta segnata «Svolta» conta negli usi anche senza presenze',
  (select uses from public.drill_usage((select id from tests.out_ids where key = 'org'))) = 3);
-- A session/3 document (teams mode on the exercise) is read as version 2.
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values ((select id from tests.out_ids where key = 'team'), 'training', '2026-11-13 18:00+01', 90) returning id)
  insert into tests.out_ids select 'v3', id from e;
insert into public.sessions (event_id, doc, outcome)
select id,
       jsonb_build_object('schema', 'session/3', 'groups', jsonb_build_array(jsonb_build_object(
         'id', 'main', 'name', 'Principale', 'kind', 'main', 'playerIds', 'rest',
         'items', jsonb_build_array(jsonb_build_object('id', 'e1', 'name', 'Rondo 5c2', 'teams', 'sub', 'drillId', (select id from tests.out_ids where key = 'drill')))))),
       '{"status": "done", "items": {}}'::jsonb
from tests.out_ids where key = 'v3';
select tests.ok('una seduta session/3 conta negli usi come la versione 2',
  (select uses from public.drill_usage((select id from tests.out_ids where key = 'org'))) = 4);
reset role;
set role anon;
select tests.expect_error('senza accesso niente usi',
  $q$select * from public.drill_usage('00000000-0000-0000-0000-000000000000')$q$, 'permission denied');
reset role;
delete from public.orgs where id = (select id from tests.out_ids where key = 'org');
