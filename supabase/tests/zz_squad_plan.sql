-- Match plan (Squad): staff writes with `squad`, viewer reads, player nothing; only matches; schema checked.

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
  ('00000000-0000-0000-0000-000000000da1', 'coach-plan@example.test'),
  ('00000000-0000-0000-0000-000000000da2', 'viewer-plan@example.test'),
  ('00000000-0000-0000-0000-000000000da3', 'player-plan@example.test');
create table tests.plan_ids (key text primary key, id uuid);
grant select, insert on tests.plan_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000da1'', false);'
\set as_viewer 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000da2'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000da3'', false);'

:as_coach
insert into tests.plan_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.plan_ids where key = 'org'), 'U19', '2026/27') returning id)
  insert into tests.plan_ids select 'team', id from t;
with e as (insert into public.events (team_id, kind, starts_at, match) values ((select id from tests.plan_ids where key = 'team'), 'match', '2026-11-28T15:30:00+01', '{"opponent":"Avversaria"}') returning id)
  insert into tests.plan_ids select 'match', id from e;
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.plan_ids where key = 'team'), 'training', '2026-11-26T18:00:00+01') returning id)
  insert into tests.plan_ids select 'training', id from e;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.plan_ids where key = 'org'), (select id from tests.plan_ids where key = 'team'), '00000000-0000-0000-0000-000000000da2', 'viewer'),
  ((select id from tests.plan_ids where key = 'org'), (select id from tests.plan_ids where key = 'team'), '00000000-0000-0000-0000-000000000da3', 'player');

select tests.expect_error('senza Squad niente piano gara',
  $q$insert into public.match_plans (event_id, doc) values ((select id from tests.plan_ids where key = 'match'), '{"schema":"match-plan/1"}')$q$,
  'row-level security');
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.plan_ids where key = 'org'), 'squad', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
insert into public.match_plans (event_id, doc) values ((select id from tests.plan_ids where key = 'match'), '{"schema":"match-plan/1","concepts":[]}');
select tests.ok('piano gara salvato', (select count(*) from public.match_plans) = 1);
select tests.expect_error('solo per le partite',
  $q$insert into public.match_plans (event_id, doc) values ((select id from tests.plan_ids where key = 'training'), '{"schema":"match-plan/1"}')$q$,
  'solo per le partite');
select tests.expect_error('il formato è match-plan/1',
  $q$update public.match_plans set doc = '{"schema":"altro"}'$q$, 'check');

:as_viewer
select tests.ok('chi osserva legge il piano', (select count(*) from public.match_plans) = 1);
delete from public.match_plans;
:as_player
select tests.ok('il giocatore non vede il piano', (select count(*) from public.match_plans) = 0);
:as_coach
select tests.ok('chi osserva non l''ha cancellato', (select count(*) from public.match_plans) = 1);
reset role;
delete from public.orgs where id = (select id from tests.plan_ids where key = 'org');
select tests.ok('eliminare l''organizzazione elimina i piani', (select count(*) from public.match_plans) = 0);
