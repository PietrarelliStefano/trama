-- Invite-only beta, block 1bis (docs/BETA_INVITO.md §10): asking for an invitation from the site, without an account. A table of
-- its own beside the account's waiting list of block 1; the site's server calls `request_invite` with the public key and a
-- fingerprint of the visitor's IP (never the IP itself). Limits against spam in the database: 3 an hour per fingerprint and a
-- total an hour (`request_hourly_cap`, 30). The administrator sees one list (account and site, no doubles by address), invites
-- or dismisses from it; the app tells a person who already asked from the site that they are on the list.

alter table private.beta_settings
  add column request_hourly_cap integer not null default 30 check (request_hourly_cap between 0 and 10000);

create table private.invite_requests (
  email       text primary key
              check (email = lower(btrim(email)) and char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        text null check (role in ('coach', 'assistant', 'fitness', 'analyst', 'other')),
  category    text null check (category in ('grassroots', 'youth', 'u19', 'senior_amateur', 'other')),
  expectation text null check (expectation is null or char_length(expectation) <= 280),
  origin      text null check (origin is null or origin ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  privacy_at  timestamptz not null,
  status      text not null default 'waiting' check (status in ('waiting', 'invited', 'dismissed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- One row per accepted request, for the hourly limits; purged after 24 hours (private.beta_refresh, every hour).
create table private.invite_request_hits (
  client_hash text not null check (client_hash ~ '^[0-9a-f]{64}$'),
  at          timestamptz not null default now()
);
create index invite_request_hits_at on private.invite_request_hits (at);
create index invite_request_hits_client on private.invite_request_hits (client_hash, at);

revoke all on private.invite_requests, private.invite_request_hits from public, anon, authenticated;

-- ── from the site ───────────────────────────────────────────────────────

/**
 * A request from the site: `{ ok: true }` saved (or nothing to do because the address is already invited), `{ ok: false,
 * limited: true }` over a limit. The same answer for a new address and one already in: nobody learns who uses Trama. A new
 * request with the same address updates the fields and keeps the first date and the first origin.
 */
create function public.request_invite(p_email text, p_role text, p_category text, p_expectation text, p_origin text,
                                      p_client_hash text, p_privacy boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_hash  text := lower(btrim(coalesce(p_client_hash, '')));
  v_cap   integer;
begin
  if p_privacy is not true then
    raise exception 'per chiedere l''invito serve l''informativa privacy letta' using errcode = '23514';
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'indirizzo email non valido' using errcode = '22023';
  end if;
  if v_hash !~ '^[0-9a-f]{64}$' then raise exception 'richiesta non valida' using errcode = '22023'; end if;
  if p_role is not null and p_role not in ('coach', 'assistant', 'fitness', 'analyst', 'other') then
    raise exception 'ruolo non valido' using errcode = '22023';
  end if;
  if p_category is not null and p_category not in ('grassroots', 'youth', 'u19', 'senior_amateur', 'other') then
    raise exception 'categoria non valida' using errcode = '22023';
  end if;

  select s.request_hourly_cap into v_cap from private.beta_settings s;
  if (select count(*) from private.invite_request_hits h where h.client_hash = v_hash and h.at > now() - interval '1 hour') >= 3
     or (select count(*) from private.invite_request_hits h where h.at > now() - interval '1 hour') >= v_cap then
    return jsonb_build_object('ok', false, 'limited', true);
  end if;
  insert into private.invite_request_hits (client_hash) values (v_hash);

  if exists (select 1 from private.beta_invites i where i.email = v_email) then
    return jsonb_build_object('ok', true);
  end if;
  insert into private.invite_requests (email, role, category, expectation, origin, privacy_at)
  values (v_email, p_role, p_category, nullif(left(btrim(coalesce(p_expectation, '')), 280), ''),
          case when p_origin is null or btrim(p_origin) = '' then null else (private.beta_origin_of(p_origin)).origin end,
          now())
  on conflict (email) do update
    set role = excluded.role, category = excluded.category, expectation = excluded.expectation,
        origin = coalesce(private.invite_requests.origin, excluded.origin), privacy_at = now(), updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- ── the account (as in 20261204150000_beta_invite, with the requests from the site) ───────────────────────────────

create or replace function public.my_access() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user   uuid := auth.uid();
  v_email  text;
  v_mode   text;
  v_invite private.beta_invites;
  v_wait   private.beta_waitlist;
  v_req    private.invite_requests;
begin
  if v_user is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  select s.access_mode into v_mode from private.beta_settings s;
  select lower(btrim(u.email)) into v_email from auth.users u where u.id = v_user;
  if not exists (select 1 from private.beta_access a where a.user_id = v_user) then
    select * into v_invite from private.beta_invites i where i.email = v_email for update;
    if v_invite.email is not null then
      perform private.admit(v_user, 'invite', v_invite.cohort);
      update private.beta_invites set used_by = v_user, used_at = now() where email = v_invite.email and used_at is null;
    elsif exists (select 1 from private.admins a where a.user_id = v_user) then
      perform private.admit(v_user, 'admin');
    elsif v_mode = 'open' then
      perform private.admit(v_user, 'open');
    end if;
  end if;
  select * into v_wait from private.beta_waitlist w where w.user_id = v_user;
  if v_wait.user_id is null then
    select * into v_req from private.invite_requests r where r.email = v_email;
  end if;
  return jsonb_build_object(
    'admitted', private.is_admitted(v_user),
    'mode', v_mode,
    'player', exists (select 1 from public.members m where m.user_id = v_user and m.role in ('player', 'guardian')),
    'waitlist', case when v_wait.user_id is not null then jsonb_build_object('since', v_wait.created_at, 'status', v_wait.status)
                     when v_req.email is not null then jsonb_build_object('since', v_req.created_at, 'status', v_req.status)
                     else null end
  );
end $$;

-- ── administrator ───────────────────────────────────────────────────────

/** Marks as invited the waiting rows (account and site) of the addresses just invited. */
create function private.mark_invited(p_email text) returns void
language sql security definer set search_path = '' as $$
  update private.beta_waitlist set status = 'invited', updated_at = now()
   where lower(btrim(email)) = p_email and status <> 'invited';
  update private.invite_requests set status = 'invited', updated_at = now() where email = p_email and status <> 'invited';
$$;
revoke execute on function private.mark_invited(text) from public, anon, authenticated;

create or replace function public.admin_invite(p_emails text[], p_cohort text default 'ondata-1', p_note text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_added    text[] := '{}';
  v_existing text[] := '{}';
  v_email    text;
begin
  perform private.require_admin();
  foreach v_email in array coalesce(p_emails, '{}') loop
    v_email := lower(btrim(v_email));
    continue when v_email = '';
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      raise exception 'indirizzo non valido: %', v_email using errcode = '22023';
    end if;
    insert into private.beta_invites (email, cohort, note) values (v_email, coalesce(p_cohort, 'ondata-1'), p_note)
    on conflict (email) do nothing;
    if found then
      v_added := v_added || v_email;
      perform private.mark_invited(v_email);
    else
      v_existing := v_existing || v_email;
    end if;
  end loop;
  return jsonb_build_object('added', to_jsonb(v_added), 'existing', to_jsonb(v_existing));
end $$;

/**
 * The waiting list: the account rows (`kind = 'account'`) and the requests from the site (`kind = 'site'`, `userId` null) whose
 * address has no account row. Newest first.
 */
create or replace function public.admin_waitlist(p_role text default null, p_category text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(x.row order by x.created_at desc)
      from (
        select w.created_at,
               jsonb_build_object('kind', 'account', 'userId', w.user_id, 'email', w.email, 'role', w.role,
                                  'category', w.category, 'expectation', w.expectation, 'origin', w.origin,
                                  'status', w.status, 'createdAt', w.created_at, 'updatedAt', w.updated_at,
                                  'fromSite', exists (select 1 from private.invite_requests r
                                                       where r.email = lower(btrim(w.email)))) as row
          from private.beta_waitlist w
         where (p_role is null or w.role = p_role) and (p_category is null or w.category = p_category)
        union all
        select r.created_at,
               jsonb_build_object('kind', 'site', 'userId', null, 'email', r.email, 'role', r.role,
                                  'category', r.category, 'expectation', r.expectation, 'origin', r.origin,
                                  'status', r.status, 'createdAt', r.created_at, 'updatedAt', r.updated_at,
                                  'fromSite', true)
          from private.invite_requests r
         where not exists (select 1 from private.beta_waitlist w where lower(btrim(w.email)) = r.email)
           and (p_role is null or r.role = p_role) and (p_category is null or r.category = p_category)
      ) x), '[]'::jsonb);
end $$;

-- As in 20261204150000_beta_invite, marking the site's request of the same address too.
create or replace function public.admin_waitlist_invite(p_user uuid, p_cohort text default 'ondata-2') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
begin
  perform private.require_admin();
  select lower(btrim(w.email)) into v_email from private.beta_waitlist w where w.user_id = p_user;
  if v_email is null then raise exception 'non è in lista d''attesa' using errcode = '22023'; end if;
  insert into private.beta_invites (email, cohort, note) values (v_email, coalesce(p_cohort, 'ondata-2'), 'dalla lista d''attesa')
  on conflict (email) do nothing;
  perform private.mark_invited(v_email);
end $$;

/** Invites a request from the site: the address goes among the invited (the email with the link is sent by the dashboard). */
create function public.admin_request_invite(p_email text, p_cohort text default 'ondata-2') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  perform private.require_admin();
  if not exists (select 1 from private.invite_requests r where r.email = v_email) then
    raise exception 'nessuna richiesta con questo indirizzo' using errcode = '22023';
  end if;
  insert into private.beta_invites (email, cohort, note) values (v_email, coalesce(p_cohort, 'ondata-2'), 'richiesta dal sito')
  on conflict (email) do nothing;
  perform private.mark_invited(v_email);
end $$;

create function public.admin_request_dismiss(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update private.invite_requests set status = 'dismissed', updated_at = now() where email = lower(btrim(p_email));
end $$;

/** Deletes a request from the site (the person asked for it, §10 R22). */
create function public.admin_request_delete(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  delete from private.invite_requests where email = lower(btrim(p_email));
end $$;

/** The total of requests an hour from the site (a reel that spreads: raise it). */
create function public.admin_request_cap(p_cap integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_cap is null or p_cap < 0 or p_cap > 10000 then raise exception 'limite non valido' using errcode = '22023'; end if;
  update private.beta_settings set request_hourly_cap = p_cap, updated_at = now();
end $$;

-- As in 20261204150000_beta_invite, with the requests from the site and their hourly cap.
create or replace function public.admin_beta_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_build_object('open', s.open, 'until', s.until, 'aiCredits', s.ai_credits_monthly,
                                    'orgs', (select count(*) from private.beta_orgs),
                                    'accessMode', s.access_mode,
                                    'invites', (select count(*) from private.beta_invites),
                                    'invitesUsed', (select count(*) from private.beta_invites where used_at is not null),
                                    'waiting', (select count(*) from private.beta_waitlist where status = 'waiting')
                                             + (select count(*) from private.invite_requests r
                                                 where r.status = 'waiting'
                                                   and not exists (select 1 from private.beta_waitlist w
                                                                    where lower(btrim(w.email)) = r.email)),
                                    'requestCap', s.request_hourly_cap)
          from private.beta_settings s);
end $$;

-- ── every hour: as in 20261204110000_beta_rights, and the fingerprints older than 24 hours go ───────────────────────

create or replace function private.beta_refresh() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.refresh_entitlements(b.org_id) from private.beta_orgs b;
  delete from private.invite_request_hits where at < now() - interval '24 hours';
end $$;
revoke execute on function private.beta_refresh() from public, anon, authenticated;

-- ── privileges ──────────────────────────────────────────────────────────

revoke execute on function public.request_invite(text, text, text, text, text, text, boolean),
  public.admin_request_invite(text, text), public.admin_request_dismiss(text), public.admin_request_delete(text),
  public.admin_request_cap(integer)
  from public;
grant execute on function public.request_invite(text, text, text, text, text, text, boolean) to anon, authenticated;
revoke execute on function public.admin_request_invite(text, text), public.admin_request_dismiss(text),
  public.admin_request_delete(text), public.admin_request_cap(integer)
  from anon;
grant execute on function public.admin_request_invite(text, text), public.admin_request_dismiss(text),
  public.admin_request_delete(text), public.admin_request_cap(integer)
  to authenticated;
