-- The whole suite for the new organisations of the public beta (docs/PIANO_BETA_PUBBLICA.md, block 4). Every organisation
-- created while the beta is open receives Train, Squad and Board at the tier `free` (today's limits of @trama/plans) with
-- `source = 'beta'` and one common end date, and the beta's AI credits for Train. Existing organisations stay as they are.
-- All in the database: the trigger on new organisations, refresh_entitlements and ai_allowance; the app only reads
-- my_entitlements. The switches `players`, `clips` and `club` (private.org_features) stay off: no row is written.

-- ── settings and the organisations of the beta ───────────────────────────

create table private.beta_settings (
  id                 boolean primary key default true check (id),
  -- New organisations enter the beta only while it is open.
  open               boolean not null default true,
  -- When the beta's rights end (null = no end); changed by the admin from the dashboard.
  until              timestamptz null default '2027-06-30 23:59:59+02',
  -- Monthly AI credits per person on Train during the beta (the free plan has 20, @trama/plans).
  ai_credits_monthly integer not null default 40 check (ai_credits_monthly between 0 and 1000),
  updated_at         timestamptz not null default now()
);
insert into private.beta_settings default values;
revoke all on private.beta_settings from public, anon, authenticated;

create table private.beta_orgs (
  org_id    uuid primary key references public.orgs (id) on delete cascade,
  joined_at timestamptz not null default now()
);
revoke all on private.beta_orgs from public, anon, authenticated;

-- The modules the beta grants (Squad base included), all at the tier of today's limits.
create function private.beta_modules() returns text[]
language sql immutable set search_path = '' as $$ select array['board', 'squad', 'train'] $$;

alter table public.entitlements drop constraint entitlements_source_check;
alter table public.entitlements add constraint entitlements_source_check
  check (source in ('free', 'manual', 'beta') or source ~ '^subscription:.+');

-- ── rights ──────────────────────────────────────────────────────────────

-- As in 20261120130500_billing, with the beta's grants: at the same tier the beta wins over the free grants (so the
-- rights read `beta` and carry its end), a subscription to a higher tier wins over the beta; when the beta ends the free
-- grants of the catalog come back and Squad stays as `expired` (read-only data). Manual rights are left as they are.
create or replace function private.refresh_entitlements(p_org uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_until timestamptz := (select s.until from private.beta_settings s);
  v_beta  boolean := exists (select 1 from private.beta_orgs b where b.org_id = p_org);
begin
  if not exists (select 1 from public.orgs where id = p_org) then
    return;
  end if;
  with granted as (
    select g.module, g.tier, 'active'::text as status, null::timestamptz as valid_until, null::smallint as seats,
           'free'::text as source, 1 as alive
    from public.plan_free_grants g
    union all
    -- The public beta: its modules until its end.
    select m.module, 'free', case when v_until is null or v_until > now() then 'active' else 'expired' end,
           v_until, null::smallint, 'beta', case when v_until is null or v_until > now() then 1 else 0 end
    from unnest(private.beta_modules()) as m(module)
    where v_beta
    union all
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
    select distinct on (module) module, tier, status, valid_until, seats, source
    from granted
    order by module, alive desc, private.tier_rank(tier) desc, (source = 'beta') desc, valid_until desc nulls first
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

-- Every new organisation starts with the free grants and, while the beta is open, enters it.
create or replace function private.orgs_grant_free() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select s.open from private.beta_settings s) then
    insert into private.beta_orgs (org_id) values (new.id) on conflict do nothing;
  end if;
  perform private.refresh_entitlements(new.id);
  return new;
end $$;

-- ── AI credits ──────────────────────────────────────────────────────────

-- As in 20261125150000_ai_credits, with the beta's credits on a `beta` right of Train. The plan stays `free`: what the
-- beta spends counts against the free plan's cap (it is the same key).
create or replace function private.ai_allowance(p_org uuid, out plan text, out credits integer)
language sql stable set search_path = '' as $$
  select t.tier, t.credits
    from (select e.tier,
                 case when e.source = 'beta' and e.module = 'train'
                      then (select s.ai_credits_monthly from private.beta_settings s)
                      else (l.value #>> '{}')::int end as credits
            from public.entitlements e
            left join public.plan_limits l on l.module = e.module and l.tier = e.tier and l.key = 'ai_credits_monthly'
           where e.org_id = p_org
             and e.status in ('trialing', 'active', 'grace')
             and (e.valid_until is null or e.valid_until > now())) t
   where t.credits is not null
   order by case when t.credits = -1 then 2147483647 else t.credits end desc
   limit 1
$$;

-- ── the end of the beta ─────────────────────────────────────────────────

-- Every hour: the organisations of the beta recomputed, so that when the end passes the free grants come back at once
-- (a right past its end is not usable, and Board and Train must not wait for another change to return).
create function private.beta_refresh() returns void
language sql security definer set search_path = '' as $$
  select private.refresh_entitlements(b.org_id) from private.beta_orgs b
$$;
revoke execute on function private.beta_modules(), private.beta_refresh() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('trama-beta-refresh', '7 * * * *', 'select private.beta_refresh()');
  end if;
end $$;

-- ── the admin ───────────────────────────────────────────────────────────

/** The public beta for the dashboard: open or closed, end, AI credits, organisations in it. */
create function public.admin_beta_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_build_object('open', s.open, 'until', s.until, 'aiCredits', s.ai_credits_monthly,
                                    'orgs', (select count(*) from private.beta_orgs))
          from private.beta_settings s);
end $$;

/** Changes the public beta; a new end applies at once to every `beta` right. */
create function public.admin_beta_set(p_open boolean, p_until timestamptz, p_ai_credits integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update private.beta_settings
     set open = coalesce(p_open, open), until = p_until, ai_credits_monthly = coalesce(p_ai_credits, ai_credits_monthly),
         updated_at = now();
  perform private.beta_refresh();
end $$;

revoke execute on function public.admin_beta_settings(), public.admin_beta_set(boolean, timestamptz, integer)
  from public, anon;
grant execute on function public.admin_beta_settings(), public.admin_beta_set(boolean, timestamptz, integer)
  to authenticated;
