-- Invite-only beta (docs/BETA_INVITO.md, lane 8, block 1): who is admitted, the checks in the database (organisations,
-- boards, AI), the waiting list, the administrator's invitations, staff invitations, the open mode. Runs with the public beta
-- open (its rights) and switches back to the state of 00_beta_closed.sql at the end.

reset role;
update private.beta_settings set open = true, access_mode = 'invite', until = now() + interval '90 days';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000c8001', 'senza-invito@example.test'),
  ('00000000-0000-0000-0000-0000000c8002', 'invitato@example.test'),
  ('00000000-0000-0000-0000-0000000c8003', 'staff-del-tester@example.test'),
  ('00000000-0000-0000-0000-0000000c8004', 'aperta@example.test'),
  ('00000000-0000-0000-0000-0000000c8ad1', 'inviti-admin@example.test');
insert into private.admins (user_id) values ('00000000-0000-0000-0000-0000000c8ad1');
create table tests.invite_ids (key text primary key, id uuid, txt text);
grant all on tests.invite_ids to authenticated;
\set as_out 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c8001'', false);'
\set as_invited 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c8002'', false);'
\set as_staff 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c8003'', false);'
\set as_open 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c8004'', false);'
\set as_admin 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c8ad1'', false);'

-- ── an account without invitation ───────────────────────────────────────

:as_out
select tests.ok('senza invito non è ammesso', not (public.my_access() ->> 'admitted')::boolean
  and public.my_access() ->> 'mode' = 'invite' and public.my_access() -> 'waitlist' = 'null'::jsonb);
select tests.expect_error('senza invito niente spazio personale', $$select public.ensure_personal_org()$$, 'su invito');
select tests.expect_error('né società', $$select public.create_org('Società senza invito')$$, 'su invito');
select tests.expect_error('né lavagne personali',
  $$insert into public.boards (title, doc, schema) values ('Lavagna', '{}'::jsonb, 'board/1')$$, 'row-level security');
select tests.expect_error('né richieste all''AI',
  $$select public.ai_begin('00000000-0000-0000-0000-000000000000', 'chat')$$, 'su invito');
select tests.expect_error('la funzione dell''AI di prima non si chiama più dall''API',
  $$select private.ai_begin_base('00000000-0000-0000-0000-000000000000', 'chat')$$, 'permission');
select tests.expect_error('in lista solo con l''informativa letta',
  $$select public.join_waitlist('coach', 'youth', 'Programmare la settimana', 'ig-reel', false)$$, 'informativa');
select public.join_waitlist('coach', 'youth', '  Programmare la settimana  ', 'ig-reel', true);
select tests.ok('in lista d''attesa con la data', public.my_access() -> 'waitlist' ->> 'status' = 'waiting'
  and (public.my_access() -> 'waitlist' ->> 'since') is not null);
select public.join_waitlist('analyst', 'u19', null, 'tiktok', true);
select tests.expect_error('la lista non si legge dall''API', $$select * from private.beta_waitlist$$, 'permission');
select tests.expect_error('gli inviti non si scrivono dall''API',
  $$insert into private.beta_invites (email) values ('senza-invito@example.test')$$, 'permission');
select tests.expect_error('l''ammissione non si scrive dall''API',
  $$insert into private.beta_access (user_id, reason) values (auth.uid(), 'invite')$$, 'permission');
select tests.expect_error('gli inviti sono dell''admin', $$select public.admin_invite(array['io@example.test'])$$,
  'amministratore');
select tests.expect_error('anche la lista', $$select public.admin_waitlist()$$, 'amministratore');
select tests.expect_error('e il modo d''accesso', $$select public.admin_beta_access('open')$$, 'amministratore');

reset role;
select tests.ok('una sola riga per account, aggiornata, provenienza della prima volta, testo ripulito',
  (select count(*) from private.beta_waitlist where user_id = '00000000-0000-0000-0000-0000000c8001') = 1
  and (select role = 'analyst' and category = 'u19' and origin = 'ig-reel' and expectation is null
         and email = 'senza-invito@example.test'
         from private.beta_waitlist where user_id = '00000000-0000-0000-0000-0000000c8001'));

-- ── the administrator invites ───────────────────────────────────────────

:as_admin
select tests.ok('l''admin aggiunge inviti, puliti e senza doppioni',
  public.admin_invite(array['  Invitato@Example.test ', 'invitato@example.test', ''], 'ondata-1', 'collega')
    = '{"added": ["invitato@example.test"], "existing": ["invitato@example.test"]}'::jsonb);
select tests.expect_error('un indirizzo sbagliato si ferma', $$select public.admin_invite(array['non-un-indirizzo'])$$,
  'non valido');
select tests.ok('e li vede', (select count(*) from jsonb_array_elements(public.admin_invites()) e
  where e ->> 'email' = 'invitato@example.test' and not (e ->> 'used')::boolean and e ->> 'cohort' = 'ondata-1') = 1);
select tests.ok('vede la lista d''attesa con i filtri',
  jsonb_array_length(public.admin_waitlist('analyst', 'u19')) = 1 and jsonb_array_length(public.admin_waitlist('coach')) = 0);
select tests.ok('il pannello della beta conta inviti e lista',
  public.admin_beta_settings() ->> 'accessMode' = 'invite' and (public.admin_beta_settings() ->> 'invites')::int >= 1
  and (public.admin_beta_settings() ->> 'waiting')::int >= 1);

-- ── the invited account ─────────────────────────────────────────────────

:as_invited
select tests.ok('l''invitato è ammesso al primo accesso', (public.my_access() ->> 'admitted')::boolean);
insert into tests.invite_ids (key, id) values ('org', public.ensure_personal_org('Spazio dell''invitato'));
select tests.ok('e riceve Train, Squad e Board della beta',
  (select array_agg(module order by module) from public.my_entitlements((select id from tests.invite_ids where key = 'org'))
    where active) = array['board', 'squad', 'train']);
insert into public.boards (title, doc, schema) values ('Lavagna dell''invitato', '{}'::jsonb, 'board/1');
select tests.ok('e crea le sue lavagne', (select count(*) from public.boards where owner_id = auth.uid()) = 1);

reset role;
select tests.ok('tester nella coorte dell''invito, segnato come invitato',
  (select cohort = 'ondata-1' and source = 'invited' from public.beta_testers
    where user_id = '00000000-0000-0000-0000-0000000c8002'));
select tests.ok('l''invito risulta usato',
  (select used_by = '00000000-0000-0000-0000-0000000c8002' and used_at is not null from private.beta_invites
    where email = 'invitato@example.test'));

:as_admin
select tests.expect_error('un invito usato non si toglie', $$select public.admin_uninvite('invitato@example.test')$$,
  'già usato');
select public.admin_invite(array['mai-entrato@example.test']);
select public.admin_uninvite('mai-entrato@example.test');
select tests.ok('uno non usato sì', (select count(*) from jsonb_array_elements(public.admin_invites()) e
  where e ->> 'email' = 'mai-entrato@example.test') = 0);

-- ── from the waiting list ───────────────────────────────────────────────

select public.admin_waitlist_invite('00000000-0000-0000-0000-0000000c8001', 'ondata-2');

:as_out
select tests.ok('«Invita» dalla lista: entra al prossimo accesso', (public.my_access() ->> 'admitted')::boolean
  and public.my_access() -> 'waitlist' ->> 'status' = 'invited');
select tests.ok('e crea il suo spazio', public.ensure_personal_org() is not null);
select tests.expect_error('chi è dentro non torna in lista',
  $$select public.join_waitlist('coach', null, null, null, true)$$, 'già dentro');

reset role;
select tests.ok('nella coorte scelta', (select cohort = 'ondata-2' and source = 'invited' from public.beta_testers
  where user_id = '00000000-0000-0000-0000-0000000c8001'));

-- ── staff invited by a tester ───────────────────────────────────────────

:as_invited
with t as (insert into public.teams (org_id, name, season)
           values ((select id from tests.invite_ids where key = 'org'), 'U17 Inviti', '2026/27') returning id)
insert into tests.invite_ids (key, id) select 'team', id from t;
insert into tests.invite_ids (key, txt) values ('staff', public.create_invite((select id from tests.invite_ids where key = 'team'), 'staff', 'assistant'));

:as_staff
select tests.ok('lo staff senza invito della beta non è ammesso', not (public.my_access() ->> 'admitted')::boolean);
select public.accept_invite((select txt from tests.invite_ids where key = 'staff'));
select tests.ok('accettando l''invito della squadra entra', (public.my_access() ->> 'admitted')::boolean);

reset role;
select tests.ok('con la coorte di chi l''ha invitato',
  (select a.reason = 'staff' and t.cohort = 'ondata-1' and t.source = 'invited'
     from private.beta_access a join public.beta_testers t on t.user_id = a.user_id
    where a.user_id = '00000000-0000-0000-0000-0000000c8003'));

-- ── open mode ───────────────────────────────────────────────────────────

:as_admin
select public.admin_beta_access('open');

:as_open
select tests.ok('con la beta aperta entra anche senza invito', public.ensure_personal_org() is not null);

:as_admin
select public.admin_beta_access('invite');

:as_open
select tests.ok('chi è entrato con la beta aperta resta dentro quando torna su invito',
  (public.my_access() ->> 'admitted')::boolean and public.ensure_personal_org() is not null);

-- ── back to the state of the other tests ────────────────────────────────

reset role;
update private.beta_settings set open = false, access_mode = 'open';
drop table tests.invite_ids;
