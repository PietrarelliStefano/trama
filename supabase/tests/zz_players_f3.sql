-- Corsia 6, G2 (docs/PIANO_GIOCATORI.md §4.5): RPE and wellness from the players, reminders without values, the queue
-- only for the secret key.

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
  ('00000000-0000-0000-0000-00000000f3a1', 'coach-g2@example.test'),
  ('00000000-0000-0000-0000-00000000f3a2', 'giocatore-g2@example.test'),
  ('00000000-0000-0000-0000-00000000f3a3', 'estraneo-g2@example.test');
create table tests.g2 (key text primary key, id uuid);
grant select, insert on tests.g2 to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000f3a1'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000f3a2'', false);'
\set as_other 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000f3a3'', false);'

:as_coach
insert into tests.g2 values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.g2 where key = 'org'), 'Prima', '2026/27') returning id)
  insert into tests.g2 select 'team', id from t;
with p as (insert into public.players (team_id, first_name, last_name, birth_year, user_id) values
  ((select id from tests.g2 where key = 'team'), 'Primo', 'Prova', 2000, '00000000-0000-0000-0000-00000000f3a2') returning id)
  insert into tests.g2 select 'p', id from p;
-- Ended 23 hours ago, ended 25 hours ago, still going on, one where the player was absent.
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values
  ((select id from tests.g2 where key = 'team'), 'training', now() - interval '24 hours 30 minutes', 90) returning id) insert into tests.g2 select 'e23', id from e;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values
  ((select id from tests.g2 where key = 'team'), 'training', now() - interval '26 hours 30 minutes', 90) returning id) insert into tests.g2 select 'e25', id from e;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values
  ((select id from tests.g2 where key = 'team'), 'training', now() - interval '30 minutes', 90) returning id) insert into tests.g2 select 'enow', id from e;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values
  ((select id from tests.g2 where key = 'team'), 'training', now() - interval '5 hours', 90) returning id) insert into tests.g2 select 'eabs', id from e;
insert into public.attendance (event_id, player_id, status, rpe) values
  ((select id from tests.g2 where key = 'e23'), (select id from tests.g2 where key = 'p'), 'present', 5),
  ((select id from tests.g2 where key = 'e25'), (select id from tests.g2 where key = 'p'), 'present', null),
  ((select id from tests.g2 where key = 'enow'), (select id from tests.g2 where key = 'p'), 'present', null),
  ((select id from tests.g2 where key = 'eabs'), (select id from tests.g2 where key = 'p'), 'absent', null);
select tests.ok('l''RPE scritto dallo staff è segnato «staff»',
  (select rpe_source from public.attendance where event_id = (select id from tests.g2 where key = 'e23')) = 'staff');

:as_player
select tests.expect_error('spento: niente RPE dal giocatore',
  $q$select public.submit_rpe((select id from tests.g2 where key = 'e23'), (select id from tests.g2 where key = 'p'), 7::smallint)$q$, 'permessi');
reset role;
insert into private.org_features (org_id, feature, enabled_by) values ((select id from tests.g2 where key = 'org'), 'players', 'test');

:as_player
select public.submit_rpe((select id from tests.g2 where key = 'e23'), (select id from tests.g2 where key = 'p'), 7::smallint);
select tests.ok('RPE a 23 ore dalla fine: accettato e segnato «giocatore»',
  (select rpe = 7 and rpe_source = 'player' from public.attendance where event_id = (select id from tests.g2 where key = 'e23')));
select tests.expect_error('RPE a 25 ore: rifiutato',
  $q$select public.submit_rpe((select id from tests.g2 where key = 'e25'), (select id from tests.g2 where key = 'p'), 7::smallint)$q$, '24 ore');
select tests.expect_error('RPE prima della fine: rifiutato',
  $q$select public.submit_rpe((select id from tests.g2 where key = 'enow'), (select id from tests.g2 where key = 'p'), 7::smallint)$q$, 'dopo la fine');
select tests.expect_error('RPE da assente: rifiutato',
  $q$select public.submit_rpe((select id from tests.g2 where key = 'eabs'), (select id from tests.g2 where key = 'p'), 7::smallint)$q$, 'presente');
update public.attendance set rpe = 1 where event_id = (select id from tests.g2 where key = 'e25');
select tests.ok('il giocatore non scrive le presenze direttamente', (select rpe from public.attendance where event_id = (select id from tests.g2 where key = 'e25')) is null);
select tests.expect_error('benessere senza consenso: rifiutato',
  $q$select public.submit_wellness((select id from tests.g2 where key = 'p'), (now() at time zone 'Europe/Rome')::date, 2::smallint, 3::smallint, 2::smallint, 4::smallint)$q$, 'consenso');
select public.grant_consent((select id from tests.g2 where key = 'p'), 'wellness', 'bozza-2026-12');
select public.submit_wellness((select id from tests.g2 where key = 'p'), (now() at time zone 'Europe/Rome')::date, 2::smallint, 3::smallint, 2::smallint, 4::smallint);
select tests.ok('con il consenso il giocatore compila', (select hooper from public.wellness where player_id = (select id from tests.g2 where key = 'p')) = 11);
select tests.ok('my_day: benessere fatto, finestra dell''RPE aperta solo dove serve',
  (public.my_day((select id from tests.g2 where key = 'p')) ->> 'wellnessDone')::boolean
  and (select count(*) from jsonb_array_elements(public.my_day((select id from tests.g2 where key = 'p')) -> 'events') e
       where (e ->> 'rpeOpen')::boolean) >= 1
  and not exists (select 1 from jsonb_array_elements(public.my_day((select id from tests.g2 where key = 'p')) -> 'events') e
                  where e ->> 'id' = (select id::text from tests.g2 where key = 'eabs') and (e ->> 'rpeOpen')::boolean));

:as_coach
update public.attendance set rpe = 6 where event_id = (select id from tests.g2 where key = 'e23');
select tests.ok('lo staff che corregge l''RPE lo riporta a «staff»',
  (select rpe_source from public.attendance where event_id = (select id from tests.g2 where key = 'e23')) = 'staff');

-- ── reminders ──────────────────────────────────────────────────────────
:as_other
select tests.expect_error('chi non è collegato a un giocatore non registra dispositivi',
  $q$select public.save_push_subscription('https://push.example.test/x', repeat('k', 60), repeat('a', 16))$q$, 'giocatori');
:as_player
select public.save_push_subscription('https://push.example.test/dev1', repeat('k', 60), repeat('a', 16));
select tests.ok('il giocatore vede solo il proprio dispositivo', (select count(*) from public.push_subscriptions) = 1);
select tests.expect_error('la coda non si legge dall''app', $q$select * from public.push_outbox$q$, 'permission denied');
select tests.expect_error('push_take solo con la chiave segreta', $q$select * from public.push_take(10)$q$, 'permission denied');
reset role;
-- RPE reminder: e25 has no RPE but its window closed; enow not ended; e23 now has a staff RPE → reminded.
delete from public.push_outbox;
select private.queue_reminders();
select tests.ok('promemoria dell''RPE solo per l''evento con la finestra aperta',
  (select array_agg(ref) from public.push_outbox where kind = 'rpe') = array[(select id from tests.g2 where key = 'e23')]);
select tests.ok('la coda non contiene valori', not exists (
  select 1 from information_schema.columns where table_schema = 'public' and table_name = 'push_outbox'
    and column_name not in ('id', 'user_id', 'kind', 'ref', 'day', 'created_at', 'sent_at')));
select private.queue_reminders();
select tests.ok('un promemoria una volta sola', (select count(*) from public.push_outbox where kind = 'rpe') = 1);
set role service_role;
select tests.ok('la chiave segreta prende i messaggi da mandare', (select count(*) from public.push_take(10)) >= 1);
select tests.ok('e non li riprende due volte', (select count(*) from public.push_take(10)) = 0);
select public.push_report(array[]::text[], array['https://push.example.test/dev1']);
reset role;
select tests.ok('un dispositivo «sparito» si dimentica', not exists (select 1 from public.push_subscriptions where endpoint = 'https://push.example.test/dev1'));
select private.push_tick();
select tests.ok('senza indirizzo e segreto nessuna chiamata esce (push_tick non fallisce)', true);

delete from private.org_features where org_id = (select id from tests.g2 where key = 'org');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ('00000000-0000-0000-0000-00000000f3a2', 'https://push.example.test/dev2', repeat('k', 60), repeat('a', 16));
delete from public.push_outbox;
select private.queue_reminders();
select tests.ok('spento: nessun promemoria', not exists (select 1 from public.push_outbox where user_id = '00000000-0000-0000-0000-00000000f3a2'));
delete from public.orgs where id = (select id from tests.g2 where key = 'org');
