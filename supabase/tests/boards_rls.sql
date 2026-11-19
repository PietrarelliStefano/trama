-- RLS and constraint tests for boards and folders (criterion 10 of §13: a user can neither
-- read nor change another user's boards; a shared link shows only title and board).
-- Run by scripts/test-db.sh on a local Postgres with tests/stub_auth.sql. Stops at the first
-- failure (psql ON_ERROR_STOP).

create schema tests;
grant usage on schema tests to anon, authenticated;

-- Fails unless `statement` raises an error whose message matches `pattern`.
create function tests.expect_error(label text, statement text, pattern text) returns void
language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlerrm !~* pattern then
      raise exception 'FAIL % : errore inatteso «%»', label, sqlerrm;
    end if;
    raise notice 'ok - %', label;
    return;
  end;
  raise exception 'FAIL % : nessun errore', label;
end $$;

create function tests.ok(label text, condition boolean) returns void
language plpgsql as $$
begin
  if condition is not true then
    raise exception 'FAIL %', label;
  end if;
  raise notice 'ok - %', label;
end $$;

grant execute on all functions in schema tests to anon, authenticated;

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

-- A minimal valid document (the client validates the full format with Zod).
create function tests.doc(title text) returns jsonb language sql as $$
  select jsonb_build_object('schema', 'board/1', 'id', 'x', 'title', title)
$$;
grant execute on function tests.doc(text) to anon, authenticated;

-- ── user A creates a folder and a board ──────────────────────────────────
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

insert into public.board_folders (id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Pressing');
insert into public.boards (id, title, doc, folder_id)
values ('aaaaaaaa-0000-0000-0000-0000000000b1', 'Uscita dal basso', tests.doc('Uscita dal basso'), 'aaaaaaaa-0000-0000-0000-000000000001');

select tests.ok('A vede la propria lavagna, con proprietario impostato da auth.uid()',
  (select owner_id from public.boards) = '11111111-1111-1111-1111-111111111111');

select tests.expect_error('A non può scegliere share_slug da sé',
  $q$update public.boards set share_slug = 'aaaaaaaaaaaaaaaaaaaaaa', visibility = 'link'$q$, 'permission denied');
select tests.expect_error('A non può impostare org_id',
  $q$update public.boards set org_id = gen_random_uuid()$q$, 'permission denied');
select tests.expect_error('A non può inserire a nome di un altro',
  $q$insert into public.boards (title, doc, owner_id) values ('x', tests.doc('x'), '22222222-2222-2222-2222-222222222222')$q$, 'permission denied');

-- Constraints.
select tests.expect_error('documento oltre 512 KB rifiutato',
  $q$insert into public.boards (title, doc) values ('grande', jsonb_build_object('schema', 'board/1', 'pad', repeat('x', 530000)))$q$, 'boards_doc_size');
select tests.expect_error('versione del documento diversa dalla colonna schema rifiutata',
  $q$insert into public.boards (title, doc) values ('x', jsonb_build_object('schema', 'board/2'))$q$, 'boards_doc_schema');

-- updated_at follows changes.
select pg_sleep(0.01);
update public.boards set title = 'Uscita dal basso 2';
select tests.ok('updated_at si aggiorna a ogni modifica', (select updated_at > created_at from public.boards));

-- ── user B sees and changes nothing of A ─────────────────────────────────
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

select tests.ok('B non vede le lavagne di A', (select count(*) from public.boards) = 0);
select tests.ok('B non vede le cartelle di A', (select count(*) from public.board_folders) = 0);
with u as (update public.boards set title = 'rubata' returning 1) select tests.ok('B non modifica le lavagne di A', (select count(*) from u) = 0);
with d as (delete from public.boards returning 1) select tests.ok('B non cancella le lavagne di A', (select count(*) from d) = 0);
select tests.expect_error('B non condivide le lavagne di A',
  $q$select public.share_board('aaaaaaaa-0000-0000-0000-0000000000b1')$q$, 'lavagna inesistente');
select tests.expect_error('B non mette lavagne nelle cartelle di A',
  $q$insert into public.boards (title, doc, folder_id) values ('x', tests.doc('x'), 'aaaaaaaa-0000-0000-0000-000000000001')$q$, 'cartella inesistente');

-- ── anonymous visitors ───────────────────────────────────────────────────
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select tests.expect_error('un anonimo non legge la tabella', $q$select count(*) from public.boards$q$, 'permission denied');
select tests.expect_error('un anonimo non può condividere',
  $q$select public.share_board('aaaaaaaa-0000-0000-0000-0000000000b1')$q$, 'permission denied');
select tests.expect_error('un anonimo non può rendere privata una lavagna',
  $q$select public.unshare_board('aaaaaaaa-0000-0000-0000-0000000000b1')$q$, 'permission denied');
select tests.expect_error('le funzioni dei trigger non si chiamano direttamente',
  $q$select public.boards_folder_owner()$q$, 'permission denied|trigger');
select tests.ok('link inesistente: nessuna lavagna', (select count(*) from public.get_shared_board('nonesiste0000000000000')) = 0);

-- ── A shares the board ───────────────────────────────────────────────────
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
create temp table shared as select public.share_board('aaaaaaaa-0000-0000-0000-0000000000b1') as slug;
grant select on shared to anon;
select tests.ok('il link ha 22 caratteri non indovinabili', (select slug ~ '^[A-Za-z0-9_-]{22}$' from shared));
select tests.ok('condividere di nuovo restituisce lo stesso link',
  public.share_board('aaaaaaaa-0000-0000-0000-0000000000b1') = (select slug from shared));

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select tests.ok('con il link un anonimo vede titolo e lavagna',
  (select title from public.get_shared_board((select slug from shared))) = 'Uscita dal basso 2');
select tests.ok('anonimi e utenti non eseguono le funzioni dei trigger',
  not has_function_privilege('anon', 'public.boards_folder_owner()', 'execute')
  and not has_function_privilege('authenticated', 'public.touch_updated_at()', 'execute'));
select tests.ok('il link restituisce solo titolo e lavagna',
  pg_get_function_result('public.get_shared_board(text)'::regprocedure) = 'TABLE(title text, doc jsonb)');

-- ── A makes it private again: the link stops at once (§12) ───────────────
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select public.unshare_board('aaaaaaaa-0000-0000-0000-0000000000b1');
reset role;
set role anon;
select tests.ok('dopo averla resa privata il link non risponde più',
  (select count(*) from public.get_shared_board((select slug from shared))) = 0);

-- ── folders and accounts ─────────────────────────────────────────────────
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
delete from public.board_folders where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select tests.ok('eliminare la cartella lascia la lavagna fuori dalle cartelle', (select folder_id is null from public.boards));

reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select tests.ok('eliminare l''account elimina le sue lavagne', (select count(*) from public.boards) = 0);
