-- The whole suite for the new organisations of the public beta (docs/PIANO_BETA_PUBBLICA.md, block 4): rights decided in the
-- database, `source = 'beta'` with the common end, the beta's AI credits, players/clips/club off, the end from the dashboard.

reset role;
update private.beta_settings set open = true, until = now() + interval '90 days', ai_credits_monthly = 40;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000b4001', 'beta-nuovo@example.test'),
  ('00000000-0000-0000-0000-0000000b4002', 'beta-chiusa@example.test'),
  ('00000000-0000-0000-0000-0000000b4ad1', 'beta-admin@example.test');
insert into private.admins (user_id) values ('00000000-0000-0000-0000-0000000b4ad1');
\set as_new 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000b4001'', false);'
\set as_closed 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000b4002'', false);'
\set as_admin 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000b4ad1'', false);'

:as_new
create temp table beta_org on commit preserve rows as select public.ensure_personal_org('Spazio del mister') as id;
select tests.ok('una società nuova riceve Train, Squad e Board della beta',
  (select array_agg(module order by module) from public.my_entitlements((select id from beta_org)) where active)
    = array['board', 'squad', 'train']);
select tests.ok('i diritti hanno source beta, livello free e la scadenza della beta',
  (select bool_and(e.source = 'beta' and e.tier = 'free' and e.status = 'active'
                   and e.valid_until > now() + interval '89 days')
     from public.entitlements e where e.org_id = (select id from beta_org)));
select tests.ok('Squad è usabile per scrivere (controllo nel database)',
  private.has_module((select id from beta_org), 'squad'));
select tests.ok('con i limiti di oggi del piano gratuito',
  (select limits ->> 'staff_seats' from public.my_entitlements((select id from beta_org)) where module = 'train') = '4'
  and (select limits ->> 'video_watermark' from public.my_entitlements((select id from beta_org)) where module = 'board') = 'true');
select tests.ok('i crediti AI sono quelli della beta',
  (public.my_ai_credits((select id from beta_org)) ->> 'allowance')::int = 40
  and public.my_ai_credits((select id from beta_org)) ->> 'plan' = 'free');
select tests.ok('giocatori, clip e club restano spenti',
  public.org_features((select id from beta_org)) = '{}'::text[]);
select tests.expect_error('il client non scrive i diritti',
  $$insert into public.entitlements (org_id, module, tier, status, source) select id, 'match', 'free', 'active', 'beta' from beta_org$$,
  'permission');
select tests.expect_error('il client non si iscrive alla beta da solo',
  $$insert into private.beta_orgs (org_id) select id from beta_org$$, 'permission');
select tests.expect_error('il client non cambia la beta', $$select public.admin_beta_set(true, null, 1000)$$, 'amministratore');
select tests.expect_error('il client non legge le impostazioni', $$select public.admin_beta_settings()$$, 'amministratore');

:as_admin
select tests.ok('l''admin vede la beta aperta con le società',
  (public.admin_beta_settings() ->> 'open')::boolean and (public.admin_beta_settings() ->> 'orgs')::int >= 1
  and (public.admin_beta_settings() ->> 'aiCredits')::int = 40);
select public.admin_beta_set(true, now() + interval '200 days', 60);

:as_new
select tests.ok('una nuova scadenza vale subito per tutti i diritti beta',
  (select bool_and(e.valid_until > now() + interval '199 days') from public.entitlements e
    where e.org_id = (select id from beta_org)));
select tests.ok('e i nuovi crediti AI', (public.my_ai_credits((select id from beta_org)) ->> 'allowance')::int = 60);

:as_admin
select public.admin_beta_set(true, now() - interval '1 minute', 60);

:as_new
select tests.ok('a beta finita Board e Train tornano al piano gratuito, senza scadenza',
  (select count(*) from public.entitlements e where e.org_id = (select id from beta_org)
     and e.module in ('board', 'train') and e.source = 'free' and e.status = 'active' and e.valid_until is null) = 2);
select tests.ok('e Squad resta in sola lettura',
  (select status from public.entitlements e where e.org_id = (select id from beta_org) and e.module = 'squad') = 'expired'
  and not private.has_module((select id from beta_org), 'squad'));
select tests.ok('con i crediti AI del piano gratuito',
  (public.my_ai_credits((select id from beta_org)) ->> 'allowance')::int = 20);

:as_admin
select public.admin_beta_set(true, now() + interval '90 days', 40);

reset role;
-- A subscription to a higher tier wins over the beta; a manual right is never touched.
insert into public.subscriptions (id, org_id, product_id, status, current_period_end, updated_from_event_at)
select 'sub_beta_test', id, 'trama-board-pro-monthly', 'active', now() + interval '30 days', now() from beta_org;
select tests.ok('un abbonamento Pro vince sulla beta',
  (select tier || ' ' || source from public.entitlements e where e.org_id = (select id from beta_org) and e.module = 'board')
    = 'pro subscription:sub_beta_test');
select tests.ok('gli altri moduli restano della beta',
  (select source from public.entitlements e where e.org_id = (select id from beta_org) and e.module = 'squad') = 'beta');
update public.entitlements set source = 'manual', tier = 'club' where org_id = (select id from beta_org) and module = 'train';
select private.beta_refresh();
select tests.ok('un diritto manuale non cambia con la beta',
  (select tier || ' ' || source from public.entitlements e where e.org_id = (select id from beta_org) and e.module = 'train')
    = 'club manual');

-- Closed beta: new organisations start with the free grants only.
update private.beta_settings set open = false;
:as_closed
create temp table closed_org on commit preserve rows as select public.ensure_personal_org('Spazio chiuso') as id;
select tests.ok('a beta chiusa una società nuova ha solo i diritti gratuiti',
  (select array_agg(module || ':' || source order by module) from public.entitlements e
    where e.org_id = (select id from closed_org)) = array['board:free', 'train:free']);

reset role;
-- The other tests (alphabetical, after this file) expect the beta closed, as 00_beta_closed.sql left it.
update private.beta_settings set open = false;
