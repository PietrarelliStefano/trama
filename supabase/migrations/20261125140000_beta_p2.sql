-- Beta and admin dashboard, phase P2 (docs/BETA_ADMIN.md §10): features, the reports' inbox with replies, the
-- screenshot of a report (private bucket `feedback`), errors grouped by fingerprint, modules switched on from the
-- dashboard. Same rule as P1: only functions, only counts and timelines, only for the admin.

-- ── reports: status, reply, deletion, screenshot ────────────────────────

/** The inbox (§7.6): every report with who sent it, newest first; `p_status` null = all. */
create function public.admin_feedback(p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', f.id, 'userId', f.user_id,
      'name', coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), nullif(u.raw_user_meta_data ->> 'name', ''),
                       split_part(u.email, '@', 1)),
      'kind', f.kind, 'body', f.body, 'route', f.route, 'version', f.app_version, 'device', f.device,
      'screenshot', f.screenshot_path, 'status', f.status, 'reply', f.admin_reply,
      'at', f.created_at, 'updatedAt', f.updated_at) order by f.created_at desc)
    from public.feedback f join auth.users u on u.id = f.user_id
    where p_status is null or f.status = p_status
  ), '[]'::jsonb);
end $$;

/** Status and reply (the tester reads them in «Segnala»). */
create function public.admin_feedback_update(p_id uuid, p_status text, p_reply text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.feedback
  set status = p_status, admin_reply = nullif(btrim(coalesce(p_reply, '')), ''), updated_at = now()
  where id = p_id;
  if not found then raise exception 'segnalazione non trovata' using errcode = 'P0002'; end if;
end $$;

/** A report with personal data in it goes (§9). The screenshot is removed by the app from the bucket. */
create function public.admin_feedback_delete(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_path text;
begin
  perform private.require_admin();
  delete from public.feedback where id = p_id returning screenshot_path into v_path;
  if not found then raise exception 'segnalazione non trovata' using errcode = 'P0002'; end if;
  return v_path;
end $$;

/**
 * The screenshot of one's own report (decision 2): uploaded by the app to `feedback/<user>/<report>.jpg` after the
 * tester covered the names, then attached here. Only one's own report, only that path.
 */
create function public.attach_feedback_screenshot(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_path text := auth.uid()::text || '/' || p_id::text || '.jpg';
begin
  if auth.uid() is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  update public.feedback set screenshot_path = v_path, updated_at = now()
  where id = p_id and user_id = auth.uid() and screenshot_path is null;
  if not found then raise exception 'segnalazione non trovata' using errcode = 'P0002'; end if;
  return v_path;
end $$;

-- The private bucket, where Supabase's Storage exists (not in the local test database). The tester writes only
-- under their own folder, never reads back; the admin reads (signed URLs) and deletes.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage')
     and exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'storage' and c.relname = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('feedback', 'feedback', false, 2097152, array['image/jpeg'])
    on conflict (id) do nothing;
    execute $p$create policy feedback_upload on storage.objects for insert to authenticated
      with check (bucket_id = 'feedback' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy feedback_admin_read on storage.objects for select to authenticated
      using (bucket_id = 'feedback' and private.is_admin())$p$;
    execute $p$create policy feedback_admin_delete on storage.objects for delete to authenticated
      using (bucket_id = 'feedback' and private.is_admin())$p$;
  end if;
end $$;

-- The storage policies call is_admin as the signed-in user.
grant execute on function private.is_admin() to authenticated;

-- ── features (§7.4) ─────────────────────────────────────────────────────

/** For each event of the list: testers who used it in the period, times, median per tester who used it. */
create function public.admin_features(p_days integer default 28) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 28), 365)));
begin
  perform private.require_admin();
  return (
    with testers as (
      select b.user_id from public.beta_testers b
      where b.status <> 'left' and not exists (select 1 from private.admins a where a.user_id = b.user_id)
    ),
    per_user as (
      select e.name, e.user_id, count(*) as n from public.usage_events e
      where e.user_id in (select user_id from testers) and e.created_at > v_from
      group by e.name, e.user_id
    )
    select jsonb_build_object(
      'testers', (select count(*) from testers),
      'features', coalesce((
        select jsonb_agg(jsonb_build_object('name', c.name, 'users', coalesce(x.users, 0), 'total', coalesce(x.total, 0),
                                            'median', coalesce(x.median, 0)) order by coalesce(x.users, 0), c.name)
        from private.event_catalog c
        left join (
          select name, count(*) as users, sum(n) as total,
                 percentile_cont(0.5) within group (order by n) as median
          from per_user group by name
        ) x on x.name = c.name
        where private.meaningful(c.name)
      ), '[]'::jsonb)
    )
  );
end $$;

-- ── errors grouped (§7.7) ───────────────────────────────────────────────

/** Errors by fingerprint: message, times, testers hit, versions, pages, first and last time, the latest trace and
 * what that tester did in the five minutes before it. */
create function public.admin_errors(p_days integer default 7) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 90)));
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(g.r order by (g.r ->> 'last') desc)
    from (
      select jsonb_build_object(
        'fingerprint', c.fingerprint,
        'message', (array_agg(c.message order by c.created_at desc))[1],
        'n', count(*),
        'users', count(distinct c.user_id),
        'versions', coalesce(jsonb_agg(distinct c.app_version) filter (where c.app_version is not null), '[]'::jsonb),
        'routes', coalesce(jsonb_agg(distinct c.route) filter (where c.route is not null), '[]'::jsonb),
        'browsers', coalesce(jsonb_agg(distinct c.browser) filter (where c.browser is not null), '[]'::jsonb),
        'devices', coalesce(jsonb_agg(distinct c.device) filter (where c.device is not null), '[]'::jsonb),
        'first', (select min(x.created_at) from public.client_errors x where x.fingerprint = c.fingerprint),
        'last', max(c.created_at),
        'stack', (array_agg(c.stack order by c.created_at desc))[1],
        'trail', (
          select coalesce(jsonb_agg(jsonb_build_object('at', e.created_at, 'name', e.name, 'props', e.props, 'route', e.route)
                                    order by e.created_at), '[]'::jsonb)
          from (select (array_agg(c.user_id order by c.created_at desc))[1] as uid, max(c.created_at) as at) l
          cross join lateral (
            select * from public.usage_events u
            where u.user_id = l.uid and u.created_at between l.at - interval '5 minutes' and l.at
            order by u.created_at desc limit 8) e)
      ) as r
      from public.client_errors c
      where c.created_at > v_from
      group by c.fingerprint
    ) g
  ), '[]'::jsonb);
end $$;

-- ── modules from the dashboard ──────────────────────────────────────────

/**
 * Switches a module on for an organisation by hand (`source = 'manual'`, what was done in SQL until now), or with
 * `p_tier` null gives it back to the plan (the manual right goes, refresh_entitlements puts the free grants back).
 */
create function public.admin_grant(p_org uuid, p_module text, p_tier text, p_until timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.orgs o where o.id = p_org) then
    raise exception 'organizzazione non trovata' using errcode = 'P0002';
  end if;
  if p_tier is null then
    delete from public.entitlements where org_id = p_org and module = p_module and source = 'manual';
    perform private.refresh_entitlements(p_org);
    return;
  end if;
  insert into public.entitlements (org_id, module, tier, status, valid_until, source, updated_at)
  values (p_org, p_module, p_tier, 'active', p_until, 'manual', now())
  on conflict (org_id, module) do update
    set tier = excluded.tier, status = 'active', valid_until = excluded.valid_until, seats = null,
        source = 'manual', updated_at = now();
end $$;

-- ── the tester's card now names the organisations by id (to switch modules) ──

create or replace function public.admin_tester(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.beta_testers b where b.user_id = p_user) then
    raise exception 'tester non trovato' using errcode = 'P0002';
  end if;
  return (
    with teams as (select private.user_teams(p_user) as id)
    select jsonb_build_object(
      'profile', (select jsonb_build_object(
          'userId', b.user_id,
          'name', coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), nullif(u.raw_user_meta_data ->> 'name', ''),
                           split_part(u.email, '@', 1)),
          'email', u.email, 'cohort', b.cohort, 'source', b.source, 'status', b.status, 'note', b.admin_note,
          'joinedAt', b.joined_at, 'noticeSeenAt', b.notice_seen_at, 'optedOutAt', b.opted_out_at,
          'lastSignIn', u.last_sign_in_at)
        from public.beta_testers b join auth.users u on u.id = b.user_id where b.user_id = p_user),
      'orgs', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'kind', o.kind,
            'teams', coalesce((select jsonb_agg(t.name || ' ' || t.season order by t.name) from public.teams t
                               where t.org_id = o.id and t.id in (select id from teams)), '[]'::jsonb),
            'rights', coalesce((select jsonb_agg(jsonb_build_object('module', e.module, 'tier', e.tier, 'source', e.source,
                         'active', e.status in ('trialing', 'active', 'grace') and (e.valid_until is null or e.valid_until > now()))
                         order by e.module) from public.entitlements e where e.org_id = o.id), '[]'::jsonb)) order by o.name)
          from public.orgs o
          where exists (select 1 from public.members m where m.org_id = o.id and m.user_id = p_user and m.role in ('owner', 'coach', 'staff'))),
        '[]'::jsonb),
      'counts', jsonb_build_object(
        'players', (select count(*) from public.players p where p.team_id in (select id from teams)),
        'events', (select count(*) from public.events e where e.team_id in (select id from teams)),
        'sessions', (select count(*) from public.sessions s join public.events e on e.id = s.event_id
                     where e.team_id in (select id from teams)),
        'attendance', (select count(distinct a.event_id) from public.attendance a join public.events e on e.id = a.event_id
                       where e.team_id in (select id from teams)),
        'boards', (select count(*) from public.boards b where b.owner_id = p_user),
        'exports', (select count(*) from public.usage_events u where u.user_id = p_user and u.name = 'board.exported'),
        'ai', (select count(*) from public.ai_usage a where a.user_id = p_user),
        'staff', (select count(distinct m2.user_id) from public.members m
                  join public.members m2 on m2.org_id = m.org_id and m2.user_id <> p_user and m2.role in ('coach', 'staff', 'viewer')
                  where m.user_id = p_user and m.role = 'owner')),
      'steps', private.tester_steps(p_user),
      'heat', (select jsonb_agg(jsonb_build_object('day', d::date,
                 'n', (select count(*) from public.usage_events u where u.user_id = p_user and private.meaningful(u.name)
                         and private.rome_day(u.created_at) = d::date)) order by d)
               from generate_series(private.rome_day(now()) - 55, private.rome_day(now()), interval '1 day') d),
      'features', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'n', n) order by n desc, name) from (
          select u.name, count(*) as n from public.usage_events u
          where u.user_id = p_user and private.meaningful(u.name) group by u.name) f), '[]'::jsonb),
      'devices', coalesce((select jsonb_agg(jsonb_build_object('device', device, 'standalone', standalone, 'n', n) order by n desc) from (
          select u.device, u.standalone, count(*) as n from public.usage_events u
          where u.user_id = p_user and u.device is not null and u.created_at > now() - interval '56 days'
          group by u.device, u.standalone) d), '[]'::jsonb),
      'timeline', coalesce((select jsonb_agg(jsonb_build_object('at', created_at, 'name', name, 'props', props, 'route', route,
                                                               'device', device, 'session', session_id) order by created_at desc) from (
          select * from public.usage_events u where u.user_id = p_user and u.name <> 'page.view'
          order by u.created_at desc limit 200) t), '[]'::jsonb),
      'feedback', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'body', f.body, 'status', f.status,
                                                               'route', f.route, 'device', f.device, 'reply', f.admin_reply,
                                                               'at', f.created_at) order by f.created_at desc)
          from public.feedback f where f.user_id = p_user), '[]'::jsonb),
      'errors', coalesce((select jsonb_agg(jsonb_build_object('fingerprint', fingerprint, 'message', message, 'n', n, 'last', last)
                                           order by last desc) from (
          select c.fingerprint, max(c.message) as message, count(*) as n, max(c.created_at) as last
          from public.client_errors c where c.user_id = p_user and c.created_at > now() - interval '30 days'
          group by c.fingerprint) e), '[]'::jsonb)
    )
  );
end $$;

revoke execute on function public.admin_feedback(text), public.admin_feedback_update(uuid, text, text),
  public.admin_feedback_delete(uuid), public.attach_feedback_screenshot(uuid), public.admin_features(integer),
  public.admin_errors(integer), public.admin_grant(uuid, text, text, timestamptz)
  from public, anon;
grant execute on function public.admin_feedback(text), public.admin_feedback_update(uuid, text, text),
  public.admin_feedback_delete(uuid), public.attach_feedback_screenshot(uuid), public.admin_features(integer),
  public.admin_errors(integer), public.admin_grant(uuid, text, text, timestamptz)
  to authenticated;
