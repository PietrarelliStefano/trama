-- Webhooks of the Merchant of Record (docs/PIANO_VENDITA.md V2, docs/TRAINMIND_SCORPORO.md §12.5): Paddle's signed
-- events reach `billing_apply_event`, which only the server's secret key can call (the function `api/billing/webhook`
-- checks the signature first). In one transaction: idempotency on the event id, out-of-order events dropped by
-- comparing `occurred_at` with `subscriptions.updated_from_event_at`, then an upsert of the subscription; the existing
-- trigger recomputes the organisation's entitlements. Nothing is sold yet: without prices in `plan_prices` every event
-- is recorded and ignored.
--
-- Choices beyond §12 (docs/STATO.md):
-- - the price → product map is in the database (`plan_prices`, written only by the migration `pnpm plans:sync`
--   generates, from V4 on): the Vercel function does not import the catalog;
-- - `webhook_events` keeps only what is needed to replay an event (ids, type, time, status, price, organisation, end of
--   the period), never the whole body (no email, no address), and for 90 days;
-- - a subscription never moves to another organisation: an event naming another one is ignored;
-- - a trial writes `trials_used` for every module of the product (one trial per module per organisation, §12.8).

-- ── prices of the catalog ───────────────────────────────────────────────

create table public.plan_prices (
  price_id   text primary key check (price_id ~ '^pri_[a-z0-9]+$'),
  product_id text not null,
  env        text not null check (env in ('sandbox', 'production'))
);

alter table public.plan_prices enable row level security;
create policy plan_prices_read on public.plan_prices for select to authenticated using (true);
revoke all on public.plan_prices from anon, authenticated;
grant select on public.plan_prices to authenticated;

-- ── what Paddle tells about a subscription ──────────────────────────────

alter table public.subscriptions
  add column customer_id text null,                      -- Paddle customer (ctm_…), for the customer portal
  add column price_id    text null,                      -- price of the first item
  add column cancel_at   timestamptz null,               -- cancellation scheduled at the end of the period
  add column updated_at  timestamptz not null default now();

alter table public.webhook_events
  add column event_type  text null,
  add column occurred_at timestamptz null,
  add column outcome     text null check (outcome in ('applied', 'stale', 'ignored'));
create index webhook_events_received on public.webhook_events (received_at);

-- ── the event ───────────────────────────────────────────────────────────

-- Applies one Paddle event (the parsed body of the webhook). Returns 'applied', 'duplicate', 'stale' or 'ignored'.
create function public.billing_apply_event(p_event jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id      text := p_event ->> 'event_id';
  v_type    text := p_event ->> 'event_type';
  v_at      timestamptz := (p_event ->> 'occurred_at')::timestamptz;
  d         jsonb := coalesce(p_event -> 'data', '{}'::jsonb);
  v_sub     text := d ->> 'id';
  v_status  text := d ->> 'status';
  v_price   text := d -> 'items' -> 0 -> 'price' ->> 'id';
  v_cust    text := d ->> 'customer_id';
  v_org_txt text := d -> 'custom_data' ->> 'org_id';
  v_org     uuid;
  v_product text;
  v_end     timestamptz;
  v_cancel  timestamptz;
  v_prev    timestamptz;
  v_old_org uuid;
  v_rows    integer;
  v_outcome text;
begin
  if v_id is null or v_type is null or v_at is null then
    raise exception 'billing: evento senza id, tipo o data' using errcode = '22023';
  end if;
  if v_org_txt ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_org := v_org_txt::uuid;
  end if;
  v_end := coalesce((d -> 'current_billing_period' ->> 'ends_at')::timestamptz, (d ->> 'canceled_at')::timestamptz);
  if d -> 'scheduled_change' ->> 'action' = 'cancel' then
    v_cancel := (d -> 'scheduled_change' ->> 'effective_at')::timestamptz;
  end if;

  insert into public.webhook_events (id, event_type, occurred_at, payload)
  values (v_id, v_type, v_at, jsonb_strip_nulls(jsonb_build_object(
    'subscription_id', v_sub, 'customer_id', v_cust, 'status', v_status, 'price_id', v_price,
    'org_id', v_org, 'period_end', v_end, 'cancel_at', v_cancel)))
  on conflict (id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return 'duplicate';
  end if;
  delete from public.webhook_events where received_at < now() - interval '90 days';

  select p.product_id into v_product from public.plan_prices p where p.price_id = v_price;
  select s.updated_from_event_at, s.org_id into v_prev, v_old_org
  from public.subscriptions s where s.id = v_sub for update;
  v_org := coalesce(v_org, v_old_org);

  if v_type not like 'subscription.%' or v_sub is null
     or v_status is null or v_status not in ('trialing', 'active', 'past_due', 'paused', 'canceled')
     or v_product is null or v_org is null
     or not exists (select 1 from public.orgs o where o.id = v_org)
     or (v_old_org is not null and v_old_org <> v_org) then
    v_outcome := 'ignored';
  elsif v_prev is not null and v_at < v_prev then
    v_outcome := 'stale';
  else
    insert into public.subscriptions (id, org_id, product_id, status, current_period_end, updated_from_event_at,
                                      customer_id, price_id, cancel_at, updated_at)
    values (v_sub, v_org, v_product, v_status, v_end, v_at, v_cust, v_price, v_cancel, now())
    on conflict (id) do update
      set product_id = excluded.product_id, status = excluded.status,
          current_period_end = excluded.current_period_end, updated_from_event_at = excluded.updated_from_event_at,
          customer_id = coalesce(excluded.customer_id, public.subscriptions.customer_id),
          price_id = excluded.price_id, cancel_at = excluded.cancel_at, updated_at = excluded.updated_at;
    if v_status = 'trialing' then
      insert into public.trials_used (org_id, module)
      select v_org, pp.module from public.plan_products pp where pp.product_id = v_product
      on conflict do nothing;
    end if;
    v_outcome := 'applied';
  end if;

  update public.webhook_events set outcome = v_outcome where id = v_id;
  return v_outcome;
end $$;

-- Only the server (secret key, after checking Paddle's signature) applies events.
revoke execute on function public.billing_apply_event(jsonb) from public, anon, authenticated;
grant execute on function public.billing_apply_event(jsonb) to service_role;
