-- Trama Train sessions: staff writes only with the `train` right (expired = read only), the viewer reads,
-- the player does not see the content; writes as the client does (RETURNING). Runs after the others.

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
  ('00000000-0000-0000-0000-0000000000b9', 'coach-train@example.test'),
  ('00000000-0000-0000-0000-0000000000ba', 'viewer-train@example.test'),
  ('00000000-0000-0000-0000-0000000000bb', 'player-train@example.test');
create table tests.train_ids (key text primary key, id uuid);
grant select, insert on tests.train_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000b9'', false);'
\set as_viewer 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000ba'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000bb'', false);'

:as_coach
insert into tests.train_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.train_ids where key = 'org'), 'U19', '2026/27') returning id)
  insert into tests.train_ids select 'team', id from t;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values ((select id from tests.train_ids where key = 'team'), 'training', '2026-11-24 18:00+01', 90) returning id)
  insert into tests.train_ids select 'training', id from e;
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.train_ids where key = 'team'), 'match', '2026-11-29 15:00+01') returning id)
  insert into tests.train_ids select 'match', id from e;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.train_ids where key = 'org'), (select id from tests.train_ids where key = 'team'), '00000000-0000-0000-0000-0000000000ba', 'viewer'),
  ((select id from tests.train_ids where key = 'org'), (select id from tests.train_ids where key = 'team'), '00000000-0000-0000-0000-0000000000bb', 'player');

reset role;
-- An organisation without Train (the free plan has had it since 24/11/2026): what needs Train is refused.
delete from public.entitlements where org_id = (select id from tests.train_ids where key = 'org') and module = 'train';
:as_coach
select tests.expect_error('senza il diritto train la seduta non si scrive (solo board: free)',
  $q$insert into public.sessions (event_id, md, planned_rpe) values ((select id from tests.train_ids where key = 'training'), 'MD-3', 8)$q$,
  'row-level security');

reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.train_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;

:as_coach
with s as (
  insert into public.sessions (event_id, md, planned_rpe, focus, doc)
  values ((select id from tests.train_ids where key = 'training'), 'MD-3', 8, 'Durata', '{"schema": "session/1", "items": []}')
  returning event_id
) select tests.ok('con il diritto train lo staff crea la seduta (restituita come fa l''app)', (select count(*) from s) = 1);
select tests.expect_error('il documento della seduta è versionato',
  $q$update public.sessions set doc = '{"items": []}' where event_id = (select id from tests.train_ids where key = 'training')$q$,
  'sessions_doc_schema');
select tests.expect_error('una seduta va su un allenamento, non su una partita',
  $q$insert into public.sessions (event_id, md) values ((select id from tests.train_ids where key = 'match'), 'MD')$q$,
  'allenamento');

:as_viewer
select tests.ok('chi osserva legge la seduta', (select count(*) from public.sessions) = 1);
update public.sessions set planned_rpe = 2;
:as_player
select tests.ok('il giocatore non vede il contenuto delle sedute', (select count(*) from public.sessions) = 0);

reset role;
update public.entitlements set status = 'expired' where org_id = (select id from tests.train_ids where key = 'org') and module = 'train';
:as_coach
select tests.ok('a diritto scaduto la seduta si legge ancora, e chi osserva non l''ha cambiata',
  (select planned_rpe from public.sessions) = 8);
update public.sessions set planned_rpe = 3;
select tests.ok('a diritto scaduto la seduta non si modifica (sola lettura)', (select planned_rpe from public.sessions) = 8);
reset role;
delete from public.events where id = (select id from tests.train_ids where key = 'training');
select tests.ok('eliminare l''allenamento elimina la seduta', (select count(*) from public.sessions) = 0);
