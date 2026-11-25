-- Beta P3 (docs/BETA_ADMIN.md §10): the question after 14 days and the weekly summary, which only the service role
-- (the cron) reads.

reset role;
create schema if not exists tests;
grant usage on schema tests to anon, authenticated, service_role;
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
grant execute on all functions in schema tests to anon, authenticated, service_role;

insert into auth.users (id, email, raw_user_meta_data, created_at) values
  ('00000000-0000-0000-0000-0000000b3a01', 'p3-old@example.test', '{"full_name": "Tester Vecchio"}', now() - interval '20 days'),
  ('00000000-0000-0000-0000-0000000b3a02', 'p3-new@example.test', null, now()),
  ('00000000-0000-0000-0000-0000000b3a03', 'p3-silent@example.test', '{"full_name": "Tester Muto"}', now() - interval '30 days'),
  ('00000000-0000-0000-0000-0000000b3ad1', 'p3-admin@example.test', null, now() - interval '60 days');
insert into private.admins (user_id) values ('00000000-0000-0000-0000-0000000b3ad1');
\set as_old 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000b3a01'', false);'
\set as_new 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000b3a02'', false);'
\set as_silent 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000b3a03'', false);'
\set as_admin 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000b3ad1'', false);'
\set sess '''00000000-0000-0000-0000-00000000b355'''

:as_old
select tests.ok('dopo 14 giorni, chi ha usato Trama non riceve la domanda finché non ha fatto niente',
  (public.my_beta() ->> 'survey')::boolean = false);
select public.track('[{"name": "session.saved"}]', :sess);
select tests.ok('… e la riceve quando l''ha usata', (public.my_beta() ->> 'survey')::boolean);
select public.dismiss_survey();
select tests.ok('«Più tardi» la rimanda di una settimana', (public.my_beta() ->> 'survey')::boolean = false);
reset role;
update public.beta_testers set survey_dismissed_at = now() - interval '8 days' where user_id = '00000000-0000-0000-0000-0000000b3a01';
:as_old
select tests.ok('dopo una settimana torna', (public.my_beta() ->> 'survey')::boolean);
select tests.expect_error('voto da 1 a 5', 'select public.answer_survey(6, null)', 'check');
select public.answer_survey(4, '  Mi fa risparmiare un''ora a settimana  ');
select tests.ok('dopo la risposta non si chiede più', (public.my_beta() ->> 'survey')::boolean = false);
select tests.expect_error('le risposte non si leggono come tabella', 'select count(*) from public.beta_answers', 'permission denied');
select tests.expect_error('un tester non legge le risposte degli altri', 'select public.admin_survey()', 'amministratore');
select tests.expect_error('un tester non legge il riepilogo', 'select public.beta_digest()', 'permission denied');

:as_new
select public.track('[{"name": "session.saved"}]', :sess);
select tests.ok('chi è entrato da poco non riceve la domanda', (public.my_beta() ->> 'survey')::boolean = false);

-- Opened the app once, a month ago, then nothing.
:as_silent
select public.my_beta() is not null;

:as_admin
select tests.ok('all''amministratore non si chiede', (public.my_beta() ->> 'survey')::boolean = false);
select tests.expect_error('neanche l''amministratore legge il riepilogo dall''app', 'select public.beta_digest()', 'permission denied');
select tests.ok('risposte: media, distribuzione e motivi',
  (select (s ->> 'answered')::int = 1 and (s ->> 'average')::numeric = 4 and s -> 'distribution' = '[0, 0, 0, 1, 0]'::jsonb
          and s -> 'answers' -> 0 ->> 'reason' = 'Mi fa risparmiare un''ora a settimana'
          and s -> 'answers' -> 0 ->> 'name' = 'Tester Vecchio'
   from public.admin_survey() s));

reset role;
set role service_role;
select tests.ok('il riepilogo va agli amministratori, con chi è entrato e chi si è fermato',
  (select d -> 'to' ? 'p3-admin@example.test'
          and d -> 'newTesters' ? 'p3-new'
          and exists (select 1 from jsonb_array_elements(d -> 'stopped') x where x ->> 'name' = 'Tester Muto')
          and not exists (select 1 from jsonb_array_elements(d -> 'stopped') x where x ->> 'name' = 'Tester Vecchio')
          and (d ->> 'answersWeek')::int = 1
   from public.beta_digest() d));

reset role;
delete from auth.users where id in ('00000000-0000-0000-0000-0000000b3a01', '00000000-0000-0000-0000-0000000b3a02',
  '00000000-0000-0000-0000-0000000b3a03', '00000000-0000-0000-0000-0000000b3ad1');
