-- AI credits and the spending cap (25/11/2026; numbers from the business plan of the launch strategy, written
-- down in docs/ARCHITETTURA.md §4.3 and docs/TRAINMIND_SCORPORO.md §12.2). Replaces the daily limit of 80 requests:
-- - every request costs credits by kind (a question 1, a session 2, a week 4: `private.ai_kind_credits`);
-- - every person has a monthly allowance from the plan of the organisation (`plan_limits.ai_credits_monthly`, written
--   by the catalog of @trama/plans); a request that failed gives its credits back;
-- - what the free plan spends in a month has a cap in euro (`private.ai_settings.free_cap_eur`, 20 € to start),
--   counted on the larger of the estimate and the real cost, so paying users never lose the AI because of it;
-- - the admin (private.is_admin) has no limit and stays out of the cap;
-- - the real cost is recorded from the tokens of each request (input, output, cache), never the prompt or the answer.
-- The `ai_usage` table is no longer read or written from the API: only through ai_begin / ai_end (the function of
-- /api/ai) and my_ai_credits (the app). Migrations are only appended, never edited once applied.

-- ── settings (one row, changed by the admin) ────────────────────────────

create table private.ai_settings (
  id                       boolean primary key default true check (id),
  free_cap_eur             numeric(8, 2) not null default 20 check (free_cap_eur >= 0),
  -- What one credit costs on average (the estimate counted against the cap before the real cost is known).
  credit_eur               numeric(6, 4) not null default 0.075 check (credit_eur > 0),
  eur_per_usd              numeric(6, 4) not null default 0.95 check (eur_per_usd > 0),
  -- Prices of the model in use (the MODEL of apps/web/api/ai.ts), in dollars per million tokens.
  usd_per_mtok_input       numeric(8, 4) not null default 4 check (usd_per_mtok_input >= 0),
  usd_per_mtok_output      numeric(8, 4) not null default 20 check (usd_per_mtok_output >= 0),
  usd_per_mtok_cache_read  numeric(8, 4) not null default 0.20 check (usd_per_mtok_cache_read >= 0),
  usd_per_mtok_cache_write numeric(8, 4) not null default 5 check (usd_per_mtok_cache_write >= 0),
  updated_at               timestamptz not null default now()
);
insert into private.ai_settings default values;
revoke all on private.ai_settings from public, anon, authenticated;

-- ── ai_usage: credits, plan, cost ──────────────────────────────────────

alter table public.ai_usage
  add column credits            smallint not null default 1 check (credits between 0 and 10),
  add column plan               text null check (plan in ('free', 'pro', 'club', 'admin')),
  add column est_cost_eur       numeric(8, 4) not null default 0 check (est_cost_eur >= 0),
  add column cost_eur           numeric(8, 4) null check (cost_eur >= 0),
  add column input_tokens       integer null check (input_tokens >= 0),
  add column output_tokens      integer null check (output_tokens >= 0),
  add column cache_read_tokens  integer null check (cache_read_tokens >= 0),
  add column cache_write_tokens integer null check (cache_write_tokens >= 0),
  add column ok                 boolean null,
  add column settled_at         timestamptz null;
create index ai_usage_month on public.ai_usage (created_at, plan);

-- Only through the functions below: a row written by hand could lower one's own count or fill the cap of others.
drop policy if exists ai_usage_select on public.ai_usage;
drop policy if exists ai_usage_insert on public.ai_usage;
revoke all on public.ai_usage from anon, authenticated;

-- Credits of each kind of request, close to what it costs (a week proposed writes much more than a question).
create function private.ai_kind_credits(p_kind text) returns smallint
language sql immutable set search_path = '' as $$
  select case p_kind
    when 'chat' then 1 when 'exercise' then 1 when 'drawing' then 1
    when 'session' then 2 when 'adapt' then 2 when 'board' then 2 when 'review' then 2 when 'today' then 2
    when 'week' then 4
  end::smallint
$$;

-- Start of the current month and first day of the next one, in Rome's time zone (the rules of the database
-- reason in Rome's day: errors not to repeat in docs/STATO.md).
create function private.ai_month_start() returns timestamptz
language sql stable set search_path = '' as $$
  select date_trunc('month', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome'
$$;
create function private.ai_resets_on() returns date
language sql stable set search_path = '' as $$
  select (date_trunc('month', now() at time zone 'Europe/Rome') + interval '1 month')::date
$$;

-- The monthly credits a member of the organisation has: the best active plan of train or board that grants them
-- (-1 = unlimited). No plan with credits: 0 credits and no plan.
create function private.ai_allowance(p_org uuid, out plan text, out credits integer)
language sql stable set search_path = '' as $$
  select t.tier, t.credits
    from (select e.tier, (l.value #>> '{}')::int as credits
            from public.entitlements e
            join public.plan_limits l on l.module = e.module and l.tier = e.tier and l.key = 'ai_credits_monthly'
           where e.org_id = p_org
             and e.status in ('trialing', 'active', 'grace')
             and (e.valid_until is null or e.valid_until > now())) t
   order by case when t.credits = -1 then 2147483647 else t.credits end desc
   limit 1
$$;

-- What the free plan has spent this month, in euro: the real cost when known, never less than the estimate while
-- the request is open or went well; a failed request counts only what it really cost.
create function private.ai_free_spent() returns numeric
language sql stable set search_path = '' as $$
  select coalesce(sum(case when a.ok is false then coalesce(a.cost_eur, 0)
                           else greatest(a.est_cost_eur, coalesce(a.cost_eur, 0)) end), 0)
    from public.ai_usage a
   where a.plan = 'free' and a.created_at >= private.ai_month_start()
$$;

revoke execute on function private.ai_kind_credits(text), private.ai_month_start(), private.ai_resets_on(),
  private.ai_allowance(uuid), private.ai_free_spent() from public, anon, authenticated;

-- ── functions ───────────────────────────────────────────────────────────

-- Before calling the model (/api/ai, with the user's token): checks the credits of the month and, on the free plan,
-- the cap; writes the open request and returns its id. Refusals come back as { ok: false, reason } so the function can
-- tell the user why: needs_ai (no plan with credits), credits (allowance used), budget (cap of the free plan reached).
create function public.ai_begin(p_org uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user   uuid := auth.uid();
  v_cost   smallint := private.ai_kind_credits(p_kind);
  v_set    private.ai_settings;
  v_plan   text;
  v_allow  integer;
  v_used   integer;
  v_est    numeric;
  v_id     uuid;
  v_resets date := private.ai_resets_on();
begin
  if v_user is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  if v_cost is null then raise exception 'tipo di richiesta sconosciuto: %', p_kind using errcode = '22023'; end if;
  if p_org is null or not private.is_org_member(p_org, array['owner', 'coach', 'staff']) then
    raise exception 'non fai parte di questa organizzazione' using errcode = '42501';
  end if;
  select * into v_set from private.ai_settings;
  v_est := v_cost * v_set.credit_eur;
  -- One request at a time per person, so two at once cannot both pass the last credits.
  perform pg_advisory_xact_lock(hashtextextended('ai:' || v_user::text, 0));

  if private.is_admin() then
    insert into public.ai_usage (user_id, org_id, kind, credits, plan, est_cost_eur)
    values (v_user, p_org, p_kind, v_cost, 'admin', v_est) returning id into v_id;
    return jsonb_build_object('ok', true, 'id', v_id, 'admin', true);
  end if;

  select a.plan, a.credits into v_plan, v_allow from private.ai_allowance(p_org) a;
  if coalesce(v_allow, 0) = 0 then return jsonb_build_object('ok', false, 'reason', 'needs_ai'); end if;
  select coalesce(sum(a.credits), 0) into v_used from public.ai_usage a
   where a.user_id = v_user and a.created_at >= private.ai_month_start() and a.ok is not false;
  if v_allow <> -1 and v_used + v_cost > v_allow then
    return jsonb_build_object('ok', false, 'reason', 'credits', 'used', v_used, 'allowance', v_allow,
                              'resets', v_resets);
  end if;
  if v_plan = 'free' then
    perform pg_advisory_xact_lock(hashtextextended('ai:free-cap', 0));
    if private.ai_free_spent() + v_est > v_set.free_cap_eur then
      return jsonb_build_object('ok', false, 'reason', 'budget', 'resets', v_resets);
    end if;
  end if;

  insert into public.ai_usage (user_id, org_id, kind, credits, plan, est_cost_eur)
  values (v_user, p_org, p_kind, v_cost, v_plan, v_est) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'used', v_used + v_cost, 'allowance', v_allow,
                            'resets', v_resets);
end $$;

-- After the model answered (or failed): the tokens of the request and whether it went well. A failed request gives
-- its credits back. Once per request, only by who opened it; the cost is computed here from the prices of the
-- settings and kept within 8 times the estimate (a wrong count cannot fill the cap of the free plan).
create function public.ai_end(p_id uuid, p_ok boolean, p_input integer default 0, p_output integer default 0,
                              p_cache_read integer default 0, p_cache_write integer default 0) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_set  private.ai_settings;
  v_in   integer := least(greatest(coalesce(p_input, 0), 0), 2000000);
  v_out  integer := least(greatest(coalesce(p_output, 0), 0), 200000);
  v_cr   integer := least(greatest(coalesce(p_cache_read, 0), 0), 2000000);
  v_cw   integer := least(greatest(coalesce(p_cache_write, 0), 0), 2000000);
  v_cost numeric;
begin
  select * into v_set from private.ai_settings;
  v_cost := (v_in * v_set.usd_per_mtok_input + v_out * v_set.usd_per_mtok_output
             + v_cr * v_set.usd_per_mtok_cache_read + v_cw * v_set.usd_per_mtok_cache_write)
            / 1000000.0 * v_set.eur_per_usd;
  update public.ai_usage a
     set ok = coalesce(p_ok, false), input_tokens = v_in, output_tokens = v_out, cache_read_tokens = v_cr,
         cache_write_tokens = v_cw, cost_eur = round(least(v_cost, a.est_cost_eur * 8), 4), settled_at = now()
   where a.id = p_id and a.user_id = auth.uid() and a.settled_at is null;
end $$;

-- The credits of the month, for the app (the assistant shows how many are left).
create function public.my_ai_credits(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_plan  text;
  v_allow integer;
  v_used  integer;
begin
  if auth.uid() is null or p_org is null or not private.is_org_member(p_org) then
    raise exception 'non fai parte di questa organizzazione' using errcode = '42501';
  end if;
  select coalesce(sum(a.credits), 0) into v_used from public.ai_usage a
   where a.user_id = auth.uid() and a.created_at >= private.ai_month_start() and a.ok is not false;
  if private.is_admin() then
    return jsonb_build_object('admin', true, 'used', v_used, 'resets', private.ai_resets_on());
  end if;
  select a.plan, a.credits into v_plan, v_allow from private.ai_allowance(p_org) a;
  return jsonb_build_object('admin', false, 'plan', v_plan, 'allowance', v_allow, 'used', v_used,
                            'resets', private.ai_resets_on());
end $$;

-- For the admin dashboard (docs/BETA_ADMIN.md §4.3): what the AI cost this month, by plan, and the cap.
create function public.admin_ai_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_set private.ai_settings;
begin
  if not private.is_admin() then raise exception 'solo l''amministratore' using errcode = '42501'; end if;
  select * into v_set from private.ai_settings;
  return jsonb_build_object(
    'freeCapEur', v_set.free_cap_eur,
    'freeSpentEur', round(private.ai_free_spent(), 2),
    'resets', private.ai_resets_on(),
    'byPlan', coalesce((
      select jsonb_object_agg(p.plan, jsonb_build_object('requests', p.requests, 'users', p.users,
                                                          'credits', p.credits, 'costEur', p.cost))
        from (select coalesce(a.plan, 'other') as plan, count(*) as requests, count(distinct a.user_id) as users,
                     coalesce(sum(a.credits) filter (where a.ok is not false), 0) as credits,
                     round(coalesce(sum(a.cost_eur), 0), 2) as cost
                from public.ai_usage a
               where a.created_at >= private.ai_month_start()
               group by 1) p), '{}'::jsonb));
end $$;

-- The admin raises or lowers the cap of the free plan (0 = AI of the free plan off).
create function public.admin_ai_set_cap(p_eur numeric) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'solo l''amministratore' using errcode = '42501'; end if;
  if p_eur is null or p_eur < 0 or p_eur > 10000 then raise exception 'tetto non valido' using errcode = '22023'; end if;
  update private.ai_settings set free_cap_eur = p_eur, updated_at = now();
end $$;

revoke execute on function public.ai_begin(uuid, text), public.ai_end(uuid, boolean, integer, integer, integer, integer),
  public.my_ai_credits(uuid), public.admin_ai_overview(), public.admin_ai_set_cap(numeric) from public, anon;
grant execute on function public.ai_begin(uuid, text), public.ai_end(uuid, boolean, integer, integer, integer, integer),
  public.my_ai_credits(uuid), public.admin_ai_overview(), public.admin_ai_set_cap(numeric) to authenticated;
