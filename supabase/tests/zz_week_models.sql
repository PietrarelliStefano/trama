-- Models of a week: staff with Train writes, viewers read, players never; size and count capped.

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
  ('00000000-0000-0000-0000-0000000c0d01', 'coach-model@example.test'),
  ('00000000-0000-0000-0000-0000000c0d02', 'viewer-model@example.test'),
  ('00000000-0000-0000-0000-0000000c0d03', 'player-model@example.test');
create table tests.model_ids (key text primary key, id uuid);
grant select, insert on tests.model_ids to authenticated;
\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c0d01'', false);'
\set as_viewer 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c0d02'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c0d03'', false);'

:as_coach
insert into tests.model_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.model_ids where key = 'org'), 'U17', '2026/27') returning id)
  insert into tests.model_ids select 'team', id from t;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.model_ids where key = 'org'), (select id from tests.model_ids where key = 'team'), '00000000-0000-0000-0000-0000000c0d02', 'viewer'),
  ((select id from tests.model_ids where key = 'org'), (select id from tests.model_ids where key = 'team'), '00000000-0000-0000-0000-0000000c0d03', 'player');
reset role;
-- An organisation without Train (the free plan has had it since 24/11/2026): what needs Train is refused.
delete from public.entitlements where org_id = (select id from tests.model_ids where key = 'org') and module = 'train';
:as_coach
select tests.expect_error('senza Train il modello non si salva',
  $q$insert into public.week_models (team_id, name) values ((select id from tests.model_ids where key = 'team'), 'Settimana tipo')$q$,
  'row-level security');
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.model_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
insert into public.week_models (team_id, name, sessions)
values ((select id from tests.model_ids where key = 'team'), 'Settimana tipo', '[{"day": 1, "time": "18:00"}]');
select tests.ok('l''allenatore salva un modello di settimana', (select count(*) from public.week_models) = 1);
select tests.expect_error('il modello è un elenco di sedute',
  $q$update public.week_models set sessions = '{}'$q$, 'check');
select tests.expect_error('un nome serve',
  $q$insert into public.week_models (team_id, name) values ((select id from tests.model_ids where key = 'team'), '')$q$, 'check');

:as_viewer
select tests.ok('l''osservatore vede i modelli', (select count(*) from public.week_models) = 1);
select tests.expect_error('l''osservatore non li cambia',
  $q$insert into public.week_models (team_id, name) values ((select id from tests.model_ids where key = 'team'), 'X')$q$,
  'row-level security');

:as_player
select tests.ok('il giocatore non vede i modelli', (select count(*) from public.week_models) = 0);
reset role;
delete from public.orgs where id = (select id from tests.model_ids where key = 'org');
select tests.ok('eliminare l''organizzazione elimina i modelli', (select count(*) from public.week_models) = 0);
