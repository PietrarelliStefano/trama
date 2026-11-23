-- AI usage rows: each user writes and reads only their own (the daily limit counts them).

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
  ('00000000-0000-0000-0000-000000000ad1', 'coach-ai@example.test'),
  ('00000000-0000-0000-0000-000000000ad2', 'other-ai@example.test');
\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ad1'', false);'
\set as_other 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ad2'', false);'
:as_coach
insert into public.ai_usage (kind) values ('week'), ('chat');
select tests.ok('chi usa l''AI registra la propria richiesta', (select count(*) from public.ai_usage) = 2);
insert into public.ai_usage (kind) values ('review'), ('exercise'), ('drawing'), ('adapt'), ('board');
select tests.ok('ogni tipo di richiesta conta nel limite del giorno', (select count(*) from public.ai_usage) = 7);
select tests.expect_error('non si registra a nome di altri',
  $q$insert into public.ai_usage (user_id, kind) values ('00000000-0000-0000-0000-000000000ad2', 'chat')$q$, 'row-level security');
:as_other
select tests.ok('gli altri non vedono le richieste', (select count(*) from public.ai_usage) = 0);
