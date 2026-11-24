-- F11, groups by function: the fitness coach changes the recovery group and the planned RPE, not the main
-- group; the goalkeeping coach only the goalkeepers group; the assistant changes everything.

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
  ('00000000-0000-0000-0000-000000000ce1', 'coach-grp@example.test'),
  ('00000000-0000-0000-0000-000000000ce2', 'fit-grp@example.test'),
  ('00000000-0000-0000-0000-000000000ce3', 'gk-grp@example.test'),
  ('00000000-0000-0000-0000-000000000ce4', 'vice-grp@example.test');
create table tests.grp_ids (key text primary key, id uuid);
grant select, insert on tests.grp_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ce1'', false);'
\set as_fit 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ce2'', false);'
\set as_gk 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ce3'', false);'
\set as_vice 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ce4'', false);'

:as_coach
insert into tests.grp_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.grp_ids where key = 'org'), 'U9', '2026/27') returning id)
  insert into tests.grp_ids select 'team', id from t;
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.grp_ids where key = 'team'), 'training', '2026-11-24 18:00+01') returning id)
  insert into tests.grp_ids select 'ev', id from e;
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.grp_ids where key = 'team'), 'training', '2026-11-26 18:00+01') returning id)
  insert into tests.grp_ids select 'ev2', id from e;
insert into public.members (org_id, team_id, user_id, role, staff_function) values
  ((select id from tests.grp_ids where key = 'org'), (select id from tests.grp_ids where key = 'team'), '00000000-0000-0000-0000-000000000ce2', 'staff', 'fitness'),
  ((select id from tests.grp_ids where key = 'org'), (select id from tests.grp_ids where key = 'team'), '00000000-0000-0000-0000-000000000ce3', 'staff', 'goalkeeping'),
  ((select id from tests.grp_ids where key = 'org'), (select id from tests.grp_ids where key = 'team'), '00000000-0000-0000-0000-000000000ce4', 'staff', 'assistant');
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.grp_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
insert into public.sessions (event_id, planned_rpe, doc) values ((select id from tests.grp_ids where key = 'ev'), 6,
  '{"schema": "session/3", "groups": [{"id": "main", "kind": "main", "name": "Principale", "playerIds": "rest", "items": []}, {"id": "rec", "kind": "recovery", "name": "Recupero", "playerIds": [], "items": []}, {"id": "gk", "kind": "goalkeepers", "name": "Portieri", "playerIds": [], "items": []}]}');

:as_fit
update public.sessions set planned_rpe = 5, doc = jsonb_set(doc, '{groups,1,items}', '[{"id": "e1", "name": "Bici", "minutes": 20}]') where event_id = (select id from tests.grp_ids where key = 'ev');
select tests.ok('il preparatore atletico modifica il gruppo recupero e l''RPE previsto',
  (select planned_rpe = 5 and doc -> 'groups' -> 1 -> 'items' -> 0 ->> 'name' = 'Bici' from public.sessions where event_id = (select id from tests.grp_ids where key = 'ev')));
select tests.expect_error('ma non il gruppo principale',
  $q$update public.sessions set doc = jsonb_set(doc, '{groups,0,items}', '[{"id": "e2", "name": "Rondo", "minutes": 15}]') where event_id = (select id from tests.grp_ids where key = 'ev')$q$,
  'solo il gruppo');
select tests.expect_error('e non crea sedute',
  $q$insert into public.sessions (event_id, planned_rpe) values ((select id from tests.grp_ids where key = 'ev2'), 5)$q$, 'non crei');
:as_gk
select tests.expect_error('il preparatore dei portieri non cambia l''RPE previsto',
  $q$update public.sessions set planned_rpe = 9 where event_id = (select id from tests.grp_ids where key = 'ev')$q$, 'solo il gruppo');
update public.sessions set doc = jsonb_set(doc, '{groups,2,items}', '[{"id": "e3", "name": "Uscite alte", "minutes": 25}]') where event_id = (select id from tests.grp_ids where key = 'ev');
select tests.ok('il preparatore dei portieri modifica il gruppo portieri',
  (select doc -> 'groups' -> 2 -> 'items' -> 0 ->> 'name' = 'Uscite alte' from public.sessions where event_id = (select id from tests.grp_ids where key = 'ev')));
:as_vice
update public.sessions set focus = 'Pressione', doc = jsonb_set(doc, '{groups,0,items}', '[{"id": "e4", "name": "Pressing", "minutes": 20}]') where event_id = (select id from tests.grp_ids where key = 'ev');
select tests.ok('il vice modifica tutta la seduta', (select focus = 'Pressione' from public.sessions where event_id = (select id from tests.grp_ids where key = 'ev')));
:as_fit
select tests.expect_error('il preparatore non elimina la seduta',
  $q$delete from public.sessions where event_id = (select id from tests.grp_ids where key = 'ev')$q$, 'non crei');
:as_coach
delete from public.events where id = (select id from tests.grp_ids where key = 'ev');
select tests.ok('l''allenatore elimina un allenamento con la sua seduta',
  not exists (select 1 from public.sessions where event_id = (select id from tests.grp_ids where key = 'ev')));
reset role;
delete from public.orgs where id = (select id from tests.grp_ids where key = 'org');
