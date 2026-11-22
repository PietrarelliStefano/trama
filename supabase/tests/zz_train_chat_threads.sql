-- Saved conversations of the assistant (one row per conversation): the person's own, at most 30 per team.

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
  ('00000000-0000-0000-0000-000000000e81', 'coach-thread@example.test'),
  ('00000000-0000-0000-0000-000000000e82', 'staff-thread@example.test'),
  ('00000000-0000-0000-0000-000000000e83', 'player-thread@example.test');
create table tests.thread_ids (key text primary key, id uuid);
grant select, insert on tests.thread_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000e81'', false);'
\set as_staff 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000e82'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000e83'', false);'

:as_coach
insert into tests.thread_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.thread_ids where key = 'org'), 'U15', '2026/27') returning id)
  insert into tests.thread_ids select 'team', id from t;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.thread_ids where key = 'org'), (select id from tests.thread_ids where key = 'team'), '00000000-0000-0000-0000-000000000e82', 'staff'),
  ((select id from tests.thread_ids where key = 'org'), (select id from tests.thread_ids where key = 'team'), '00000000-0000-0000-0000-000000000e83', 'player');
insert into public.train_chat_threads (team_id, title, messages) values
  ((select id from tests.thread_ids where key = 'team'), 'Carico?', '[{"role":"user","content":"Carico?"}]'),
  ((select id from tests.thread_ids where key = 'team'), 'Rientri', '[{"role":"user","content":"Rientri"}]');
select tests.ok('l''allenatore salva più conversazioni', (select count(*) from public.train_chat_threads) = 2);
select tests.expect_error('la conversazione è un elenco',
  $q$update public.train_chat_threads set messages = '{}'$q$, 'check');
insert into public.train_chat_threads (team_id, title)
  select (select id from tests.thread_ids where key = 'team'), 'n' || g from generate_series(1, 35) g;
select tests.ok('restano le 30 più recenti', (select count(*) from public.train_chat_threads) = 30);

:as_staff
select tests.ok('lo staff non vede le conversazioni dell''allenatore', (select count(*) from public.train_chat_threads) = 0);
insert into public.train_chat_threads (team_id, messages) values ((select id from tests.thread_ids where key = 'team'), '[]');
select tests.ok('lo staff ha le sue', (select count(*) from public.train_chat_threads) = 1);
select tests.expect_error('nessuno scrive a nome di un altro',
  $q$insert into public.train_chat_threads (team_id, user_id) values ((select id from tests.thread_ids where key = 'team'), '00000000-0000-0000-0000-000000000e81')$q$,
  'row-level security');

:as_player
select tests.expect_error('il giocatore non usa l''assistente',
  $q$insert into public.train_chat_threads (team_id) values ((select id from tests.thread_ids where key = 'team'))$q$,
  'row-level security');
reset role;
delete from public.orgs where id = (select id from tests.thread_ids where key = 'org');
select tests.ok('eliminare l''organizzazione elimina le conversazioni', (select count(*) from public.train_chat_threads) = 0);
