-- Train F5, links: created by staff with train, read by anyone with the slug only with publishable fields
-- (no notes, teams, names), one group when the link is for a group, nothing once revoked or expired.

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
  ('00000000-0000-0000-0000-000000000ff1', 'coach-share@example.test'),
  ('00000000-0000-0000-0000-000000000ff2', 'other-share@example.test');
create table tests.share_ids (key text primary key, id uuid, txt text);
grant select, insert, update on tests.share_ids to authenticated, anon;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ff1'', false);'
\set as_other 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ff2'', false);'
\set as_anon 'reset role; set role anon; select set_config(''request.jwt.claim.sub'', '''', false);'

:as_coach
insert into tests.share_ids (key, id) values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.share_ids where key = 'org'), 'U12', '2026/27') returning id)
  insert into tests.share_ids (key, id) select 'team', id from t;
with p as (insert into public.players (team_id, last_name) values ((select id from tests.share_ids where key = 'team'), 'Riservato') returning id)
  insert into tests.share_ids (key, id) select 'p1', id from p;
with e as (insert into public.events (team_id, kind, starts_at, duration_min, location) values ((select id from tests.share_ids where key = 'team'), 'training', '2026-11-24 18:00+01', 90, 'Campo B') returning id)
  insert into tests.share_ids (key, id) select 'ev', id from e;
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.share_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
insert into public.sessions (event_id, focus, planned_rpe, doc) values ((select id from tests.share_ids where key = 'ev'), 'Pressione', 7,
  jsonb_build_object('schema', 'session/3', 'notes', 'nota dello staff riservata', 'teams', jsonb_build_array(jsonb_build_object('ids', jsonb_build_array((select id from tests.share_ids where key = 'p1')))),
    'groups', jsonb_build_array(
      jsonb_build_object('id', 'main', 'name', 'Principale', 'kind', 'main', 'playerIds', 'rest', 'items', jsonb_build_array(jsonb_build_object('id', 'e1', 'name', 'Rondo', 'minutes', 15))),
      jsonb_build_object('id', 'rec', 'name', 'Recupero', 'kind', 'recovery', 'playerIds', jsonb_build_array((select id from tests.share_ids where key = 'p1')), 'items', jsonb_build_array(jsonb_build_object('id', 'e2', 'name', 'Bici', 'minutes', 20))))));
insert into public.attendance (event_id, player_id, status, rpe) values ((select id from tests.share_ids where key = 'ev'), (select id from tests.share_ids where key = 'p1'), 'present', 6);
update tests.share_ids set txt = public.create_share('session', (select id from tests.share_ids where key = 'ev'), 'rec') where key = 'ev';
insert into tests.share_ids (key, txt) values ('week', public.create_share('week', (select id from tests.share_ids where key = 'team'), '2026-11-23'));

:as_anon
select tests.ok('chiunque con il link vede la seduta del gruppo: orario, luogo, esercizi',
  (select (s ->> 'location') = 'Campo B' and jsonb_array_length(s -> 'groups') = 1 and s -> 'groups' -> 0 ->> 'name' = 'Recupero'
   from (select public.get_shared((select txt from tests.share_ids where key = 'ev')) s) x));
select tests.ok('nel link niente note dello staff, squadre né nomi',
  (select position('riservat' in lower(public.get_shared((select txt from tests.share_ids where key = 'ev'))::text)) = 0));
select tests.ok('settimana per il DS: presenze come numeri e RPE senza nomi',
  (select (s -> 'events' -> 0 ->> 'present') = '1' and position('Riservato' in s::text) = 0
   from (select public.get_shared((select txt from tests.share_ids where key = 'week')) s) x));
select tests.expect_error('chi non è dello staff non crea link',
  $q$select public.create_share('week', (select id from tests.share_ids where key = 'team'), '2026-11-23')$q$, 'accesso richiesto|permission denied');
:as_other
select tests.expect_error('un estraneo non crea link sulla squadra',
  $q$select public.create_share('week', (select id from tests.share_ids where key = 'team'), '2026-11-23')$q$, 'permessi');
:as_coach
select public.revoke_share((select txt from tests.share_ids where key = 'ev'));
:as_anon
select tests.ok('link revocato: non mostra più nulla', public.get_shared((select txt from tests.share_ids where key = 'ev')) is null);
reset role;
update public.share_links set expires_at = now() - interval '1 day' where kind = 'week';
:as_anon
select tests.ok('link scaduto: non mostra più nulla', public.get_shared((select txt from tests.share_ids where key = 'week')) is null);
reset role;
delete from public.teams where id = (select id from tests.share_ids where key = 'team');
