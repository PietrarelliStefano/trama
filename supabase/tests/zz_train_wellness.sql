-- Trama Train wellness and consents (F3): nothing without consent, the coach enters by hand, the analyst
-- never sees, the player writes only their own, revoked = hidden, 12 months of retention. Runs after the others.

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
  ('00000000-0000-0000-0000-0000000000c1', 'coach-well@example.test'),
  ('00000000-0000-0000-0000-0000000000c2', 'analyst-well@example.test'),
  ('00000000-0000-0000-0000-0000000000c3', 'player-well@example.test'),
  ('00000000-0000-0000-0000-0000000000c4', 'fitness-well@example.test');
create table tests.well_ids (key text primary key, id uuid);
grant select, insert on tests.well_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000c1'', false);'
\set as_analyst 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000c2'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000c3'', false);'
\set as_fitness 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000c4'', false);'

:as_coach
insert into tests.well_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.well_ids where key = 'org'), 'U17', '2026/27') returning id)
  insert into tests.well_ids select 'team', id from t;
with p as (insert into public.players (team_id, last_name, user_id, birth_year) values ((select id from tests.well_ids where key = 'team'), 'Uno', '00000000-0000-0000-0000-0000000000c3', 2000) returning id)
  insert into tests.well_ids select 'p1', id from p;
with p as (insert into public.players (team_id, last_name) values ((select id from tests.well_ids where key = 'team'), 'Due') returning id)
  insert into tests.well_ids select 'p2', id from p;
insert into public.members (org_id, team_id, user_id, role, staff_function) values
  ((select id from tests.well_ids where key = 'org'), (select id from tests.well_ids where key = 'team'), '00000000-0000-0000-0000-0000000000c2', 'staff', 'analyst'),
  ((select id from tests.well_ids where key = 'org'), (select id from tests.well_ids where key = 'team'), '00000000-0000-0000-0000-0000000000c3', 'player', null),
  ((select id from tests.well_ids where key = 'org'), (select id from tests.well_ids where key = 'team'), '00000000-0000-0000-0000-0000000000c4', 'staff', 'fitness');
reset role;
insert into private.org_features (org_id, feature, enabled_by) values ((select id from tests.well_ids where key = 'org'), 'players', 'test');
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.well_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;

:as_coach
select tests.expect_error('senza consenso il mister non inserisce il benessere',
  $q$insert into public.wellness (player_id, day, sleep, stress, fatigue, soreness, source) values ((select id from tests.well_ids where key = 'p2'), (now() at time zone 'Europe/Rome')::date, 2, 2, 2, 2, 'staff')$q$,
  'row-level security');
with c as (insert into public.consents (player_id, kind, granted_as, policy_version) values ((select id from tests.well_ids where key = 'p2'), 'wellness', 'staff', '2026-11') returning granted_by)
  select tests.ok('il mister registra il consenso raccolto su carta, a suo nome', (select granted_by from c) = '00000000-0000-0000-0000-0000000000c1');
with w as (insert into public.wellness (player_id, day, sleep, stress, fatigue, soreness, note, source)
  values ((select id from tests.well_ids where key = 'p2'), (now() at time zone 'Europe/Rome')::date - 3, 3, 2, 5, 6, 'Fastidio al flessore', 'staff') returning hooper)
  select tests.ok('con il consenso il mister inserisce benessere e nota (anche di giorni passati)', (select hooper from w) = 16);
select tests.expect_error('niente benessere per un giorno futuro',
  $q$insert into public.wellness (player_id, day, sleep, stress, fatigue, soreness, source) values ((select id from tests.well_ids where key = 'p2'), (now() at time zone 'Europe/Rome')::date + 3, 2, 2, 2, 2, 'staff')$q$,
  'futuro');
select tests.expect_error('voci da 1 a 7',
  $q$insert into public.wellness (player_id, day, sleep, stress, fatigue, soreness, source) values ((select id from tests.well_ids where key = 'p2'), (now() at time zone 'Europe/Rome')::date - 1, 8, 2, 2, 2, 'staff')$q$,
  'check');
select tests.expect_error('il mister non scrive a nome del giocatore',
  $q$insert into public.wellness (player_id, day, sleep, stress, fatigue, soreness, source) values ((select id from tests.well_ids where key = 'p2'), (now() at time zone 'Europe/Rome')::date - 1, 2, 2, 2, 2, 'player')$q$,
  'row-level security');

:as_fitness
select tests.ok('il preparatore atletico vede il benessere', (select count(*) from public.wellness) = 1);
:as_analyst
select tests.ok('l''analista non vede il benessere', (select count(*) from public.wellness) = 0);
select tests.ok('l''analista non vede i consensi', (select count(*) from public.consents) = 0);

:as_player
select tests.expect_error('senza consenso il giocatore non scrive',
  $q$insert into public.wellness (player_id, day, sleep, stress, fatigue, soreness, source) values ((select id from tests.well_ids where key = 'p1'), (now() at time zone 'Europe/Rome')::date, 2, 2, 2, 2, 'player')$q$,
  'row-level security');
select tests.expect_error('il giocatore non scrive il consenso direttamente (passa da grant_consent)',
  $q$insert into public.consents (player_id, kind, granted_as, policy_version) values ((select id from tests.well_ids where key = 'p1'), 'wellness', 'player', 'bozza-2026-12')$q$,
  'row-level security');
select public.grant_consent((select id from tests.well_ids where key = 'p1'), 'wellness', 'bozza-2026-12');
insert into public.wellness (player_id, day, sleep, stress, fatigue, soreness, source) values ((select id from tests.well_ids where key = 'p1'), (now() at time zone 'Europe/Rome')::date, 2, 2, 2, 2, 'player');
select tests.ok('con il consenso il giocatore compila e vede solo il suo', (select count(*) from public.wellness) = 1);
select tests.expect_error('il giocatore compila solo oggi o ieri',
  $q$insert into public.wellness (player_id, day, sleep, stress, fatigue, soreness, source) values ((select id from tests.well_ids where key = 'p1'), (now() at time zone 'Europe/Rome')::date - 5, 2, 2, 2, 2, 'player')$q$,
  'oggi o di ieri');

:as_coach
select tests.ok('il mister vede il benessere di chi ha il consenso', (select count(*) from public.wellness) = 2);
select tests.expect_error('un consenso non si cancella',
  $q$delete from public.consents$q$, 'permission denied');
update public.consents set revoked_at = now() where player_id = (select id from tests.well_ids where key = 'p2');
select tests.ok('revocato il consenso il mister non vede più quel benessere', (select count(*) from public.wellness) = 1);
select tests.expect_error('un consenso revocato non si riattiva',
  $q$update public.consents set revoked_at = null where player_id = (select id from tests.well_ids where key = 'p2')$q$,
  'solo revocare');

reset role;
insert into public.consents (player_id, kind, granted_by, granted_as, policy_version)
  values ((select id from tests.well_ids where key = 'p2'), 'wellness', '00000000-0000-0000-0000-0000000000c1', 'staff', '2026-11');
update public.wellness set day = (now() at time zone 'Europe/Rome')::date - 400 where player_id = (select id from tests.well_ids where key = 'p2');
select tests.ok('il benessere più vecchio di 12 mesi viene cancellato', private.purge_wellness() = 1);
