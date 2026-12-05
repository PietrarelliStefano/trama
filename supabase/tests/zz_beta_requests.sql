-- Invite-only beta, block 1bis (docs/BETA_INVITO.md §10): the requests from the site without an account, their limits, the
-- administrator's single list, the app that recognises an address already on the list. Runs after zz_beta_invite.sql and goes
-- back to the state of 00_beta_closed.sql at the end.

reset role;
update private.beta_settings set open = true, access_mode = 'invite', until = now() + interval '90 days';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000c9001', 'dal-sito@example.test'),
  ('00000000-0000-0000-0000-0000000c9002', 'doppio@example.test'),
  ('00000000-0000-0000-0000-0000000c9ad1', 'richieste-admin@example.test');
insert into private.admins (user_id) values ('00000000-0000-0000-0000-0000000c9ad1');
\set as_site 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c9001'', false);'
\set as_double 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c9002'', false);'
\set as_admin 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c9ad1'', false);'
\set as_anon 'reset role; set role anon; select set_config(''request.jwt.claim.sub'', '''', false);'
\set h1 '''1111111111111111111111111111111111111111111111111111111111111111'''
\set h2 '''2222222222222222222222222222222222222222222222222222222222222222'''

-- ── from the site, without an account ───────────────────────────────────

:as_anon
select tests.ok('dal sito senza account si chiede l''invito',
  public.request_invite('  Dal-Sito@Example.test ', 'coach', 'youth', '  Programmare la settimana  ', 'ig-bio', :h1, true)
  = '{"ok": true}'::jsonb);
select tests.expect_error('senza informativa no',
  $$select public.request_invite('altro@example.test', null, null, null, null, '1111111111111111111111111111111111111111111111111111111111111111', false)$$,
  'informativa');
select tests.expect_error('email non valida',
  $$select public.request_invite('senza-chiocciola', null, null, null, null, '1111111111111111111111111111111111111111111111111111111111111111', true)$$,
  'non valido');
select tests.expect_error('impronta non valida',
  $$select public.request_invite('ok@example.test', null, null, null, null, '10.0.0.1', true)$$, 'non valida');
select tests.expect_error('ruolo fuori elenco',
  $$select public.request_invite('ok@example.test', 'presidente', null, null, null, '1111111111111111111111111111111111111111111111111111111111111111', true)$$,
  'ruolo');
select tests.expect_error('le richieste non si leggono dall''API', $$select * from private.invite_requests$$, 'permission');
select tests.expect_error('le impronte nemmeno', $$select * from private.invite_request_hits$$, 'permission');
select tests.expect_error('le funzioni dell''admin non sono per anon', $$select public.admin_request_invite('x@example.test')$$,
  'permission');
-- The same address again: fields updated, first date and first origin kept.
select public.request_invite('dal-sito@example.test', 'analyst', 'u19', null, 'tiktok', :h1, true);
select tests.ok('fino a 3 l''ora dalla stessa impronta',
  public.request_invite('terzo@example.test', null, null, null, null, :h1, true) = '{"ok": true}'::jsonb);
select tests.ok('la quarta è fermata, senza riga',
  public.request_invite('quarto@example.test', null, null, null, null, :h1, true) = '{"ok": false, "limited": true}'::jsonb);
select tests.ok('da un''altra impronta si passa',
  public.request_invite('doppio@example.test', 'assistant', 'grassroots', null, null, :h2, true) = '{"ok": true}'::jsonb);

reset role;
select tests.ok('una riga per indirizzo, ripulita, con la prima provenienza',
  (select count(*) from private.invite_requests where email = 'dal-sito@example.test') = 1
  and (select role = 'analyst' and category = 'u19' and origin = 'ig-bio' and expectation is null and status = 'waiting'
         from private.invite_requests where email = 'dal-sito@example.test'));
select tests.ok('la richiesta fermata non c''è',
  not exists (select 1 from private.invite_requests where email = 'quarto@example.test'));
select tests.ok('nel database nessun IP, solo impronte',
  (select bool_and(client_hash ~ '^[0-9a-f]{64}$') from private.invite_request_hits));
update private.beta_settings set request_hourly_cap = (select count(*) from private.invite_request_hits);

:as_anon
select tests.ok('oltre il totale dell''ora si ferma anche un''impronta nuova',
  public.request_invite('totale@example.test', null, null, null, null,
    '3333333333333333333333333333333333333333333333333333333333333333', true) = '{"ok": false, "limited": true}'::jsonb);

reset role;
update private.beta_settings set request_hourly_cap = 30;
update private.invite_request_hits set at = now() - interval '25 hours'
 where client_hash = '1111111111111111111111111111111111111111111111111111111111111111';
select private.beta_refresh();
select tests.ok('le impronte di più di 24 ore spariscono ogni ora',
  not exists (select 1 from private.invite_request_hits
               where client_hash = '1111111111111111111111111111111111111111111111111111111111111111'));

-- ── the app recognises the address ──────────────────────────────────────

:as_site
select tests.ok('entrando nell''app con la stessa email: già in lista',
  public.my_access() -> 'waitlist' ->> 'status' = 'waiting' and not (public.my_access() ->> 'admitted')::boolean);

:as_double
select public.join_waitlist('assistant', 'grassroots', 'Anche dall''app', null, true);

-- ── the administrator ───────────────────────────────────────────────────

:as_admin
select tests.ok('la lista unisce sito e account senza doppioni',
  (select count(*) from jsonb_array_elements(public.admin_waitlist()) e where e ->> 'email' = 'doppio@example.test') = 1
  and (select e ->> 'kind' = 'account' and (e ->> 'fromSite')::boolean
         from jsonb_array_elements(public.admin_waitlist()) e where e ->> 'email' = 'doppio@example.test')
  and (select e ->> 'kind' = 'site' and e -> 'userId' = 'null'::jsonb and e ->> 'origin' = 'ig-bio'
         from jsonb_array_elements(public.admin_waitlist()) e where e ->> 'email' = 'dal-sito@example.test'));
select tests.ok('filtri anche sulle richieste dal sito',
  (select count(*) from jsonb_array_elements(public.admin_waitlist('analyst', null)) e
    where e ->> 'email' = 'dal-sito@example.test') = 1
  and (select count(*) from jsonb_array_elements(public.admin_waitlist('coach', null)) e
    where e ->> 'email' = 'dal-sito@example.test') = 0);
select tests.ok('i numeri della dashboard contano una volta per indirizzo',
  (public.admin_beta_settings() ->> 'requestCap')::int = 30
  and (public.admin_beta_settings() ->> 'waiting')::int >= 3);
select public.admin_request_invite('dal-sito@example.test', 'ondata-3');
select tests.expect_error('si invita solo una richiesta che c''è', $$select public.admin_request_invite('nessuno@example.test')$$,
  'nessuna richiesta');
select public.admin_waitlist_invite('00000000-0000-0000-0000-0000000c9002', 'ondata-3');
select public.admin_request_dismiss('terzo@example.test');
select tests.expect_error('limite fuori misura', $$select public.admin_request_cap(-1)$$, 'non valido');
select public.admin_request_cap(60);

reset role;
select tests.ok('invitata dal sito: tra gli invitati con la coorte',
  (select cohort = 'ondata-3' and note = 'richiesta dal sito' from private.beta_invites where email = 'dal-sito@example.test')
  and (select status = 'invited' from private.invite_requests where email = 'dal-sito@example.test'));
select tests.ok('invitando l''account si segna anche la richiesta dal sito',
  (select status = 'invited' from private.invite_requests where email = 'doppio@example.test')
  and (select status = 'invited' from private.beta_waitlist where user_id = '00000000-0000-0000-0000-0000000c9002'));
select tests.ok('scartata', (select status = 'dismissed' from private.invite_requests where email = 'terzo@example.test'));
select tests.ok('limite alzato', (select request_hourly_cap = 60 from private.beta_settings));

:as_site
select tests.ok('chi aveva chiesto dal sito entra al primo accesso dopo l''invito',
  (public.my_access() ->> 'admitted')::boolean and public.ensure_personal_org() is not null);

:as_anon
select tests.ok('un indirizzo già invitato riceve la stessa risposta e nessuna riga nuova',
  public.request_invite('dal-sito@example.test', null, null, null, null,
    '4444444444444444444444444444444444444444444444444444444444444444', true) = '{"ok": true}'::jsonb);

:as_admin
select public.admin_request_delete('terzo@example.test');

reset role;
select tests.ok('cancellata su richiesta', not exists (select 1 from private.invite_requests where email = 'terzo@example.test'));

-- ── back to the state of the other tests ────────────────────────────────

reset role;
update private.beta_settings set open = false, access_mode = 'open', request_hourly_cap = 30;
