-- F3: `season_stats` gives the same numbers as `seasonStats` in `@trama/method` on the same fixture
-- (`packages/method/src/seasonStats.test.ts`: change both together); only the team's staff may call it.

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
  ('00000000-0000-0000-0000-000000000f31', 'coach-stats@example.test'),
  ('00000000-0000-0000-0000-000000000f32', 'other-stats@example.test');
create table tests.stats_ids (key text primary key, id uuid);
grant select, insert on tests.stats_ids to authenticated;
create or replace function tests.sid(k text) returns uuid language sql stable as $$
  select id from tests.stats_ids where key = k
$$;
grant execute on function tests.sid(text) to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000f31'', false);'
\set as_other 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000f32'', false);'

:as_coach
insert into tests.stats_ids values ('org', public.ensure_personal_org());
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values (tests.sid('org'), 'squad', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
with t as (insert into public.teams (org_id, name, season) values (tests.sid('org'), 'U17', '2026/27') returning id)
  insert into tests.stats_ids select 'team', id from t;
with p as (insert into public.players (team_id, last_name) values (tests.sid('team'), 'Uno') returning id)
  insert into tests.stats_ids select 'p1', id from p;
with p as (insert into public.players (team_id, last_name) values (tests.sid('team'), 'Due') returning id)
  insert into tests.stats_ids select 'p2', id from p;
with p as (insert into public.players (team_id, last_name) values (tests.sid('team'), 'Tre') returning id)
  insert into tests.stats_ids select 'p3', id from p;

-- The title carries the fixture's key.
insert into public.events (team_id, kind, starts_at, title, match)
select tests.sid('team'), kind, starts::timestamptz, k, m
from (values
  ('tr0', 'training', '2026-06-15 18:00+02', null::jsonb),
  ('m0', 'match', '2026-06-20 15:00+02', '{"competition":"Campionato","goalsFor":5,"goalsAgainst":0}'),
  ('tr1', 'training', '2026-09-01 18:00+02', null),
  ('m1', 'match', '2026-09-06 15:00+02', '{"competition":"Campionato","goalsFor":2,"goalsAgainst":1}'),
  ('tr2', 'training', '2026-09-08 18:00+02', null),
  ('tr3', 'training', '2026-09-10 18:00+02', null),
  ('m2', 'match', '2026-09-13 15:00+02', '{"competition":"Coppa","goalsFor":0,"goalsAgainst":0}'),
  ('m3', 'match', '2026-09-20 15:00+02', '{"competition":"Campionato ","goalsFor":0,"goalsAgainst":2}'),
  ('m4', 'match', '2026-09-27 15:00+02', '{"competition":"Campionato"}')
) v(k, kind, starts, m);
insert into tests.stats_ids select title, id from public.events where team_id = tests.sid('team');

insert into public.attendance (event_id, player_id, status, minutes)
select tests.sid(e), tests.sid(p), st, mi
from (values
  ('tr0', 'p2', 'present', null::int), ('m0', 'p1', 'present', 90),
  ('tr1', 'p1', 'present', null), ('tr1', 'p2', 'absent', null),
  ('tr2', 'p1', 'late', null), ('tr2', 'p2', 'present', null), ('tr2', 'p3', 'present', null),
  ('m1', 'p1', 'present', 90), ('m1', 'p2', 'present', 30),
  ('m2', 'p1', 'present', 90), ('m2', 'p3', 'present', 45),
  ('m3', 'p1', 'present', 0), ('m3', 'p2', 'present', 90)
) v(e, p, st, mi);
insert into public.callups (event_id, player_id, response)
select tests.sid(e), tests.sid(p), r
from (values
  ('m0', 'p1', 'yes'), ('m1', 'p1', 'yes'), ('m1', 'p2', 'maybe'), ('m1', 'p3', 'no'),
  ('m2', 'p1', 'yes'), ('m2', 'p3', 'yes'), ('m3', 'p1', 'pending'), ('m3', 'p2', 'yes'), ('m4', 'p1', 'yes')
) v(e, p, r);
insert into public.lineups (event_id, doc) values
  (tests.sid('m1'), jsonb_build_object('schema', 'lineup/1', 'system', '1-4-3-3', 'slots', jsonb_build_array(tests.sid('p1'), ''), 'bench', '[]'::jsonb)),
  (tests.sid('m2'), jsonb_build_object('schema', 'lineup/1', 'system', '1-4-3-3', 'slots', jsonb_build_array(tests.sid('p1'), tests.sid('p3')), 'bench', '[]'::jsonb)),
  (tests.sid('m3'), jsonb_build_object('schema', 'lineup/1', 'system', '1-4-3-3', 'slots', jsonb_build_array(tests.sid('p2')), 'bench', '[]'::jsonb));
insert into public.match_players (event_id, player_id, goals, assists, yellow, red)
select tests.sid(e), tests.sid(p), g, a, y, r
from (values
  ('m1', 'p1', 1, 0, 1, false), ('m1', 'p2', 1, 1, 2, false),
  ('m2', 'p3', 0, 0, 1, true), ('m3', 'p2', 0, 1, 0, false)
) v(e, p, g, a, y, r);

reset role;
-- A player row as the TS test writes it: [called, played, starts, minutes, goals, assists, yellow, red],
-- [trainings, present, pct].
create or replace function tests.stats_row(p text, n int[], t int[], pct int) returns jsonb language sql stable as $$
  select jsonb_build_object('playerId', tests.sid(p), 'called', n[1], 'played', n[2], 'starts', n[3], 'minutes', n[4],
    'goals', n[5], 'assists', n[6], 'yellow', n[7], 'red', n[8], 'trainings', t[1], 'present', t[2], 'pct', pct)
$$;
grant execute on function tests.stats_row(text, int[], int[], int) to authenticated;

create table tests.stats_out (k text primary key, v jsonb);
grant select, insert on tests.stats_out to authenticated;
:as_coach
insert into tests.stats_out values
  ('all', public.season_stats(tests.sid('team'), '2026-07-01', '2027-06-30')),
  ('league', public.season_stats(tests.sid('team'), '2026-07-01', '2027-06-30', ' Campionato')),
  ('empty', public.season_stats(tests.sid('team'), '2028-07-01', '2029-06-30'));

select tests.ok('tutte le competizioni: giocatori come in seasonStats.test.ts',
  (select v -> 'players' from tests.stats_out where k = 'all') = jsonb_build_array(
    tests.stats_row('p1', '{4,2,2,180,1,0,1,0}', '{2,2}', 100),
    tests.stats_row('p2', '{2,2,1,120,1,2,2,0}', '{2,1}', 50),
    tests.stats_row('p3', '{1,1,1,45,0,0,1,1}', '{1,1}', 100)));
select tests.ok('tutte le competizioni: squadra come in seasonStats.test.ts',
  (select v -> 'team' from tests.stats_out where k = 'all') = jsonb_build_object(
    'played', 3, 'won', 1, 'drawn', 1, 'lost', 1, 'goalsFor', 2, 'goalsAgainst', 3, 'points', 4, 'noResult', 1,
    'results', jsonb_build_array(
      jsonb_build_object('eventId', tests.sid('m1'), 'date', '2026-09-06', 'goalsFor', 2, 'goalsAgainst', 1, 'total', 3),
      jsonb_build_object('eventId', tests.sid('m2'), 'date', '2026-09-13', 'goalsFor', 0, 'goalsAgainst', 0, 'total', 4),
      jsonb_build_object('eventId', tests.sid('m3'), 'date', '2026-09-20', 'goalsFor', 0, 'goalsAgainst', 2, 'total', 4))));
select tests.ok('una competizione: giocatori come in seasonStats.test.ts',
  (select v -> 'players' from tests.stats_out where k = 'league') = jsonb_build_array(
    tests.stats_row('p1', '{3,1,1,90,1,0,1,0}', '{2,2}', 100),
    tests.stats_row('p2', '{2,2,1,120,1,2,2,0}', '{2,1}', 50),
    tests.stats_row('p3', '{0,0,0,0,0,0,0,0}', '{1,1}', 100)));
select tests.ok('una competizione: squadra come in seasonStats.test.ts',
  (select (v -> 'team') - 'results'::text from tests.stats_out where k = 'league') = jsonb_build_object(
    'played', 2, 'won', 1, 'drawn', 0, 'lost', 1, 'goalsFor', 2, 'goalsAgainst', 3, 'points', 3, 'noResult', 1)
  and (select jsonb_path_query_array(v, '$.team.results[*].total') from tests.stats_out where k = 'league') = '[3, 3]'::jsonb);
select tests.ok('periodo vuoto: zeri, nessun risultato',
  (select (v #>> '{team,played}')::int = 0 and v #> '{team,results}' = '[]'::jsonb
          and v #> '{players,0,pct}' = 'null'::jsonb and (v #>> '{players,0,called}')::int = 0
   from tests.stats_out where k = 'empty'));

:as_other
select tests.expect_error('chi non è dello staff non vede le statistiche',
  $q$select public.season_stats(tests.sid('team'), '2026-07-01', '2027-06-30')$q$, 'solo lo staff');
reset role;
