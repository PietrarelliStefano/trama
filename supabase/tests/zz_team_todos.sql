-- «Da fare» you can manage: the staff writes, viewers read, players never; one kind per row, one row per key.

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
  ('00000000-0000-0000-0000-0000000c0e01', 'coach-todo@example.test'),
  ('00000000-0000-0000-0000-0000000c0e02', 'viewer-todo@example.test'),
  ('00000000-0000-0000-0000-0000000c0e03', 'player-todo@example.test'),
  ('00000000-0000-0000-0000-0000000c0e04', 'other-todo@example.test');
create table tests.todo_ids (key text primary key, id uuid);
grant select, insert on tests.todo_ids to authenticated;
\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c0e01'', false);'
\set as_viewer 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c0e02'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c0e03'', false);'
\set as_other 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c0e04'', false);'

:as_coach
insert into tests.todo_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.todo_ids where key = 'org'), 'U15', '2026/27') returning id)
  insert into tests.todo_ids select 'team', id from t;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.todo_ids where key = 'org'), (select id from tests.todo_ids where key = 'team'), '00000000-0000-0000-0000-0000000c0e02', 'viewer'),
  ((select id from tests.todo_ids where key = 'org'), (select id from tests.todo_ids where key = 'team'), '00000000-0000-0000-0000-0000000c0e03', 'player');

insert into public.team_todos (team_id, text, due)
values ((select id from tests.todo_ids where key = 'team'), 'Chiamare il magazziniere', '2026-11-25');
insert into public.team_todos (team_id, key, snoozed_until)
values ((select id from tests.todo_ids where key = 'team'), 'result:00000000-0000-0000-0000-000000000001', '2026-11-25');
select tests.ok('l''allenatore scrive un compito e rimanda una voce', (select count(*) from public.team_todos) = 2);
insert into public.team_todos (team_id, key, done_at)
values ((select id from tests.todo_ids where key = 'team'), 'result:00000000-0000-0000-0000-000000000001', now())
on conflict (team_id, key) do update set done_at = excluded.done_at, snoozed_until = null;
select tests.ok('la stessa voce resta una riga sola',
  (select count(*) from public.team_todos where key is not null) = 1
  and (select done_at is not null and snoozed_until is null from public.team_todos where key is not null));
select tests.expect_error('un compito ha un testo oppure una chiave, non tutti e due',
  $q$insert into public.team_todos (team_id, key, text) values ((select id from tests.todo_ids where key = 'team'), 'plan:x', 'X')$q$,
  'check');
select tests.expect_error('niente righe vuote',
  $q$insert into public.team_todos (team_id) values ((select id from tests.todo_ids where key = 'team'))$q$, 'check');
select tests.expect_error('testo vuoto rifiutato',
  $q$insert into public.team_todos (team_id, text) values ((select id from tests.todo_ids where key = 'team'), '   ')$q$, 'check');
select tests.expect_error('chiave fuori formato rifiutata',
  $q$insert into public.team_todos (team_id, key) values ((select id from tests.todo_ids where key = 'team'), 'Result: x y')$q$, 'check');

:as_viewer
select tests.ok('l''osservatore vede i compiti', (select count(*) from public.team_todos) = 2);
select tests.expect_error('l''osservatore non li scrive',
  $q$insert into public.team_todos (team_id, text) values ((select id from tests.todo_ids where key = 'team'), 'X')$q$,
  'row-level security');
update public.team_todos set done_at = now();
select tests.ok('l''osservatore non li spunta', (select count(*) from public.team_todos where done_at is not null) = 1);

:as_player
select tests.ok('il giocatore non vede i compiti', (select count(*) from public.team_todos) = 0);
:as_other
select tests.ok('chi non è della squadra non vede i compiti', (select count(*) from public.team_todos) = 0);
select tests.expect_error('chi non è della squadra non scrive',
  $q$insert into public.team_todos (team_id, text) values ((select id from tests.todo_ids where key = 'team'), 'X')$q$,
  'row-level security');

reset role;
delete from public.orgs where id = (select id from tests.todo_ids where key = 'org');
select tests.ok('eliminare l''organizzazione elimina i compiti', (select count(*) from public.team_todos) = 0);
