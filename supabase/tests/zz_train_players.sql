-- Train F9 and F4: quick ratings (never visible to the player) and evaluations (visible to the player only
-- when shared), written with `train`, scores checked. Runs after the others.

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
  ('00000000-0000-0000-0000-000000000dd1', 'coach-eval@example.test'),
  ('00000000-0000-0000-0000-000000000dd2', 'player-eval@example.test');
create table tests.eval_ids (key text primary key, id uuid);
grant select, insert on tests.eval_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000dd1'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000dd2'', false);'

:as_coach
insert into tests.eval_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.eval_ids where key = 'org'), 'U14', '2026/27') returning id)
  insert into tests.eval_ids select 'team', id from t;
with p as (insert into public.players (team_id, last_name, user_id) values ((select id from tests.eval_ids where key = 'team'), 'Uno', '00000000-0000-0000-0000-000000000dd2') returning id)
  insert into tests.eval_ids select 'p1', id from p;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.eval_ids where key = 'org'), (select id from tests.eval_ids where key = 'team'), '00000000-0000-0000-0000-000000000dd2', 'player');
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.eval_ids where key = 'team'), 'training', '2026-11-24 18:00+01') returning id)
  insert into tests.eval_ids select 'training', id from e;
reset role;
insert into private.org_features (org_id, feature, enabled_by) values ((select id from tests.eval_ids where key = 'org'), 'players', 'test');
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.eval_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
with r as (insert into public.session_ratings (event_id, player_id, value) values
  ((select id from tests.eval_ids where key = 'training'), (select id from tests.eval_ids where key = 'p1'), 3) returning rater)
  select tests.ok('voto rapido salvato a nome di chi vota', (select rater from r) = '00000000-0000-0000-0000-000000000dd1');
select tests.expect_error('voto da 1 a 3',
  $q$update public.session_ratings set value = 4$q$, 'check');
with t as (insert into public.evaluation_templates (org_id, name, criteria) values ((select id from tests.eval_ids where key = 'org'), 'Scheda', '[{"id": "pass", "label": "Passaggio", "group": "technical"}]') returning id)
  insert into tests.eval_ids select 'tpl', id from t;
insert into public.evaluations (player_id, template_id, template_snapshot, evaluated_on, scores)
  values ((select id from tests.eval_ids where key = 'p1'), (select id from tests.eval_ids where key = 'tpl'), '[]', '2026-11-20', '{"pass": 4}');
select tests.expect_error('voti della valutazione da 1 a 5',
  $q$insert into public.evaluations (player_id, template_snapshot, evaluated_on, scores) values ((select id from tests.eval_ids where key = 'p1'), '[]', '2026-11-20', '{"pass": 7}')$q$,
  'da 1 a 5');
:as_player
select tests.ok('il giocatore non vede i voti rapidi né la valutazione non condivisa',
  (select count(*) from public.session_ratings) + (select count(*) from public.evaluations) = 0);
:as_coach
update public.evaluations set shared_with_player = true;
:as_player
select tests.ok('il giocatore vede la valutazione condivisa', (select count(*) from public.evaluations) = 1);
