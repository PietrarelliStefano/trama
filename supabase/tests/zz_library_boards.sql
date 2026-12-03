-- Public library of the site (docs/PIANO_SITO.md §5): anyone reads what is published, nobody writes the table,
-- only the admin publishes a copy of their own board, without photos or names of players.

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
  ('00000000-0000-0000-0000-0000000011b1', 'admin-libreria@example.test'),
  ('00000000-0000-0000-0000-0000000011b2', 'allenatore-libreria@example.test');
insert into private.admins (user_id) values ('00000000-0000-0000-0000-0000000011b1');
create table tests.libpub_ids (key text primary key, id uuid);
grant select, insert on tests.libpub_ids to authenticated;

\set as_admin 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000011b1'', false);'
\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000011b2'', false);'
\set as_anon 'reset role; set role anon; select set_config(''request.jwt.claim.sub'', '''', false);'

:as_admin
with b as (insert into public.boards (title, doc, schema) values ('Rondo', jsonb_build_object(
    'schema', 'board/3', 'title', 'Rondo della società',
    'entities', jsonb_build_array(
      jsonb_build_object('id', 'a1', 'kind', 'player', 'team', 'A', 'label', '7', 'labelTop', 'Rossi', 'labelBottom', 'Ala',
                         'rosterRef', 'p-1', 'photo', jsonb_build_object('asset', 'f1', 'crop', jsonb_build_object('x', 0, 'y', 0, 'scale', 1))),
      jsonb_build_object('id', 'ball', 'kind', 'ball'))), 'board/3') returning id)
  insert into tests.libpub_ids select 'board', id from b;

:as_coach
with b as (insert into public.boards (title, doc, schema) values ('Mia', '{"schema":"board/3","entities":[]}', 'board/3') returning id)
  insert into tests.libpub_ids select 'coach_board', id from b;
select tests.expect_error('solo l''amministratore pubblica',
  $q$select public.library_publish((select id from tests.libpub_ids where key = 'coach_board'), 'mia', 'Mia', 'Riassunto', 'possesso')$q$,
  'amministratore');
select tests.expect_error('nessuno scrive la tabella direttamente',
  $q$insert into public.library_boards (slug, title, summary, category, doc, schema) values ('x', 'X', 'X', 'possesso', '{"schema":"board/3"}', 'board/3')$q$,
  'permission denied');

:as_admin
select tests.expect_error('l''amministratore pubblica solo le proprie lavagne',
  $q$select public.library_publish((select id from tests.libpub_ids where key = 'coach_board'), 'mia', 'Mia', 'Riassunto', 'possesso')$q$,
  'inesistente');
select tests.expect_error('categoria fuori dall''elenco',
  $q$select public.library_publish((select id from tests.libpub_ids where key = 'board'), 'rondo-4-contro-2', 'Rondo 4 contro 2', 'Riassunto', 'varie')$q$,
  'check');
select tests.expect_error('slug non leggibile',
  $q$select public.library_publish((select id from tests.libpub_ids where key = 'board'), 'Rondo 4', 'Rondo 4 contro 2', 'Riassunto', 'possesso')$q$,
  'check');
select public.library_publish((select id from tests.libpub_ids where key = 'board'), 'rondo-4-contro-2', 'Rondo 4 contro 2',
  'Possesso a due tocchi in un quadrato di 12 metri.', 'possesso');

-- The copy is taken now: later changes of the author stay in the account.
update public.boards set doc = jsonb_set(doc, '{entities}', '[]') where id = (select id from tests.libpub_ids where key = 'board');

:as_anon
select tests.ok('chi non ha un account legge l''esercizio pubblicato',
  (select count(*) from public.library_boards where slug = 'rondo-4-contro-2') = 1);
select tests.ok('la copia non segue le modifiche dell''autore e tiene numero e titolo pubblico, non nome, foto e giocatore della rosa',
  (select doc -> 'entities' -> 0 from public.library_boards where slug = 'rondo-4-contro-2')
    = '{"id": "a1", "kind": "player", "team": "A", "label": "7"}'::jsonb
  and (select jsonb_array_length(doc -> 'entities') from public.library_boards where slug = 'rondo-4-contro-2') = 2
  and (select doc ->> 'title' from public.library_boards where slug = 'rondo-4-contro-2') = 'Rondo 4 contro 2');
select tests.expect_error('la lavagna d''origine non è leggibile dal pubblico',
  $q$select source_board from public.library_boards$q$, 'permission denied');
select tests.expect_error('chi non ha un account non pubblica',
  $q$select public.library_publish(gen_random_uuid(), 'x', 'X', 'X', 'possesso')$q$, 'permission denied');
select tests.expect_error('chi non ha un account non scrive',
  $q$update public.library_boards set title = 'Vandalo'$q$, 'permission denied');

:as_admin
select public.library_publish((select id from tests.libpub_ids where key = 'board'), 'rondo-4-contro-2', 'Rondo 4 contro 2 a due tocchi',
  'Possesso a due tocchi in un quadrato di 12 metri.', 'possesso');
select public.library_unpublish('rondo-4-contro-2');

:as_coach
select tests.ok('ripubblicare aggiorna la stessa riga; ritirato, non lo legge più nessuno',
  (select count(*) from public.library_boards) = 0);

reset role;
select tests.ok('la riga ritirata resta, aggiornata, per una nuova pubblicazione',
  (select count(*) from public.library_boards where slug = 'rondo-4-contro-2' and published_at is null
     and title = 'Rondo 4 contro 2 a due tocchi') = 1);
delete from public.boards where id = (select id from tests.libpub_ids where key = 'board');
select tests.ok('cancellata la lavagna d''origine, l''esercizio resta senza collegamento',
  (select source_board from public.library_boards where slug = 'rondo-4-contro-2') is null);
