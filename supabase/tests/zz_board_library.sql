-- Boards of the organisation (22/11): the author shares, staff and viewers read, nobody else; the original stays the author's.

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
  ('00000000-0000-0000-0000-000000000f81', 'autore-lib@example.test'),
  ('00000000-0000-0000-0000-000000000f82', 'vice-lib@example.test'),
  ('00000000-0000-0000-0000-000000000f83', 'estraneo-lib@example.test'),
  ('00000000-0000-0000-0000-000000000f84', 'giocatore-lib@example.test');
create table tests.lib_ids (key text primary key, id uuid);
grant select, insert on tests.lib_ids to authenticated;

\set as_author 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000f81'', false);'
\set as_vice 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000f82'', false);'
\set as_stranger 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000f83'', false);'
\set as_player 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000f84'', false);'

:as_author
insert into tests.lib_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.lib_ids where key = 'org'), 'U15', '2026/27') returning id)
  insert into tests.lib_ids select 'team', id from t;
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.lib_ids where key = 'org'), (select id from tests.lib_ids where key = 'team'), '00000000-0000-0000-0000-000000000f82', 'staff'),
  ((select id from tests.lib_ids where key = 'org'), (select id from tests.lib_ids where key = 'team'), '00000000-0000-0000-0000-000000000f84', 'player');
with b as (insert into public.boards (title, doc, schema) values ('Uscita', '{"schema":"board/2"}', 'board/2') returning id)
  insert into tests.lib_ids select 'board', id from b;

:as_vice
select tests.ok('prima di condividerla lo staff non la vede', (select count(*) from public.org_boards((select id from tests.lib_ids where key = 'org'))) = 0);
select tests.expect_error('solo l''autore la mette nella società',
  $q$select public.set_board_org((select id from tests.lib_ids where key = 'board'), (select id from tests.lib_ids where key = 'org'))$q$, 'inesistente');

:as_author
select public.set_board_org((select id from tests.lib_ids where key = 'board'), (select id from tests.lib_ids where key = 'org'));
select tests.ok('l''autore la vede tra quelle della società, come sua', (select mine from public.org_boards((select id from tests.lib_ids where key = 'org'))) is true);

:as_vice
select tests.ok('lo staff la vede e la legge', (select count(*) from public.org_boards((select id from tests.lib_ids where key = 'org'))) = 1
  and (select title from public.get_org_board((select id from tests.lib_ids where key = 'board'))) = 'Uscita');
select tests.ok('ma non nel proprio elenco né la modifica', (select count(*) from public.boards) = 0);
update public.boards set title = 'Rubata';
delete from public.boards;

:as_player
select tests.ok('il giocatore non vede le lavagne della società', (select count(*) from public.org_boards((select id from tests.lib_ids where key = 'org'))) = 0
  and (select count(*) from public.get_org_board((select id from tests.lib_ids where key = 'board'))) = 0);

:as_stranger
select tests.expect_error('non si mette in una società di cui non si fa parte',
  $q$select public.set_board_org((select id from tests.lib_ids where key = 'board'), (select id from tests.lib_ids where key = 'org'))$q$, 'inesistente');
select tests.ok('un estraneo non la vede', (select count(*) from public.get_org_board((select id from tests.lib_ids where key = 'board'))) = 0);

:as_author
select tests.ok('l''originale resta com''era', (select title from public.boards) = 'Uscita');
select public.set_board_org((select id from tests.lib_ids where key = 'board'), null);
:as_vice
select tests.ok('tolta dalla società lo staff non la vede più', (select count(*) from public.org_boards((select id from tests.lib_ids where key = 'org'))) = 0);
reset role;
delete from public.orgs where id = (select id from tests.lib_ids where key = 'org');
