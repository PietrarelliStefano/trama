-- Terms of the public beta (docs/PIANO_BETA_PUBBLICA.md, block 1): acceptance per version, only one's own, never a table.

reset role;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000007e401', 'termini-a@example.test'),
  ('00000000-0000-0000-0000-00000007e402', 'termini-b@example.test');
\set as_a 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000007e401'', false);'
\set as_b 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000007e402'', false);'

:as_a
select tests.ok('un account nuovo non ha accettato i termini', public.my_terms() is null);
select public.accept_terms('2026-12-03');
select tests.ok('dopo l''accettazione la versione è salvata con la data',
  public.my_terms() ->> 'version' = '2026-12-03' and (public.my_terms() ->> 'acceptedAt') is not null);
select public.accept_terms('2026-12-03');
select tests.ok('accettare di nuovo la stessa versione non cambia nulla', public.my_terms() ->> 'version' = '2026-12-03');
select tests.expect_error('una versione malformata è rifiutata', $$select public.accept_terms('domani')$$, 'check');
select tests.expect_error('la tabella non si legge dall''API', $$select * from private.terms_acceptances$$, 'permission');

:as_b
select tests.ok('B non vede l''accettazione di A', public.my_terms() is null);

reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select tests.expect_error('senza accesso non si accetta nulla', $$select public.accept_terms('2026-12-03')$$, 'permission');

reset role;
select tests.ok('l''accettazione crea anche la riga del tester',
  exists (select 1 from public.beta_testers where user_id = '00000000-0000-0000-0000-00000007e401'));
delete from auth.users where id = '00000000-0000-0000-0000-00000007e401';
select tests.ok('eliminare l''account elimina le accettazioni',
  not exists (select 1 from private.terms_acceptances where user_id = '00000000-0000-0000-0000-00000007e401'));
