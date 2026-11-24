-- Train F6, field mode: actions applied once (duplicate on resend), latest device time wins on attendance,
-- RPE only for who was there, group moves and notes on the session, rejected on a group that is gone.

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
  ('00000000-0000-0000-0000-000000000ee1', 'coach-field@example.test'),
  ('00000000-0000-0000-0000-000000000ee2', 'viewer-field@example.test');
create table tests.field_ids (key text primary key, id uuid);
grant select, insert on tests.field_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ee1'', false);'
\set as_viewer 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ee2'', false);'

:as_coach
insert into tests.field_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.field_ids where key = 'org'), 'U13', '2026/27') returning id)
  insert into tests.field_ids select 'team', id from t;
with p as (insert into public.players (team_id, last_name) values ((select id from tests.field_ids where key = 'team'), 'Uno') returning id)
  insert into tests.field_ids select 'p1', id from p;
with p as (insert into public.players (team_id, last_name) values ((select id from tests.field_ids where key = 'team'), 'Due') returning id)
  insert into tests.field_ids select 'p2', id from p;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values ((select id from tests.field_ids where key = 'team'), 'training', '2026-11-24 18:00+01', 90) returning id)
  insert into tests.field_ids select 'ev', id from e;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.field_ids where key = 'org'), (select id from tests.field_ids where key = 'team'), '00000000-0000-0000-0000-000000000ee2', 'viewer');
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.field_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
insert into public.sessions (event_id, doc) values ((select id from tests.field_ids where key = 'ev'),
  '{"schema": "session/3", "groups": [{"id": "main", "name": "Principale", "kind": "main", "playerIds": "rest", "items": [{"id": "e1", "name": "Rondo", "minutes": 15}]}, {"id": "rec", "name": "Recupero", "kind": "recovery", "playerIds": [], "items": []}]}');

create temp table r as select public.apply_field_ops(jsonb_build_array(
  jsonb_build_object('opId', '10000000-0000-4000-8000-000000000001', 'deviceId', 'tel', 'clientAt', '2025-11-24T18:05:00+01', 'kind', 'attendance',
    'payload', jsonb_build_object('eventId', (select id from tests.field_ids where key = 'ev'), 'playerId', (select id from tests.field_ids where key = 'p1'), 'status', 'late', 'lateMin', 10)),
  jsonb_build_object('opId', '10000000-0000-4000-8000-000000000002', 'deviceId', 'tel', 'clientAt', '2025-11-24T19:30:00+01', 'kind', 'rpe',
    'payload', jsonb_build_object('eventId', (select id from tests.field_ids where key = 'ev'), 'playerId', (select id from tests.field_ids where key = 'p1'), 'rpe', 7)),
  jsonb_build_object('opId', '10000000-0000-4000-8000-000000000003', 'deviceId', 'tel', 'clientAt', '2025-11-24T19:30:00+01', 'kind', 'rpe',
    'payload', jsonb_build_object('eventId', (select id from tests.field_ids where key = 'ev'), 'playerId', (select id from tests.field_ids where key = 'p2'), 'rpe', 7)),
  jsonb_build_object('opId', '10000000-0000-4000-8000-000000000004', 'deviceId', 'tel', 'clientAt', '2025-11-24T18:20:00+01', 'kind', 'timer',
    'payload', jsonb_build_object('eventId', (select id from tests.field_ids where key = 'ev'), 'itemId', 'e1', 'groupId', 'main', 'seconds', 1080)),
  jsonb_build_object('opId', '10000000-0000-4000-8000-000000000005', 'deviceId', 'tel', 'clientAt', '2025-11-24T18:10:00+01', 'kind', 'group_move',
    'payload', jsonb_build_object('eventId', (select id from tests.field_ids where key = 'ev'), 'playerId', (select id from tests.field_ids where key = 'p2'), 'groupId', 'rec')),
  jsonb_build_object('opId', '10000000-0000-4000-8000-000000000006', 'deviceId', 'tel', 'clientAt', '2025-11-24T19:40:00+01', 'kind', 'note',
    'payload', jsonb_build_object('eventId', (select id from tests.field_ids where key = 'ev'), 'text', 'Campo pesante'))
)) as out;
select tests.ok('azioni del campo applicate, RPE rifiutato per chi non era presente',
  (select string_agg(x ->> 'result', ',' order by x ->> 'opId') from r, jsonb_array_elements(r.out) x)
  = 'applied,applied,rejected,applied,applied,applied');
select tests.ok('presenza con ritardo e RPE salvati',
  (select status = 'late' and late_min = 10 and rpe = 7 from public.attendance where player_id = (select id from tests.field_ids where key = 'p1')));
select tests.ok('timer dell''esercizio salvato', (select actual_seconds from public.session_timers) = 1080);
select tests.ok('giocatore spostato nel gruppo di recupero e nota salvata',
  (select doc -> 'groups' -> 1 -> 'playerIds' = jsonb_build_array((select id from tests.field_ids where key = 'p2')::text) and doc ->> 'notes' = 'Campo pesante'
   from public.sessions));
select tests.ok('reinviare la stessa azione non cambia nulla (duplicate)',
  (select public.apply_field_ops(jsonb_build_array(jsonb_build_object('opId', '10000000-0000-4000-8000-000000000001', 'deviceId', 'tel',
    'clientAt', '2025-11-24T18:05:00+01', 'kind', 'attendance', 'payload', jsonb_build_object('eventId', (select id from tests.field_ids where key = 'ev'),
    'playerId', (select id from tests.field_ids where key = 'p1'), 'status', 'absent')))) -> 0 ->> 'result') = 'duplicate');
select public.apply_field_ops(jsonb_build_array(jsonb_build_object('opId', '10000000-0000-4000-8000-000000000007', 'deviceId', 'ipad',
  'clientAt', '2025-11-24T18:01:00+01', 'kind', 'attendance', 'payload', jsonb_build_object('eventId', (select id from tests.field_ids where key = 'ev'),
  'playerId', (select id from tests.field_ids where key = 'p1'), 'status', 'absent'))));
select tests.ok('un''azione più vecchia di un altro dispositivo non sovrascrive la più recente',
  (select status from public.attendance where player_id = (select id from tests.field_ids where key = 'p1')) = 'late');
select tests.ok('spostare in un gruppo che non c''è più viene rifiutato con il motivo',
  (select public.apply_field_ops(jsonb_build_array(jsonb_build_object('opId', '10000000-0000-4000-8000-000000000008', 'deviceId', 'tel',
    'clientAt', '2025-11-24T18:30:00+01', 'kind', 'group_move', 'payload', jsonb_build_object('eventId', (select id from tests.field_ids where key = 'ev'),
    'playerId', (select id from tests.field_ids where key = 'p1'), 'groupId', 'gk')))) -> 0 ->> 'reason') = 'gruppo non più nella seduta');
:as_viewer
select tests.ok('chi osserva non applica azioni del campo',
  (select public.apply_field_ops(jsonb_build_array(jsonb_build_object('opId', '10000000-0000-4000-8000-000000000009', 'deviceId', 'x',
    'clientAt', '2025-11-24T18:30:00+01', 'kind', 'note', 'payload', jsonb_build_object('eventId', (select id from tests.field_ids where key = 'ev'), 'text', 'x')))) -> 0 ->> 'reason') = 'permessi insufficienti');
select tests.expect_error('nessuno scrive direttamente nella coda',
  $q$insert into public.client_ops (op_id, org_id, user_id, device_id, kind, payload, client_at, result) values (gen_random_uuid(), (select id from tests.field_ids where key = 'org'), auth.uid(), 'x', 'note', '{}', now(), 'applied')$q$,
  'permission denied');
reset role;
-- Leave nothing behind for the tests that count all rows.
delete from public.teams where id = (select id from tests.field_ids where key = 'team');
