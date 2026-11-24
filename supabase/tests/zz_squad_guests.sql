-- Extra players of a match (22/11): Squad writes them on a match, not on a training; Train keeps writing any event.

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
  ('00000000-0000-0000-0000-000000000f71', 'coach-mguests@example.test'),
  ('00000000-0000-0000-0000-000000000f72', 'viewer-mguests@example.test');
create table tests.mguest_ids (key text primary key, id uuid);
grant select, insert on tests.mguest_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000f71'', false);'
\set as_viewer 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000f72'', false);'

:as_coach
insert into tests.mguest_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.mguest_ids where key = 'org'), 'U17', '2026/27') returning id)
  insert into tests.mguest_ids select 'team', id from t;
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.mguest_ids where key = 'team'), 'match', '2026-11-28T15:00:00+01') returning id)
  insert into tests.mguest_ids select 'match', id from e;
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.mguest_ids where key = 'team'), 'training', '2026-11-26T18:00:00+01') returning id)
  insert into tests.mguest_ids select 'training', id from e;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.mguest_ids where key = 'org'), (select id from tests.mguest_ids where key = 'team'), '00000000-0000-0000-0000-000000000f72', 'viewer');

reset role;
-- Squad without Train: the free plan has had Train since 24/11/2026, this organisation goes without it.
delete from public.entitlements where org_id = (select id from tests.mguest_ids where key = 'org') and module = 'train';
:as_coach
select tests.expect_error('senza Squad niente aggregati alla partita',
  $q$insert into public.session_guests (event_id, name) values ((select id from tests.mguest_ids where key = 'match'), 'Aggregato')$q$,
  'row-level security');
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.mguest_ids where key = 'org'), 'squad', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
insert into public.session_guests (event_id, name, positions) values ((select id from tests.mguest_ids where key = 'match'), 'Aggregato U16', '{Ala}');
select tests.ok('con Squad l''aggregato alla partita si salva', (select count(*) from public.session_guests) = 1);
select tests.expect_error('con il solo Squad niente ospiti in allenamento',
  $q$insert into public.session_guests (event_id, name) values ((select id from tests.mguest_ids where key = 'training'), 'Ospite')$q$,
  'row-level security');
:as_viewer
select tests.ok('chi osserva vede l''aggregato', (select count(*) from public.session_guests) = 1);
delete from public.session_guests;
:as_coach
select tests.ok('chi osserva non toglie l''aggregato', (select count(*) from public.session_guests) = 1);
reset role;
delete from public.orgs where id = (select id from tests.mguest_ids where key = 'org');
select tests.ok('eliminare l''organizzazione elimina gli aggregati', (select count(*) from public.session_guests where name = 'Aggregato U16') = 0);
