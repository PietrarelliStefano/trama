-- The app writes with RETURNING (insert … select … single): every new row must also pass the SELECT
-- policy in the same statement. Bug of 20/11/2026: a new team was refused. These checks write exactly
-- as @trama/core-data does. Runs last (helpers in schema `tests`).

reset role;
create schema if not exists tests;
grant usage on schema tests to anon, authenticated;
create or replace function tests.ok(label text, condition boolean) returns void
language plpgsql as $$
begin
  if condition is not true then
    raise exception 'FAIL %', label;
  end if;
  raise notice 'ok - %', label;
end $$;
grant execute on all functions in schema tests to anon, authenticated;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d9', 'client@example.test');
create table tests.client_ids (key text primary key, id uuid);
grant select, insert on tests.client_ids to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d9', false);

insert into tests.client_ids values ('org', public.ensure_personal_org());
with t as (
  insert into public.teams (org_id, name, season, category, match_weekday)
  values ((select id from tests.client_ids where key = 'org'), 'Juniores', '2026/27', null, 7)
  returning id, org_id, name, season, category, match_weekday
) insert into tests.client_ids select 'team', id from t;
select tests.ok('creare una squadra restituendola (come fa l''app)', (select id from tests.client_ids where key = 'team') is not null);

with t as (
  update public.teams set name = 'Juniores U19' where id = (select id from tests.client_ids where key = 'team')
  returning id
) select tests.ok('modificare la squadra restituendola', (select count(*) from t) = 1);

with p as (
  insert into public.players (team_id, last_name, positions, birth_year)
  values ((select id from tests.client_ids where key = 'team'), 'Uno', '{}', 2008)
  returning id
) insert into tests.client_ids select 'player', id from p;
with e as (
  insert into public.events (team_id, kind, starts_at, duration_min, source, source_uid)
  values ((select id from tests.client_ids where key = 'team'), 'training', now(), 90, 'trainmind', 'seduta:1')
  returning id
) insert into tests.client_ids select 'event', id from e;
with a as (
  insert into public.attendance (event_id, player_id, status, rpe)
  values ((select id from tests.client_ids where key = 'event'), (select id from tests.client_ids where key = 'player'), 'present', 7)
  on conflict (event_id, player_id) do update set status = excluded.status, rpe = excluded.rpe
  returning event_id
) select tests.ok('giocatore, evento e presenza restituiti dopo la scrittura', (select count(*) from a) = 1);
with v as (
  insert into public.availability (player_id, status, from_date)
  values ((select id from tests.client_ids where key = 'player'), 'injured', current_date)
  returning id
) select tests.ok('disponibilità restituita dopo la scrittura', (select count(*) from v) = 1);
select tests.ok('i diritti della squadra nuova si leggono', (select count(*) from public.my_entitlements()) = 2);
