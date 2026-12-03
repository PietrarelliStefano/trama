-- Paddle's webhooks (docs/PIANO_VENDITA.md V2, TRAINMIND_SCORPORO §12.9 criteria 2–4): only the service role applies
-- an event; an activation turns the product's modules on in the same transaction; the same event twice changes
-- nothing; an old event arriving after a newer one is dropped; unknown organisations, products and other
-- organisations' subscriptions are ignored; the event log keeps no body.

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

-- A product as the generated migration will write it (V4), only for this file.
insert into public.plan_products (product_id, module, tier) values
  ('test-coach-monthly', 'train', 'pro'), ('test-coach-monthly', 'squad', 'pro'), ('test-coach-monthly', 'board', 'pro');
insert into public.plan_prices (price_id, product_id, env) values ('pri_01testcoach', 'test-coach-monthly', 'sandbox');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000b1e01', 'billing-owner@example.test'),
  ('00000000-0000-0000-0000-0000000b1e02', 'billing-other@example.test');
create table tests.billing_ev (key text primary key, id uuid);
grant select, insert on tests.billing_ev to authenticated, service_role;

reset role; set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000b1e01', false);
insert into tests.billing_ev values ('org', public.create_org('Società Paddle'));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000b1e02', false);
insert into tests.billing_ev values ('other', public.create_org('Altra società'));

reset role;
-- An event as Paddle sends it (only the fields the function reads).
create function tests.paddle_event(p_id text, p_type text, p_at timestamptz, p_status text, p_org uuid,
                                   p_price text default 'pri_01testcoach', p_sub text default 'sub_01test')
returns jsonb language sql as $$
  select jsonb_build_object(
    'event_id', p_id, 'event_type', p_type, 'occurred_at', p_at,
    'data', jsonb_build_object(
      'id', p_sub, 'status', p_status, 'customer_id', 'ctm_01test',
      'custom_data', jsonb_build_object('org_id', p_org),
      'items', jsonb_build_array(jsonb_build_object('price', jsonb_build_object('id', p_price), 'quantity', 1)),
      'current_billing_period', jsonb_build_object('starts_at', p_at, 'ends_at', p_at + interval '1 month')))
$$;
grant execute on function tests.paddle_event(text, text, timestamptz, text, uuid, text, text) to authenticated, service_role;

-- ── who may apply events ────────────────────────────────────────────────
reset role; set role anon;
select tests.expect_error('anon non applica eventi',
  $q$select public.billing_apply_event(tests.paddle_event('evt_x', 'subscription.activated', now(), 'active', null))$q$,
  'permission denied');
reset role; set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000b1e01', false);
select tests.expect_error('neanche il proprietario applica un evento dall''app',
  $q$select public.billing_apply_event(tests.paddle_event('evt_x', 'subscription.activated', now(), 'active',
     (select id from tests.billing_ev where key = 'org')))$q$,
  'permission denied');
select tests.expect_error('nessuno scrive abbonamenti dall''API',
  $q$insert into public.subscriptions (id, org_id, product_id, status, updated_from_event_at)
     values ('sub_x', (select id from tests.billing_ev where key = 'org'), 'test-coach-monthly', 'active', now())$q$,
  'permission denied');
select tests.ok('il proprietario legge i prezzi del catalogo',
  (select count(*) from public.plan_prices where price_id = 'pri_01testcoach') = 1);

-- ── activation, duplicates, order ───────────────────────────────────────
reset role; set role service_role;
select tests.expect_error('un evento senza id viene rifiutato con un errore',
  $q$select public.billing_apply_event('{"event_type": "subscription.created"}'::jsonb)$q$, 'senza id');

select tests.ok('un acquisto di Coach si applica',
  public.billing_apply_event(tests.paddle_event('evt_01', 'subscription.created', '2026-12-03 10:00+00', 'active',
    (select id from tests.billing_ev where key = 'org'))) = 'applied');
reset role;
select tests.ok('Coach attiva train, squad e board pro nella stessa transazione',
  (select array_agg(module || ':' || tier || ':' || status || ':' || source order by module)
   from public.entitlements where org_id = (select id from tests.billing_ev where key = 'org'))
  = array['board:pro:active:subscription:sub_01test', 'squad:pro:active:subscription:sub_01test',
          'train:pro:active:subscription:sub_01test']);
select tests.ok('l''abbonamento tiene cliente, prezzo e fine del periodo',
  (select customer_id = 'ctm_01test' and price_id = 'pri_01testcoach'
          and current_period_end = '2027-01-03 10:00+00'::timestamptz and cancel_at is null
   from public.subscriptions where id = 'sub_01test'));

set role service_role;
select tests.ok('lo stesso evento due volte: la seconda non fa nulla',
  public.billing_apply_event(tests.paddle_event('evt_01', 'subscription.created', '2026-12-03 10:00+00', 'canceled',
    (select id from tests.billing_ev where key = 'org'))) = 'duplicate');
reset role;
select tests.ok('dopo il doppione l''abbonamento è ancora attivo',
  (select status from public.subscriptions where id = 'sub_01test') = 'active');

set role service_role;
select tests.ok('una disdetta programmata resta attiva con la data',
  public.billing_apply_event(
    jsonb_set(tests.paddle_event('evt_02', 'subscription.updated', '2026-12-05 10:00+00', 'active',
                                 (select id from tests.billing_ev where key = 'org')),
              '{data,scheduled_change}', '{"action": "cancel", "effective_at": "2027-01-03T10:00:00Z"}')) = 'applied');
select tests.ok('un canceled più vecchio arrivato dopo un active più recente non disattiva',
  public.billing_apply_event(tests.paddle_event('evt_03', 'subscription.canceled', '2026-12-04 10:00+00', 'canceled',
    (select id from tests.billing_ev where key = 'org'))) = 'stale');
reset role;
select tests.ok('dopo l''evento vecchio: attivo, con la disdetta programmata',
  (select status = 'active' and cancel_at = '2027-01-03 10:00+00'::timestamptz
   from public.subscriptions where id = 'sub_01test')
  and (select bool_and(status = 'active') from public.entitlements
       where org_id = (select id from tests.billing_ev where key = 'org') and source like 'subscription:%'));

set role service_role;
select tests.ok('un pagamento non riuscito porta i moduli in tolleranza',
  public.billing_apply_event(tests.paddle_event('evt_04', 'subscription.past_due', greatest(now(), '2026-12-06 10:00+00'), 'past_due',
    (select id from tests.billing_ev where key = 'org'))) = 'applied');
reset role;
select tests.ok('in tolleranza dopo past_due',
  (select bool_and(status = 'grace') from public.entitlements
   where org_id = (select id from tests.billing_ev where key = 'org') and source like 'subscription:%'));

set role service_role;
select tests.ok('la disdetta si applica',
  public.billing_apply_event(tests.paddle_event('evt_05', 'subscription.canceled', greatest(now(), '2026-12-06 10:00+00') + interval '1 second',
    'canceled', (select id from tests.billing_ev where key = 'org'))) = 'applied');
reset role;
select tests.ok('disdetto: squad scaduto (sola lettura), board e train tornano al gratuito',
  (select array_agg(module || ':' || tier || ':' || status order by module)
   from public.entitlements where org_id = (select id from tests.billing_ev where key = 'org'))
  = array['board:free:active', 'squad:pro:expired', 'train:free:active']);

-- ── what is ignored ─────────────────────────────────────────────────────
set role service_role;
select tests.ok('un altro tipo di evento si registra e si ignora',
  public.billing_apply_event('{"event_id": "evt_10", "event_type": "transaction.completed",
    "occurred_at": "2026-12-03T10:00:00Z", "data": {"id": "txn_01"}}'::jsonb) = 'ignored');
select tests.ok('un prezzo che non è nel catalogo si ignora',
  public.billing_apply_event(tests.paddle_event('evt_11', 'subscription.created', now(), 'active',
    (select id from tests.billing_ev where key = 'org'), 'pri_01unknown', 'sub_02test')) = 'ignored');
select tests.ok('un''organizzazione che non esiste si ignora',
  public.billing_apply_event(tests.paddle_event('evt_12', 'subscription.created', now(), 'active',
    '00000000-0000-0000-0000-00000000dead', 'pri_01testcoach', 'sub_03test')) = 'ignored');
select tests.ok('un abbonamento non passa a un''altra organizzazione',
  public.billing_apply_event(tests.paddle_event('evt_13', 'subscription.updated', greatest(now(), '2026-12-06 10:00+00') + interval '2 seconds',
    'active', (select id from tests.billing_ev where key = 'other'))) = 'ignored');
reset role;
select tests.ok('niente abbonamenti nati dagli eventi ignorati, l''altra società senza Coach',
  not exists (select 1 from public.subscriptions where id in ('sub_02test', 'sub_03test'))
  and (select org_id from public.subscriptions where id = 'sub_01test') = (select id from tests.billing_ev where key = 'org')
  and not exists (select 1 from public.entitlements
                  where org_id = (select id from tests.billing_ev where key = 'other') and module = 'squad'));

-- ── trial and event log ─────────────────────────────────────────────────
set role service_role;
select tests.ok('una prova si applica',
  public.billing_apply_event(tests.paddle_event('evt_20', 'subscription.trialing', now(), 'trialing',
    (select id from tests.billing_ev where key = 'other'), 'pri_01testcoach', 'sub_04test')) = 'applied');
reset role;
select tests.ok('la prova segna trials_used per ogni modulo del prodotto',
  (select array_agg(module order by module) from public.trials_used
   where org_id = (select id from tests.billing_ev where key = 'other')) = array['board', 'squad', 'train']);
select tests.ok('il registro degli eventi tiene l''esito e nessun corpo intero',
  (select count(*) from public.webhook_events where id like 'evt_%') = 10
  and (select outcome from public.webhook_events where id = 'evt_03') = 'stale'
  and not exists (select 1 from public.webhook_events where payload ? 'data' or payload ? 'items'));
reset role; set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000b1e01', false);
select tests.expect_error('il registro degli eventi non si legge dall''app',
  'select count(*) from public.webhook_events', 'permission denied');

-- ── clean up: later files expect no product in the catalog ──────────────
reset role;
delete from public.orgs where id in (select id from tests.billing_ev);
delete from public.webhook_events where id like 'evt_%';
delete from public.plan_prices where product_id = 'test-coach-monthly';
delete from public.plan_products where product_id = 'test-coach-monthly';
delete from auth.users where id in ('00000000-0000-0000-0000-0000000b1e01', '00000000-0000-0000-0000-0000000b1e02');
drop function tests.paddle_event(text, text, timestamptz, text, uuid, text, text);
drop table tests.billing_ev;
