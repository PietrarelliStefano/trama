-- Train F1: game model, season and cycles. Staff writes with `train`, viewer reads, player sees nothing;
-- cycles inside the season and without overlaps; at most 6 highlighted principles. Runs after the others.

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
  ('00000000-0000-0000-0000-000000000ae1', 'coach-season@example.test'),
  ('00000000-0000-0000-0000-000000000ae2', 'viewer-season@example.test'),
  ('00000000-0000-0000-0000-000000000ae3', 'player-season@example.test');
create table tests.season_ids (key text primary key, id uuid);
grant select, insert on tests.season_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ae1'', false);'
\set as_viewer 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ae2'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ae3'', false);'

:as_coach
insert into tests.season_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.season_ids where key = 'org'), 'U16', '2026/27') returning id)
  insert into tests.season_ids select 'team', id from t;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.season_ids where key = 'org'), (select id from tests.season_ids where key = 'team'), '00000000-0000-0000-0000-000000000ae2', 'viewer'),
  ((select id from tests.season_ids where key = 'org'), (select id from tests.season_ids where key = 'team'), '00000000-0000-0000-0000-000000000ae3', 'player');

reset role;
-- An organisation without Train (the free plan has had it since 24/11/2026): what needs Train is refused.
delete from public.entitlements where org_id = (select id from tests.season_ids where key = 'org') and module = 'train';
:as_coach
select tests.expect_error('senza Train il modello di gioco non si scrive',
  $q$insert into public.principles (org_id, phase, name) values ((select id from tests.season_ids where key = 'org'), 'possession', 'Costruzione')$q$,
  'row-level security');
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.season_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
with p as (insert into public.principles (org_id, phase, name) values ((select id from tests.season_ids where key = 'org'), 'possession', 'Costruzione dal basso') returning id)
  insert into tests.season_ids select 'p1', id from p;
with p as (insert into public.principles (org_id, phase, name, parent_id) values ((select id from tests.season_ids where key = 'org'), 'possession', 'Terzo uomo', (select id from tests.season_ids where key = 'p1')) returning id)
  insert into tests.season_ids select 'p1a', id from p;
select tests.ok('principi e sotto-principi creati (restituiti come fa l''app)', (select count(*) from tests.season_ids where key in ('p1', 'p1a')) = 2);
select tests.expect_error('un solo livello di sotto-principi',
  $q$insert into public.principles (org_id, phase, name, parent_id) values ((select id from tests.season_ids where key = 'org'), 'possession', 'X', (select id from tests.season_ids where key = 'p1a'))$q$,
  'sotto-principi');
select tests.expect_error('il sotto-principio sta nella fase del principio',
  $q$insert into public.principles (org_id, phase, name, parent_id) values ((select id from tests.season_ids where key = 'org'), 'set_pieces', 'X', (select id from tests.season_ids where key = 'p1'))$q$,
  'stessa fase');

with s as (insert into public.seasons (team_id, name, starts_on, ends_on) values ((select id from tests.season_ids where key = 'team'), '2026/27', '2026-07-01', '2027-06-30') returning id)
  insert into tests.season_ids select 'season', id from s;
select tests.expect_error('le stagioni della squadra non si sovrappongono',
  $q$insert into public.seasons (team_id, name, starts_on, ends_on) values ((select id from tests.season_ids where key = 'team'), 'Doppia', '2027-06-01', '2028-06-30')$q$,
  'sovrappone');
with c as (insert into public.cycles (season_id, name, starts_on, ends_on) values ((select id from tests.season_ids where key = 'season'), 'Ciclo 1', '2026-11-02', '2026-11-29') returning id)
  insert into tests.season_ids select 'cycle', id from c;
select tests.expect_error('i cicli non si sovrappongono',
  $q$insert into public.cycles (season_id, name, starts_on, ends_on) values ((select id from tests.season_ids where key = 'season'), 'Ciclo 2', '2026-11-23', '2026-12-20')$q$,
  'sovrappone');
select tests.expect_error('il ciclo sta dentro la stagione',
  $q$insert into public.cycles (season_id, name, starts_on, ends_on) values ((select id from tests.season_ids where key = 'season'), 'Fuori', '2027-06-20', '2027-07-20')$q$,
  'dentro la stagione');
insert into public.cycle_principles (cycle_id, principle_id, weight) values ((select id from tests.season_ids where key = 'cycle'), (select id from tests.season_ids where key = 'p1'), 3);
select tests.expect_error('peso da 1 a 3',
  $q$insert into public.cycle_principles (cycle_id, principle_id, weight) values ((select id from tests.season_ids where key = 'cycle'), (select id from tests.season_ids where key = 'p1a'), 4)$q$,
  'check');
do $$
begin
  for i in 1..5 loop
    insert into public.principles (org_id, phase, name) values ((select id from tests.season_ids where key = 'org'), 'non_possession', 'Extra ' || i);
  end loop;
  insert into public.cycle_principles (cycle_id, principle_id)
    select (select id from tests.season_ids where key = 'cycle'), id from public.principles where name like 'Extra %';
end $$;
select tests.expect_error('al massimo 6 principi in evidenza',
  $q$insert into public.cycle_principles (cycle_id, principle_id) values ((select id from tests.season_ids where key = 'cycle'), (select id from tests.season_ids where key = 'p1a'))$q$,
  'al massimo 6');

:as_viewer
select tests.ok('chi osserva legge stagione, cicli e principi',
  (select count(*) from public.cycles) = 1 and (select count(*) from public.principles) = 7 and (select count(*) from public.cycle_principles) = 6);
update public.cycles set name = 'Cambiato';
:as_player
select tests.ok('il giocatore non vede la programmazione', (select count(*) from public.seasons) + (select count(*) from public.cycles) = 0);
:as_coach
select tests.ok('chi osserva non ha cambiato il ciclo', (select name from public.cycles) = 'Ciclo 1');
delete from public.seasons;
select tests.ok('eliminare la stagione elimina cicli e principi in evidenza', (select count(*) from public.cycle_principles) = 0);
