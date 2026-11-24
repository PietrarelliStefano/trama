-- Guests of a session and the league table (parity with TrainMind): staff writes, viewer reads, player nothing.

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
  ('00000000-0000-0000-0000-000000000d91', 'coach-guests@example.test'),
  ('00000000-0000-0000-0000-000000000d92', 'viewer-guests@example.test'),
  ('00000000-0000-0000-0000-000000000d93', 'player-guests@example.test');
create table tests.guest_ids (key text primary key, id uuid);
grant select, insert on tests.guest_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000d91'', false);'
\set as_viewer 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000d92'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000d93'', false);'

:as_coach
insert into tests.guest_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.guest_ids where key = 'org'), 'U18', '2026/27') returning id)
  insert into tests.guest_ids select 'team', id from t;
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.guest_ids where key = 'team'), 'training', '2026-11-24T18:00:00+01') returning id)
  insert into tests.guest_ids select 'event', id from e;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.guest_ids where key = 'org'), (select id from tests.guest_ids where key = 'team'), '00000000-0000-0000-0000-000000000d92', 'viewer'),
  ((select id from tests.guest_ids where key = 'org'), (select id from tests.guest_ids where key = 'team'), '00000000-0000-0000-0000-000000000d93', 'player');

reset role;
-- An organisation without Train (the free plan has had it since 24/11/2026): what needs Train is refused.
delete from public.entitlements where org_id = (select id from tests.guest_ids where key = 'org') and module = 'train';
:as_coach
select tests.expect_error('senza Train niente ospiti',
  $q$insert into public.session_guests (event_id, name) values ((select id from tests.guest_ids where key = 'event'), 'Ospite')$q$,
  'row-level security');
select tests.expect_error('senza Squad né Train niente classifica',
  $q$insert into public.standings (team_id, data) values ((select id from tests.guest_ids where key = 'team'), '{}')$q$,
  'row-level security');
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.guest_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
insert into public.session_guests (event_id, name, positions) values ((select id from tests.guest_ids where key = 'event'), 'Ospite U17', '{Terzino destro}');
insert into public.standings (team_id, data) values ((select id from tests.guest_ids where key = 'team'), '{"rows":[]}');
select tests.ok('ospite e classifica salvati', (select count(*) from public.session_guests) + (select count(*) from public.standings) = 2);
select tests.expect_error('il nome dell''ospite serve',
  $q$insert into public.session_guests (event_id, name) values ((select id from tests.guest_ids where key = 'event'), '')$q$, 'check');

:as_viewer
select tests.ok('chi osserva vede ospiti e classifica', (select count(*) from public.session_guests) + (select count(*) from public.standings) = 2);
delete from public.session_guests;
:as_player
select tests.ok('il giocatore non vede ospiti né classifica', (select count(*) from public.session_guests) + (select count(*) from public.standings) = 0);
:as_coach
select tests.ok('chi osserva non ha tolto l''ospite', (select count(*) from public.session_guests) = 1);
reset role;
delete from public.orgs where id = (select id from tests.guest_ids where key = 'org');
select tests.ok('eliminare l''organizzazione elimina ospiti e classifica', (select count(*) from public.session_guests) + (select count(*) from public.standings) = 0);
