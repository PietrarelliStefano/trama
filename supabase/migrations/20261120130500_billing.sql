-- Billing area (docs/TRAINMIND_SCORPORO.md §12, docs/ARCHITETTURA.md A13 and §4.4): what an organisation
-- may use. No Merchant of Record yet: subscriptions stay empty until phase B, every organisation has the
-- free grants of the catalog. The catalog itself (limits, free grants, what each product grants) lives
-- in packages/plans and reaches these tables only through the migration `pnpm plans:sync` generates.
--
-- Choices beyond §12 (docs/STATO.md, 20/11/2026):
-- - modules board, train, squad, match; tiers free, pro, club (A13: «club» is a plan, not a module);
-- - plan_free_grants and plan_products hold the catalog's grants, filled by the generated migration;
-- - has_module, limit_of and refresh_entitlements live in `private` (not exposed by the API); the app
--   reads its rights with the public my_entitlements();
-- - an entitlement whose subscriptions all ended stays as `expired` (read-only data, «Scaduto = sola
--   lettura»); `manual` entitlements are never touched by refresh_entitlements.
-- Migrations are only appended, never edited once applied.

-- ── catalog (written only by the generated migration) ──────────────────

create table public.plan_limits (
  module text not null check (module in ('board', 'train', 'squad', 'match')),
  tier   text not null check (tier in ('free', 'pro', 'club')),
  key    text not null check (key ~ '^[a-z][a-z0-9_]*$'),
  value  jsonb not null,
  primary key (module, tier, key)
);

create table public.plan_free_grants (
  module text primary key check (module in ('board', 'train', 'squad', 'match')),
  tier   text not null check (tier in ('free', 'pro', 'club'))
);

-- What each product sold on the MoR grants (dependencies already expanded in the catalog).
create table public.plan_products (
  product_id text not null,
  module     text not null check (module in ('board', 'train', 'squad', 'match')),
  tier       text not null check (tier in ('free', 'pro', 'club')),
  seats      smallint null check (seats > 0),
  trial_days smallint null check (trial_days > 0),
  primary key (product_id, module)
);

-- ── state per organisation ──────────────────────────────────────────────

create table public.subscriptions (
  id                    text primary key,                 -- subscription id of the MoR
  org_id                uuid not null references public.orgs (id) on delete cascade,
  product_id            text not null,
  status                text not null check (status in ('trialing', 'active', 'past_due', 'paused', 'canceled', 'expired')),
  current_period_end    timestamptz null,
  seats                 smallint null check (seats > 0),
  updated_from_event_at timestamptz not null              -- to drop events arriving out of order
);
create index subscriptions_org on public.subscriptions (org_id);

create table public.entitlements (
  org_id      uuid not null references public.orgs (id) on delete cascade,
  module      text not null check (module in ('board', 'train', 'squad', 'match')),
  tier        text not null check (tier in ('free', 'pro', 'club')),
  status      text not null check (status in ('trialing', 'active', 'grace', 'expired')),
  valid_until timestamptz null,                           -- null = no end (free)
  seats       smallint null,
  source      text not null check (source = 'free' or source = 'manual' or source ~ '^subscription:.+'),
  updated_at  timestamptz not null default now(),
  primary key (org_id, module)
);

create table public.trials_used (
  org_id  uuid not null references public.orgs (id) on delete cascade,
  module  text not null check (module in ('board', 'train', 'squad', 'match')),
  used_at timestamptz not null default now(),
  primary key (org_id, module)
);

create table public.webhook_events (
  id          text primary key,                           -- event id of the MoR: idempotency
  received_at timestamptz not null default now(),
  payload     jsonb not null
);

-- ── functions (private: not callable through the API) ───────────────────

create schema if not exists private;

create function private.tier_rank(p_tier text) returns smallint
language sql immutable set search_path = '' as $$
  select case p_tier when 'free' then 1 when 'pro' then 2 when 'club' then 3 else 0 end::smallint
$$;

-- Days of full access after a failed payment (§12.3).
create function private.grace_days() returns integer
language sql immutable set search_path = '' as $$ select 7 $$;

-- Module usable for writing: an entitlement trialing, active or in grace, not past its end.
create function private.has_module(p_org uuid, p_module text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.entitlements e
    where e.org_id = p_org and e.module = p_module
      and e.status in ('trialing', 'active', 'grace')
      and (e.valid_until is null or e.valid_until > now())
  )
$$;

-- Limit of the organisation's tier for a module (null when the module is not usable or the key unknown).
-- -1 means unlimited.
create function private.limit_of(p_org uuid, p_module text, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select l.value from public.entitlements e
  join public.plan_limits l on l.module = e.module and l.tier = e.tier and l.key = p_key
  where e.org_id = p_org and e.module = p_module
    and e.status in ('trialing', 'active', 'grace')
    and (e.valid_until is null or e.valid_until > now())
$$;

-- Recomputes an organisation's entitlements from the catalog's free grants and its subscriptions:
-- for each module the highest tier still valid wins; a module granted only by subscriptions that all
-- ended stays as `expired`. Manual entitlements are left as they are. Idempotent.
create function private.refresh_entitlements(p_org uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- An organisation being deleted (its subscriptions go by cascade) gets nothing back.
  if not exists (select 1 from public.orgs where id = p_org) then
    return;
  end if;
  with granted as (
    -- Free grants of the catalog: no end.
    select g.module, g.tier, 'active'::text as status, null::timestamptz as valid_until, null::smallint as seats,
           'free'::text as source, 1 as alive
    from public.plan_free_grants g
    union all
    -- Subscriptions, through what their product grants.
    select p.module, p.tier,
           case
             when s.status = 'trialing' then 'trialing'
             when s.status = 'active' then 'active'
             when s.status = 'past_due'
                  and (s.current_period_end is null
                       or s.current_period_end + make_interval(days => private.grace_days()) > now()) then 'grace'
             else 'expired'
           end,
           case when s.status = 'past_due' then s.current_period_end + make_interval(days => private.grace_days())
                else s.current_period_end end,
           coalesce(s.seats, p.seats),
           'subscription:' || s.id,
           case when s.status in ('trialing', 'active')
                     or (s.status = 'past_due'
                         and (s.current_period_end is null
                              or s.current_period_end + make_interval(days => private.grace_days()) > now()))
                then 1 else 0 end
    from public.subscriptions s
    join public.plan_products p on p.product_id = s.product_id
    where s.org_id = p_org
  ),
  best as (
    -- Alive grants first, then the highest tier, then the latest end.
    select distinct on (module) module, tier, status, valid_until, seats, source
    from granted
    order by module, alive desc, private.tier_rank(tier) desc, valid_until desc nulls first
  ),
  manual as (
    select module from public.entitlements where org_id = p_org and source = 'manual'
  ),
  dropped as (
    delete from public.entitlements e
    where e.org_id = p_org and e.source <> 'manual'
      and not exists (select 1 from best b where b.module = e.module)
  )
  insert into public.entitlements (org_id, module, tier, status, valid_until, seats, source, updated_at)
  select p_org, b.module, b.tier, b.status, b.valid_until, b.seats, b.source, now()
  from best b
  where not exists (select 1 from manual m where m.module = b.module)
  on conflict (org_id, module) do update
    set tier = excluded.tier, status = excluded.status, valid_until = excluded.valid_until,
        seats = excluded.seats, source = excluded.source, updated_at = excluded.updated_at
    where (public.entitlements.tier, public.entitlements.status, public.entitlements.valid_until,
           public.entitlements.seats, public.entitlements.source)
          is distinct from
          (excluded.tier, excluded.status, excluded.valid_until, excluded.seats, excluded.source);
end $$;

-- Every new organisation starts with the free grants.
create function private.orgs_grant_free() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.refresh_entitlements(new.id);
  return new;
end $$;

create trigger orgs_grant_free after insert on public.orgs
  for each row execute function private.orgs_grant_free();

-- A subscription change recomputes its organisation (the webhook writes, the database derives).
create function private.subscriptions_refresh() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform private.refresh_entitlements(old.org_id); end if;
  if tg_op in ('INSERT', 'UPDATE') then perform private.refresh_entitlements(new.org_id); end if;
  return null;
end $$;

create trigger subscriptions_refresh after insert or update or delete on public.subscriptions
  for each row execute function private.subscriptions_refresh();

-- ── what the app reads ──────────────────────────────────────────────────

-- The entitlements of the organisations the signed-in user belongs to (or of one of them), with
-- whether each is usable now and the limits of its tier.
create function public.my_entitlements(p_org uuid default null)
returns table (org_id uuid, module text, tier text, status text, valid_until timestamptz, seats smallint,
               active boolean, limits jsonb)
language sql stable security definer set search_path = '' as $$
  select e.org_id, e.module, e.tier, e.status, e.valid_until, e.seats,
         e.status in ('trialing', 'active', 'grace') and (e.valid_until is null or e.valid_until > now()),
         coalesce((select jsonb_object_agg(l.key, l.value) from public.plan_limits l
                   where l.module = e.module and l.tier = e.tier), '{}'::jsonb)
  from public.entitlements e
  where (p_org is null or e.org_id = p_org)
    and exists (select 1 from public.members m where m.org_id = e.org_id and m.user_id = auth.uid())
  order by e.org_id, e.module
$$;

-- ── row level security and privileges ───────────────────────────────────

alter table public.plan_limits enable row level security;
alter table public.plan_free_grants enable row level security;
alter table public.plan_products enable row level security;
alter table public.subscriptions enable row level security;
alter table public.entitlements enable row level security;
alter table public.trials_used enable row level security;
alter table public.webhook_events enable row level security;

-- The catalog is public information for signed-in users.
create policy plan_limits_read on public.plan_limits for select to authenticated using (true);
create policy plan_free_grants_read on public.plan_free_grants for select to authenticated using (true);
create policy plan_products_read on public.plan_products for select to authenticated using (true);
-- Rights and trials: members of the organisation. Subscriptions: its owners only.
create policy entitlements_read on public.entitlements for select to authenticated
  using (private.is_org_member(org_id));
create policy trials_used_read on public.trials_used for select to authenticated
  using (private.is_org_member(org_id));
create policy subscriptions_read on public.subscriptions for select to authenticated
  using (private.is_org_member(org_id, array['owner']));
-- webhook_events: no policy, nobody but the server (service role) reads or writes.

-- Nobody writes through the API: subscriptions and events come from the webhook (service role),
-- entitlements from refresh_entitlements, the catalog from the generated migration.
revoke all on public.plan_limits, public.plan_free_grants, public.plan_products, public.subscriptions,
  public.entitlements, public.trials_used, public.webhook_events from anon, authenticated;
grant select on public.plan_limits, public.plan_free_grants, public.plan_products, public.subscriptions,
  public.entitlements, public.trials_used to authenticated;

revoke execute on function private.tier_rank(text), private.grace_days(), private.has_module(uuid, text),
  private.limit_of(uuid, text, text), private.refresh_entitlements(uuid), private.orgs_grant_free(),
  private.subscriptions_refresh() from public, anon, authenticated;
-- Policies of the modules will call has_module and limit_of as the signed-in user.
grant execute on function private.has_module(uuid, text), private.limit_of(uuid, text, text) to authenticated;
revoke execute on function public.my_entitlements(uuid) from public, anon;
grant execute on function public.my_entitlements(uuid) to authenticated;
