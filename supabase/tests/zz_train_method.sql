-- Method of the team and week plan/review (parity with TrainMind): staff writes with `train`, viewer reads,
-- player sees nothing; weeks start on Monday; documents are JSON objects. Runs after the others.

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
  ('00000000-0000-0000-0000-000000000d71', 'coach-method@example.test'),
  ('00000000-0000-0000-0000-000000000d72', 'viewer-method@example.test'),
  ('00000000-0000-0000-0000-000000000d73', 'player-method@example.test');
create table tests.method_ids (key text primary key, id uuid);
grant select, insert on tests.method_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000d71'', false);'
\set as_viewer 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000d72'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000d73'', false);'

:as_coach
insert into tests.method_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.method_ids where key = 'org'), 'U19', '2026/27') returning id)
  insert into tests.method_ids select 'team', id from t;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.method_ids where key = 'org'), (select id from tests.method_ids where key = 'team'), '00000000-0000-0000-0000-000000000d72', 'viewer'),
  ((select id from tests.method_ids where key = 'org'), (select id from tests.method_ids where key = 'team'), '00000000-0000-0000-0000-000000000d73', 'player');

reset role;
-- An organisation without Train (the free plan has had it since 24/11/2026): what needs Train is refused.
delete from public.entitlements where org_id = (select id from tests.method_ids where key = 'org') and module = 'train';
:as_coach
select tests.expect_error('senza Train il metodo non si scrive',
  $q$insert into public.train_profiles (team_id, profile) values ((select id from tests.method_ids where key = 'team'), '{"level":"x"}')$q$,
  'row-level security');
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.method_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
insert into public.train_profiles (team_id, profile) values ((select id from tests.method_ids where key = 'team'), '{"level":"Giovanili"}');
insert into public.train_weeks (team_id, week_start, plan) values ((select id from tests.method_ids where key = 'team'), '2026-11-16', '{"idea":"Uscita a 3"}');
select tests.ok('metodo e settimana salvati', (select count(*) from public.train_profiles) + (select count(*) from public.train_weeks) = 2);
select tests.expect_error('la settimana parte di lunedì',
  $q$insert into public.train_weeks (team_id, week_start) values ((select id from tests.method_ids where key = 'team'), '2026-11-17')$q$,
  'check');
select tests.expect_error('il metodo è un oggetto JSON',
  $q$update public.train_profiles set profile = '[1,2]'$q$,
  'check');
update public.train_weeks set review = '{"idea":"in parte"}';
select tests.ok('dopo-partita salvato', (select review->>'idea' from public.train_weeks) = 'in parte');

:as_viewer
select tests.ok('chi osserva legge metodo e settimana', (select count(*) from public.train_profiles) + (select count(*) from public.train_weeks) = 2);
update public.train_profiles set profile = '{"level":"cambiato"}';
:as_player
select tests.ok('il giocatore non vede metodo e settimane', (select count(*) from public.train_profiles) + (select count(*) from public.train_weeks) = 0);
:as_coach
select tests.ok('chi osserva non ha cambiato il metodo', (select profile->>'level' from public.train_profiles) = 'Giovanili');
reset role;
delete from public.orgs where id = (select id from tests.method_ids where key = 'org');
select tests.ok('eliminare l''organizzazione elimina metodo e settimane', (select count(*) from public.train_profiles) + (select count(*) from public.train_weeks) = 0);
