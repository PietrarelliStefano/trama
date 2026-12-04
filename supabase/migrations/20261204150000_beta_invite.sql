-- Invite-only beta (docs/BETA_INVITO.md, lane 8, block 1): only invited accounts may create organisations, boards or AI
-- requests; the others can join a waiting list. The rest of the public beta (terms, email sign-in, origin, `beta` rights)
-- stays as in 20261204090000–20261204110000.
--
-- Choices beyond the specification (docs/STATO.md, 04/12/2026):
-- - an account is admitted when it has a row in private.beta_access, is an administrator, or the beta is `open`: a new account
--   can create its space at once in open mode, before the app asks my_access();
-- - staff who accept a team invitation are admitted (reason `staff`, cohort of whoever invited them); players and guardians
--   are not (they need no organisation of their own): my_access() says `player` so the app sends them to their pages;
-- - the access mode has its own function, admin_beta_access(mode), so admin_beta_set keeps its signature;
-- - a new organisation enters the beta when the beta is open (switch of 20261204110000) and its creator is admitted.

-- ── state ───────────────────────────────────────────────────────────────

alter table private.beta_settings
  add column access_mode text not null default 'invite' check (access_mode in ('invite', 'open'));

create table private.beta_invites (
  email      text primary key check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  cohort     text not null default 'ondata-1' check (cohort ~ '^[a-z0-9][a-z0-9-]{0,29}$'),
  note       text null check (note is null or char_length(note) <= 200),
  invited_at timestamptz not null default now(),
  used_by    uuid null references auth.users (id) on delete set null,
  used_at    timestamptz null
);

create table private.beta_access (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  admitted_at timestamptz not null default now(),
  reason      text not null check (reason in ('invite', 'admin', 'grandfathered', 'open', 'staff'))
);

create table private.beta_waitlist (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  role        text null check (role in ('coach', 'assistant', 'fitness', 'analyst', 'other')),
  category    text null check (category in ('grassroots', 'youth', 'u19', 'senior_amateur', 'other')),
  expectation text null check (expectation is null or char_length(expectation) <= 280),
  origin      text null check (origin is null or origin ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  status      text not null default 'waiting' check (status in ('waiting', 'invited', 'dismissed')),
  privacy_at  timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Every account that exists today stays in, as before the invitations (Stefano pauses them from the dashboard if needed).
insert into private.beta_access (user_id, admitted_at, reason)
select u.id, coalesce(u.created_at, now()), 'grandfathered' from auth.users u
on conflict do nothing;

-- ── who is admitted ─────────────────────────────────────────────────────

create function private.is_admitted(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and (
    exists (select 1 from private.beta_access a where a.user_id = p_user)
    or exists (select 1 from private.admins a where a.user_id = p_user)
    or (select s.access_mode = 'open' from private.beta_settings s)
  )
$$;
revoke execute on function private.is_admitted(uuid) from public, anon;
-- Policies call it as the signed-in user.
grant execute on function private.is_admitted(uuid) to authenticated;

/** Records the admission of an account (once) and makes its tester row say where it came from. */
create function private.admit(p_user uuid, p_reason text, p_cohort text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.beta_access (user_id, reason) values (p_user, p_reason) on conflict do nothing;
  if not found then return; end if;
  if p_cohort is not null then
    -- Only a tester still filed as spontaneous moves: a cohort set by the administrator stays.
    perform private.ensure_tester(p_user);
    update public.beta_testers set cohort = p_cohort, source = 'invited'
     where user_id = p_user and source = 'spontaneous';
  end if;
  update private.beta_waitlist set status = 'invited', updated_at = now() where user_id = p_user and status <> 'invited';
end $$;
revoke execute on function private.admit(uuid, text, text) from public, anon, authenticated;

/** Stops whoever is not admitted; an administrator or an account of the open beta is recorded, so it stays in later. */
create function private.require_admitted() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if exists (select 1 from private.beta_access a where a.user_id = v_user) then return; end if;
  if exists (select 1 from private.admins a where a.user_id = v_user) then
    perform private.admit(v_user, 'admin');
  elsif v_user is not null and (select s.access_mode = 'open' from private.beta_settings s) then
    perform private.admit(v_user, 'open');
  else
    raise exception 'Trama è in beta su invito: chiedi l''invito per entrare' using errcode = '42501';
  end if;
end $$;
revoke execute on function private.require_admitted() from public, anon, authenticated;

-- ── where the check applies ─────────────────────────────────────────────

-- As in 20261120120000_core, with the admission first: no organisation, no rights nor team data.
create or replace function public.create_org(p_name text, p_kind text default 'club') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
begin
  if auth.uid() is null then
    raise exception 'accesso richiesto' using errcode = '42501';
  end if;
  perform private.require_admitted();
  insert into public.orgs (name, kind, created_by) values (p_name, p_kind, auth.uid()) returning id into org;
  insert into public.members (org_id, user_id, role) values (org, auth.uid(), 'owner');
  return org;
end $$;

create or replace function public.ensure_personal_org(p_name text default 'Spazio personale') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
begin
  if auth.uid() is null then
    raise exception 'accesso richiesto' using errcode = '42501';
  end if;
  -- One at a time per user, so two tabs signing in together do not make two.
  perform pg_advisory_xact_lock(hashtext('personal_org:' || auth.uid()::text));
  select o.id into org from public.orgs o
    join public.members m on m.org_id = o.id and m.user_id = auth.uid() and m.role = 'owner'
    where o.kind = 'personal' and o.created_by = auth.uid()
    order by o.created_at limit 1;
  if org is null then
    org := public.create_org(p_name, 'personal');
  end if;
  return org;
end $$;

-- Personal boards exist without an organisation: a new one only for admitted accounts (restrictive, on top of boards_owner).
create policy boards_admitted on public.boards as restrictive
  for insert to authenticated
  with check (private.is_admitted(auth.uid()));

-- AI: the function of 20261125150000 (with the credits of 20261204110000) behind the admission, as a second barrier besides
-- the rights.
alter function public.ai_begin(uuid, text) rename to ai_begin_base;
alter function public.ai_begin_base(uuid, text) set schema private;
revoke execute on function private.ai_begin_base(uuid, text) from public, anon, authenticated;

create function public.ai_begin(p_org uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admitted();
  return private.ai_begin_base(p_org, p_kind);
end $$;
revoke execute on function public.ai_begin(uuid, text) from public, anon;
grant execute on function public.ai_begin(uuid, text) to authenticated;

-- As in 20261204110000_beta_rights: the beta's rights also need an admitted creator.
create or replace function private.orgs_grant_free() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select s.open from private.beta_settings s) and private.is_admitted(new.created_by) then
    insert into private.beta_orgs (org_id) values (new.id) on conflict do nothing;
  end if;
  perform private.refresh_entitlements(new.id);
  return new;
end $$;

-- As in 20261121100000_staff_invites, with the admission of whoever accepts (cohort of the tester who invited).
create or replace function public.accept_invite(p_slug text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  i public.invites;
  v_name text;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  select * into i from public.invites
  where slug = p_slug and revoked_at is null and accepted_at is null and expires_at > now() for update;
  if not found then raise exception 'invito scaduto, già usato o revocato' using errcode = '22023'; end if;
  select email into v_name from auth.users where id = auth.uid();
  if exists (select 1 from public.members where org_id = i.org_id and user_id = auth.uid() and team_id = i.team_id) then
    update public.members set role = i.role, staff_function = i.staff_function, display_name = coalesce(display_name, v_name)
    where org_id = i.org_id and user_id = auth.uid() and team_id = i.team_id and role <> 'owner';
  elsif not exists (select 1 from public.members where org_id = i.org_id and user_id = auth.uid() and role = 'owner') then
    insert into public.members (org_id, team_id, user_id, role, staff_function, display_name)
    values (i.org_id, i.team_id, auth.uid(), i.role, i.staff_function, v_name);
  end if;
  update public.invites set accepted_by = auth.uid(), accepted_at = now() where id = i.id;
  perform private.admit(auth.uid(), 'staff', (select t.cohort from public.beta_testers t where t.user_id = i.created_by));
  return i.team_id;
end $$;

-- ── what the app reads ──────────────────────────────────────────────────

/**
 * The signed-in account's access: admitted (recorded the first time a condition holds: invitation of its email,
 * administrator, open beta), the mode, whether it is a player or guardian, and its waiting-list row.
 */
create function public.my_access() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user   uuid := auth.uid();
  v_email  text;
  v_mode   text;
  v_invite private.beta_invites;
  v_wait   private.beta_waitlist;
begin
  if v_user is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  select s.access_mode into v_mode from private.beta_settings s;
  if not exists (select 1 from private.beta_access a where a.user_id = v_user) then
    select lower(btrim(u.email)) into v_email from auth.users u where u.id = v_user;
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
  return jsonb_build_object(
    'admitted', private.is_admitted(v_user),
    'mode', v_mode,
    'player', exists (select 1 from public.members m where m.user_id = v_user and m.role in ('player', 'guardian')),
    'waitlist', case when v_wait.user_id is null then null
                     else jsonb_build_object('since', v_wait.created_at, 'status', v_wait.status) end
  );
end $$;

/** Joins (or updates) the waiting list; the email is the account's, the origin the app's `?da=`. */
create function public.join_waitlist(p_role text, p_category text, p_expectation text, p_origin text, p_privacy boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user  uuid := auth.uid();
  v_email text;
begin
  if v_user is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  if private.is_admitted(v_user) then raise exception 'sei già dentro la beta' using errcode = '23514'; end if;
  if p_privacy is not true then
    raise exception 'per entrare in lista serve l''informativa privacy letta' using errcode = '23514';
  end if;
  select u.email into v_email from auth.users u where u.id = v_user;
  insert into private.beta_waitlist (user_id, email, role, category, expectation, origin)
  values (v_user, v_email, p_role, p_category, nullif(btrim(p_expectation), ''),
          case when p_origin is null or btrim(p_origin) = '' then null else (private.beta_origin_of(p_origin)).origin end)
  on conflict (user_id) do update
    set email = excluded.email, role = excluded.role, category = excluded.category, expectation = excluded.expectation,
        origin = coalesce(private.beta_waitlist.origin, excluded.origin), privacy_at = now(), updated_at = now();
end $$;

create function public.leave_waitlist() returns void
language sql security definer set search_path = '' as $$
  delete from private.beta_waitlist where user_id = auth.uid()
$$;

-- ── administrator ───────────────────────────────────────────────────────

create function public.admin_invites() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('email', i.email, 'cohort', i.cohort, 'note', i.note, 'invitedAt', i.invited_at,
                                        'usedAt', i.used_at, 'used', i.used_at is not null)
                     order by i.invited_at desc, i.email)
      from private.beta_invites i), '[]'::jsonb);
end $$;

/** Adds invitations (addresses cleaned, doubles ignored): returns the added and the ones already there. */
create function public.admin_invite(p_emails text[], p_cohort text default 'ondata-1', p_note text default null)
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
      -- Whoever is waiting with that address is marked as invited; the admission comes at the next sign-in.
      update private.beta_waitlist set status = 'invited', updated_at = now()
       where lower(btrim(email)) = v_email and status <> 'invited';
    else
      v_existing := v_existing || v_email;
    end if;
  end loop;
  return jsonb_build_object('added', to_jsonb(v_added), 'existing', to_jsonb(v_existing));
end $$;

/** Removes an invitation not used yet (an account that already came in stays admitted: to stop it, `paused`). */
create function public.admin_uninvite(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if exists (select 1 from private.beta_invites where email = lower(btrim(p_email)) and used_at is not null) then
    raise exception 'invito già usato: per fermare il tester mettilo in pausa' using errcode = '23514';
  end if;
  delete from private.beta_invites where email = lower(btrim(p_email));
end $$;

create function public.admin_waitlist(p_role text default null, p_category text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('userId', w.user_id, 'email', w.email, 'role', w.role, 'category', w.category,
                                        'expectation', w.expectation, 'origin', w.origin, 'status', w.status,
                                        'createdAt', w.created_at, 'updatedAt', w.updated_at)
                     order by w.created_at desc)
      from private.beta_waitlist w
     where (p_role is null or w.role = p_role) and (p_category is null or w.category = p_category)), '[]'::jsonb);
end $$;

/** Invites a person from the waiting list: their account's address goes among the invited, they enter at the next sign-in. */
create function public.admin_waitlist_invite(p_user uuid, p_cohort text default 'ondata-2') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
begin
  perform private.require_admin();
  select lower(btrim(w.email)) into v_email from private.beta_waitlist w where w.user_id = p_user;
  if v_email is null then raise exception 'non è in lista d''attesa' using errcode = '22023'; end if;
  insert into private.beta_invites (email, cohort, note) values (v_email, coalesce(p_cohort, 'ondata-2'), 'dalla lista d''attesa')
  on conflict (email) do nothing;
  update private.beta_waitlist set status = 'invited', updated_at = now() where user_id = p_user;
end $$;

create function public.admin_waitlist_dismiss(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update private.beta_waitlist set status = 'dismissed', updated_at = now() where user_id = p_user;
end $$;

/** Invite-only or open. Those admitted while it was open stay admitted. */
create function public.admin_beta_access(p_mode text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_mode not in ('invite', 'open') then raise exception 'modo non valido' using errcode = '22023'; end if;
  update private.beta_settings set access_mode = p_mode, updated_at = now();
end $$;

-- As in 20261204110000_beta_rights, with the access mode and the counts of invitations and waiting list.
create or replace function public.admin_beta_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_build_object('open', s.open, 'until', s.until, 'aiCredits', s.ai_credits_monthly,
                                    'orgs', (select count(*) from private.beta_orgs),
                                    'accessMode', s.access_mode,
                                    'invites', (select count(*) from private.beta_invites),
                                    'invitesUsed', (select count(*) from private.beta_invites where used_at is not null),
                                    'waiting', (select count(*) from private.beta_waitlist where status = 'waiting'))
          from private.beta_settings s);
end $$;

-- ── privileges ──────────────────────────────────────────────────────────

revoke all on private.beta_invites, private.beta_access, private.beta_waitlist from public, anon, authenticated;

revoke execute on function public.my_access(), public.join_waitlist(text, text, text, text, boolean), public.leave_waitlist(),
  public.admin_invites(), public.admin_invite(text[], text, text), public.admin_uninvite(text),
  public.admin_waitlist(text, text), public.admin_waitlist_invite(uuid, text), public.admin_waitlist_dismiss(uuid),
  public.admin_beta_access(text)
  from public, anon;
grant execute on function public.my_access(), public.join_waitlist(text, text, text, text, boolean), public.leave_waitlist(),
  public.admin_invites(), public.admin_invite(text[], text, text), public.admin_uninvite(text),
  public.admin_waitlist(text, text), public.admin_waitlist_invite(uuid, text), public.admin_waitlist_dismiss(uuid),
  public.admin_beta_access(text)
  to authenticated;
