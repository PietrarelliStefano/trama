-- Train F2: tags of the library exercises. Staff writes with train or board, the player sees nothing,
-- principles only of the same organisation, MD days and players checked. Runs after the others.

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
  ('00000000-0000-0000-0000-000000000bf1', 'coach-tags@example.test'),
  ('00000000-0000-0000-0000-000000000bf2', 'other-tags@example.test');
create table tests.tag_ids (key text primary key, id uuid);
grant select, insert on tests.tag_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000bf1'', false);'
\set as_other 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000bf2'', false);'

:as_other
insert into tests.tag_ids values ('org2', public.ensure_personal_org());
:as_coach
insert into tests.tag_ids values ('org', public.ensure_personal_org());
reset role;
insert into public.entitlements (org_id, module, tier, status, source) values
  ((select id from tests.tag_ids where key = 'org'), 'train', 'pro', 'active', 'manual'),
  ((select id from tests.tag_ids where key = 'org2'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_other
with p as (insert into public.principles (org_id, phase, name) values ((select id from tests.tag_ids where key = 'org2'), 'possession', 'Altro') returning id)
  insert into tests.tag_ids select 'foreign', id from p;
:as_coach
with d as (insert into public.drills (org_id, name) values ((select id from tests.tag_ids where key = 'org'), 'Rondo 5c2') returning id)
  insert into tests.tag_ids select 'drill', id from d;
with p as (insert into public.principles (org_id, phase, name) values ((select id from tests.tag_ids where key = 'org'), 'possession', 'Costruzione') returning id)
  insert into tests.tag_ids select 'p', id from p;
with m as (insert into public.drill_meta (drill_id, objective, load_level, players_min, players_max, md_days, categories)
  values ((select id from tests.tag_ids where key = 'drill'), 'tactical', 2, 7, 14, '{-3,-2}', '{U19}') returning drill_id)
  select tests.ok('etichette dell''esercizio salvate (restituite come fa l''app)', (select count(*) from m) = 1);
insert into public.drill_principles values ((select id from tests.tag_ids where key = 'drill'), (select id from tests.tag_ids where key = 'p'));
select tests.expect_error('giorni MD da -4 a +3',
  $q$update public.drill_meta set md_days = '{-6}'$q$, 'drill_meta_md');
select tests.expect_error('massimo giocatori non sotto il minimo',
  $q$update public.drill_meta set players_max = 5$q$, 'drill_meta_players');
select tests.expect_error('principi solo del proprio modello di gioco',
  $q$insert into public.drill_principles values ((select id from tests.tag_ids where key = 'drill'), (select id from tests.tag_ids where key = 'foreign'))$q$,
  'modello di gioco');
:as_other
select tests.ok('un''altra società non vede le etichette', (select count(*) from public.drill_meta) + (select count(*) from public.drill_principles) = 0);
:as_coach
delete from public.drills;
select tests.ok('eliminare l''esercizio elimina le etichette', (select count(*) from public.drill_meta) = 0);
