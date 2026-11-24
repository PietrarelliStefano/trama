-- F11, functions: the analyst reads sessions and season but does not change them; the fitness coach plans.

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
  ('00000000-0000-0000-0000-000000000ac1', 'coach-fn@example.test'),
  ('00000000-0000-0000-0000-000000000ac2', 'analyst-fn@example.test'),
  ('00000000-0000-0000-0000-000000000ac3', 'fitness-fn@example.test');
create table tests.fn_ids (key text primary key, id uuid);
grant select, insert on tests.fn_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ac1'', false);'
\set as_analyst 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ac2'', false);'
\set as_fitness 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ac3'', false);'

:as_coach
insert into tests.fn_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.fn_ids where key = 'org'), 'U10', '2026/27') returning id)
  insert into tests.fn_ids select 'team', id from t;
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.fn_ids where key = 'team'), 'training', '2026-11-24 18:00+01') returning id)
  insert into tests.fn_ids select 'ev', id from e;
insert into public.members (org_id, team_id, user_id, role, staff_function) values
  ((select id from tests.fn_ids where key = 'org'), (select id from tests.fn_ids where key = 'team'), '00000000-0000-0000-0000-000000000ac2', 'staff', 'analyst'),
  ((select id from tests.fn_ids where key = 'org'), (select id from tests.fn_ids where key = 'team'), '00000000-0000-0000-0000-000000000ac3', 'staff', 'fitness');
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.fn_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
insert into public.sessions (event_id, planned_rpe) values ((select id from tests.fn_ids where key = 'ev'), 6);
:as_analyst
select tests.ok('l''analista legge la seduta', (select count(*) from public.sessions where event_id = (select id from tests.fn_ids where key = 'ev')) = 1);
update public.sessions set planned_rpe = 2 where event_id = (select id from tests.fn_ids where key = 'ev');
select tests.expect_error('l''analista non crea la stagione',
  $q$insert into public.seasons (team_id, name, starts_on, ends_on) values ((select id from tests.fn_ids where key = 'team'), '2026/27', '2026-07-01', '2027-06-30')$q$,
  'row-level security');
:as_fitness
update public.sessions set planned_rpe = 5 where event_id = (select id from tests.fn_ids where key = 'ev');
select tests.ok('il preparatore atletico modifica la seduta (e l''analista no)', (select planned_rpe from public.sessions where event_id = (select id from tests.fn_ids where key = 'ev')) = 5);
reset role;
delete from public.orgs where id = (select id from tests.fn_ids where key = 'org');
