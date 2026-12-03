-- Corsia 6, G3 (docs/PIANO_GIOCATORI.md §5): answer to the call-up from the app, the staff's save does not erase it,
-- reminder of the call-up, nothing with the switch off.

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
  ('00000000-0000-0000-0000-00000000c3a1', 'coach-g3@example.test'),
  ('00000000-0000-0000-0000-00000000c3a2', 'genitore-g3@example.test');
create table tests.g3 (key text primary key, id uuid);
grant select, insert on tests.g3 to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000c3a1'', false);'
\set as_parent 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000c3a2'', false);'

:as_coach
insert into tests.g3 values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.g3 where key = 'org'), 'Allievi', '2026/27') returning id)
  insert into tests.g3 select 'team', id from t;
with p as (insert into public.players (team_id, first_name, last_name, birth_year) values
  ((select id from tests.g3 where key = 'team'), 'Primo', 'Figlio', 2010) returning id) insert into tests.g3 select 'p', id from p;
with p as (insert into public.players (team_id, first_name, last_name) values
  ((select id from tests.g3 where key = 'team'), 'Secondo', 'Altro') returning id) insert into tests.g3 select 'p2', id from p;
insert into public.player_guardians values ((select id from tests.g3 where key = 'p'), '00000000-0000-0000-0000-00000000c3a2');
with e as (insert into public.events (team_id, kind, starts_at, match) values
  ((select id from tests.g3 where key = 'team'), 'match', now() + interval '2 days', '{"opponent": "Avversaria", "home": true}') returning id)
  insert into tests.g3 select 'next', id from e;
with e as (insert into public.events (team_id, kind, starts_at, match) values
  ((select id from tests.g3 where key = 'team'), 'match', now() - interval '1 hour', '{"opponent": "Passata"}') returning id)
  insert into tests.g3 select 'past', id from e;
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.g3 where key = 'org'), 'squad', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
insert into public.callups (event_id, player_id) values
  ((select id from tests.g3 where key = 'next'), (select id from tests.g3 where key = 'p')),
  ((select id from tests.g3 where key = 'past'), (select id from tests.g3 where key = 'p'));

:as_parent
select tests.expect_error('spento: nessuna risposta dall''app',
  $q$select public.respond_callup((select id from tests.g3 where key = 'next'), (select id from tests.g3 where key = 'p'), 'yes')$q$, 'permessi');
reset role;
insert into private.org_features (org_id, feature, enabled_by) values ((select id from tests.g3 where key = 'org'), 'players', 'test');

:as_parent
select public.respond_callup((select id from tests.g3 where key = 'next'), (select id from tests.g3 where key = 'p'), 'maybe', 'febbre ieri');
select tests.ok('il genitore risponde: risposta, nota e fonte «genitore»',
  (select response = 'maybe' and note = 'febbre ieri' and response_source = 'guardian' and responded_at is not null
   from public.callups where event_id = (select id from tests.g3 where key = 'next')));
select tests.expect_error('dopo l''inizio della partita non si risponde',
  $q$select public.respond_callup((select id from tests.g3 where key = 'past'), (select id from tests.g3 where key = 'p'), 'yes')$q$, 'già iniziata');
select tests.expect_error('chi non è convocato non risponde',
  $q$select public.respond_callup((select id from tests.g3 where key = 'next'), (select id from tests.g3 where key = 'p2'), 'yes')$q$, 'permessi');
select tests.expect_error('il genitore non vede la distinta', $q$select 1/(select count(*) from public.lineups)::int$q$, 'division by zero');
select tests.ok('my_callups: la convocazione con avversario e risposta, aperta solo prima dell''inizio',
  (select count(*) from jsonb_array_elements(public.my_callups((select id from tests.g3 where key = 'p'))) c
   where c ->> 'opponent' = 'Avversaria' and (c ->> 'open')::boolean and c ->> 'response' = 'maybe') = 1);

:as_coach
-- The staff's page, opened before the answer, saves the whole list with «pending».
update public.callups set response = 'pending', note = null where event_id = (select id from tests.g3 where key = 'next');
select tests.ok('il salvataggio dello staff non cancella la risposta dall''app',
  (select response = 'maybe' and note = 'febbre ieri' and response_source = 'guardian'
   from public.callups where event_id = (select id from tests.g3 where key = 'next')));
update public.callups set response = 'no' where event_id = (select id from tests.g3 where key = 'next');
select tests.ok('una scelta diversa dello staff vince ed è segnata «staff»',
  (select response = 'no' and response_source = 'staff' from public.callups where event_id = (select id from tests.g3 where key = 'next')));

-- Reminder of the call-up: only accounts with a device, only pending answers.
update public.callups set response = 'pending' where event_id = (select id from tests.g3 where key = 'next');
reset role;
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values ('00000000-0000-0000-0000-00000000c3a2', 'https://push.example.test/g3', repeat('k', 60), repeat('a', 16));
:as_coach
select tests.ok('«Avvisa i convocati» mette in coda il promemoria', public.notify_callup((select id from tests.g3 where key = 'next')) = 1);
select tests.ok('una volta sola', public.notify_callup((select id from tests.g3 where key = 'next')) = 0);
:as_parent
select tests.expect_error('il genitore non avvisa i convocati',
  $q$select public.notify_callup((select id from tests.g3 where key = 'next'))$q$, 'permessi');

reset role;
delete from private.org_features where org_id = (select id from tests.g3 where key = 'org');
:as_coach
select tests.expect_error('spento: niente avvisi',
  $q$select public.notify_callup((select id from tests.g3 where key = 'next'))$q$, 'non sono attivi');
reset role;
delete from public.push_outbox where kind = 'callup';
delete from public.push_subscriptions where user_id = '00000000-0000-0000-0000-00000000c3a2';
delete from public.orgs where id = (select id from tests.g3 where key = 'org');
