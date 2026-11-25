-- Beta, phase P3 (docs/BETA_ADMIN.md §10): the question in the app after 14 days («Quanto ti mancherebbe Trama?»,
-- 1–5 and why) and the weekly summary for the admin, which a Vercel cron sends by email (api/beta-digest.ts) with
-- the project's secret key: the only function here that the service role, and only it, can call.

-- ── the question ────────────────────────────────────────────────────────

alter table public.beta_testers
  add column survey_dismissed_at timestamptz null,
  add column survey_dismissals smallint not null default 0 check (survey_dismissals between 0 and 10);

create table public.beta_answers (
  user_id    uuid not null references auth.users (id) on delete cascade,
  question   text not null check (question in ('miss')),
  score      smallint not null check (score between 1 and 5),
  reason     text null check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  primary key (user_id, question)
);
alter table public.beta_answers enable row level security;
revoke all on public.beta_answers from anon, authenticated;

/**
 * Whether to ask the question now: an active tester, entered at least 14 days ago, who used Trama at least once,
 * has not answered, put it off fewer than 3 times and not in the last 7 days. Never the admin.
 */
create function private.survey_due(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.beta_testers b
    where b.user_id = p_user and b.status = 'active'
      and b.joined_at <= now() - interval '14 days'
      and b.survey_dismissals < 3
      and (b.survey_dismissed_at is null or b.survey_dismissed_at <= now() - interval '7 days')
      and not exists (select 1 from public.beta_answers a where a.user_id = p_user and a.question = 'miss')
      and exists (select 1 from public.usage_events e where e.user_id = p_user and private.meaningful(e.name))
  ) and not private.is_admin()
$$;
revoke execute on function private.survey_due(uuid) from public, anon, authenticated;

create or replace function public.my_beta() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.beta_testers;
begin
  if auth.uid() is null then return null; end if;
  v := private.ensure_tester(auth.uid());
  return jsonb_build_object('admin', private.is_admin(), 'noticeSeen', v.notice_seen_at is not null,
                            'optedOut', v.opted_out_at is not null, 'survey', private.survey_due(auth.uid()));
end $$;

create function public.answer_survey(p_score integer, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  perform private.ensure_tester(auth.uid());
  insert into public.beta_answers (user_id, question, score, reason)
  values (auth.uid(), 'miss', p_score, nullif(btrim(coalesce(p_reason, '')), ''))
  on conflict (user_id, question) do update set score = excluded.score, reason = excluded.reason, created_at = now();
end $$;

create function public.dismiss_survey() returns void
language sql security definer set search_path = '' as $$
  select private.ensure_tester(auth.uid());
  update public.beta_testers
  set survey_dismissed_at = now(), survey_dismissals = least(10, survey_dismissals + 1)
  where user_id = auth.uid();
$$;

/** The answers (§7.1): how many were asked, how many answered, the 1–5 distribution, the average, the reasons. */
create function public.admin_survey() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (
    with answers as (
      select a.*, coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), nullif(u.raw_user_meta_data ->> 'name', ''),
                           split_part(u.email, '@', 1)) as name
      from public.beta_answers a join auth.users u on u.id = a.user_id
      where a.question = 'miss' and not exists (select 1 from private.admins x where x.user_id = a.user_id)
    )
    select jsonb_build_object(
      'eligible', (select count(*) from public.beta_testers b
                   where b.status <> 'left' and b.joined_at <= now() - interval '14 days'
                     and not exists (select 1 from private.admins x where x.user_id = b.user_id)),
      'answered', (select count(*) from answers),
      'average', (select round(avg(score), 1) from answers),
      'distribution', (select jsonb_agg((select count(*) from answers where score = s) order by s) from generate_series(1, 5) s),
      'answers', coalesce((select jsonb_agg(jsonb_build_object('userId', user_id, 'name', name, 'score', score,
                                                               'reason', reason, 'at', created_at) order by created_at desc)
                           from answers), '[]'::jsonb)
    )
  );
end $$;

-- ── the weekly summary ──────────────────────────────────────────────────

/**
 * What the Monday email says (§10, P3): to whom (the admins' addresses), testers active this week and the week
 * before, who entered, who reached «settimana programmata», who stopped (same rule as the dashboard: entered over 7
 * days ago, under 3 active days in 14, no use for 10 days), new reports by kind, errors and new kinds of error, the
 * answers to the question. Names and counts only: never the text of a report.
 */
create function public.beta_digest() returns jsonb
language sql stable security definer set search_path = '' as $$
  with testers as (
    select b.user_id, b.joined_at, u.last_sign_in_at,
           coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), nullif(u.raw_user_meta_data ->> 'name', ''),
                    split_part(u.email, '@', 1)) as name
    from public.beta_testers b join auth.users u on u.id = b.user_id
    where b.status <> 'left' and not exists (select 1 from private.admins a where a.user_id = b.user_id)
  ),
  ev as (
    select e.user_id, e.created_at from public.usage_events e
    where e.user_id in (select user_id from testers) and private.meaningful(e.name) and e.created_at > now() - interval '14 days'
  ),
  act as (
    select t.*,
           greatest((select max(e.created_at) from public.usage_events e where e.user_id = t.user_id), t.last_sign_in_at) as last_seen,
           (select count(distinct private.rome_day(ev.created_at)) from ev where ev.user_id = t.user_id) as days14,
           (private.tester_steps(t.user_id) ->> 'weekPlanned')::timestamptz as week_planned
    from testers t
  )
  select jsonb_build_object(
    'to', coalesce((select jsonb_agg(u.email) from private.admins a join auth.users u on u.id = a.user_id
                    where u.email is not null), '[]'::jsonb),
    'testers', (select count(*) from testers),
    'active', (select count(distinct user_id) from ev where created_at > now() - interval '7 days'),
    'activePrev', (select count(distinct user_id) from ev where created_at <= now() - interval '7 days'),
    'newTesters', coalesce((select jsonb_agg(name order by joined_at) from act where joined_at > now() - interval '7 days'), '[]'::jsonb),
    'activated', coalesce((select jsonb_agg(name order by name) from act
                           where week_planned is not null
                             and not exists (select 1 from public.sessions s join public.events e on e.id = s.event_id
                                             where e.team_id in (select private.user_teams(act.user_id))
                                               and e.starts_at < now() - interval '14 days')
                             and week_planned > now() - interval '14 days'), '[]'::jsonb),
    'stopped', coalesce((select jsonb_agg(jsonb_build_object('name', name,
                           'days', case when last_seen is null then null else floor(extract(epoch from now() - last_seen) / 86400) end)
                           order by last_seen nulls first)
                         from act
                         where joined_at <= now() - interval '7 days' and days14 < 3
                           and (last_seen is null or last_seen <= now() - interval '10 days')), '[]'::jsonb),
    'feedbackNew', (select count(*) from public.feedback f where f.status = 'new'),
    'feedbackWeek', coalesce((select jsonb_object_agg(kind, n) from (
                      select f.kind, count(*) as n from public.feedback f
                      where f.created_at > now() - interval '7 days' group by f.kind) k), '{}'::jsonb),
    'errorsWeek', (select count(*) from public.client_errors c where c.created_at > now() - interval '7 days'),
    'errorKindsNew', (select count(*) from (
                        select c.fingerprint from public.client_errors c group by c.fingerprint
                        having min(c.created_at) > now() - interval '7 days') x),
    'answersWeek', (select count(*) from public.beta_answers a where a.created_at > now() - interval '7 days'),
    'average', (select round(avg(a.score), 1) from public.beta_answers a
                where not exists (select 1 from private.admins x where x.user_id = a.user_id))
  )
$$;

revoke execute on function public.beta_digest() from public, anon, authenticated;
grant execute on function public.beta_digest() to service_role;

revoke execute on function public.answer_survey(integer, text), public.dismiss_survey(), public.admin_survey()
  from public, anon;
grant execute on function public.answer_survey(integer, text), public.dismiss_survey(), public.admin_survey()
  to authenticated;
