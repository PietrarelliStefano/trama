-- The assistant's conversation (parity with TrainMind): only its user reads and writes it, while on the staff.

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
  ('00000000-0000-0000-0000-000000000d81', 'coach-chat@example.test'),
  ('00000000-0000-0000-0000-000000000d82', 'staff-chat@example.test'),
  ('00000000-0000-0000-0000-000000000d83', 'player-chat@example.test');
create table tests.chat_ids (key text primary key, id uuid);
grant select, insert on tests.chat_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000d81'', false);'
\set as_staff 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000d82'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000d83'', false);'

:as_coach
insert into tests.chat_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.chat_ids where key = 'org'), 'U15', '2026/27') returning id)
  insert into tests.chat_ids select 'team', id from t;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.chat_ids where key = 'org'), (select id from tests.chat_ids where key = 'team'), '00000000-0000-0000-0000-000000000d82', 'staff'),
  ((select id from tests.chat_ids where key = 'org'), (select id from tests.chat_ids where key = 'team'), '00000000-0000-0000-0000-000000000d83', 'player');
insert into public.train_chats (team_id, messages) values ((select id from tests.chat_ids where key = 'team'), '[{"role":"user","content":"Carico?"}]');
select tests.ok('l''allenatore salva la sua conversazione', (select count(*) from public.train_chats) = 1);
select tests.expect_error('la conversazione è un elenco',
  $q$update public.train_chats set messages = '{}'$q$, 'check');

:as_staff
select tests.ok('lo staff non vede la conversazione dell''allenatore', (select count(*) from public.train_chats) = 0);
insert into public.train_chats (team_id, messages) values ((select id from tests.chat_ids where key = 'team'), '[]');
select tests.ok('lo staff ha la sua', (select count(*) from public.train_chats) = 1);
select tests.expect_error('nessuno scrive a nome di un altro',
  $q$insert into public.train_chats (team_id, user_id) values ((select id from tests.chat_ids where key = 'team'), '00000000-0000-0000-0000-000000000d81')$q$,
  'row-level security|duplicate');

:as_player
select tests.expect_error('il giocatore non usa l''assistente',
  $q$insert into public.train_chats (team_id) values ((select id from tests.chat_ids where key = 'team'))$q$,
  'row-level security');
reset role;
delete from public.orgs where id = (select id from tests.chat_ids where key = 'org');
select tests.ok('eliminare l''organizzazione elimina le conversazioni', (select count(*) from public.train_chats) = 0);
