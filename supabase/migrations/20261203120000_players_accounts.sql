-- Corsia 6, G1 (docs/PIANO_GIOCATORI.md §0, §3): accounts of players and guardians, behind a switch per organisation.
--
-- - private.org_features: switches written only from the SQL editor (no API privileges). No row = off. 'players' opens
--   the accounts of players and guardians (links, consents from the app, F3 from the players, call-up responses);
--   'clips' the clips in the sessions (G4).
-- - Off means as before the accounts existed: private.is_own_player answers no, and members with role player or
--   guardian count for nothing in is_org_member / is_team_member / is_member_of_team. Turning the switch off cuts every
--   access of players and guardians at once.
-- - private.policies: the version of the privacy notice that consents record. Only the current one is accepted;
--   'bozza-2026-12' (docs/INFORMATIVA_BOZZA.md) until the consultant approves a text.
-- - Minors (only the birth year is known): adult for sure = current year − birth year ≥ 19; an own account from 14 for
--   sure (≥ 15); the consents of a minor only from a guardian; no birth year = minor.
-- - player_invites: a link per player (player or guardian), 14 days, one person, within train.player_accounts_max.

-- ── switches and notice versions ───────────────────────────────────────

create table private.org_features (
  org_id     uuid not null references public.orgs (id) on delete cascade,
  feature    text not null check (feature in ('players', 'clips')),
  enabled_at timestamptz not null default now(),
  enabled_by text not null check (char_length(enabled_by) between 1 and 80),
  note       text null check (note is null or char_length(note) <= 300),
  primary key (org_id, feature)
);
revoke all on private.org_features from public, anon, authenticated;

create table private.policies (
  version      text primary key check (char_length(version) between 1 and 40),
  published_at timestamptz not null default now(),
  is_current   boolean not null default false
);
create unique index policies_one_current on private.policies (is_current) where is_current;
insert into private.policies (version, is_current) values ('bozza-2026-12', true);
revoke all on private.policies from public, anon, authenticated;

create function private.feature_on(p_org uuid, p_feature text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.org_features f where f.org_id = p_org and f.feature = p_feature)
$$;

create function private.current_policy() returns text
language sql stable security definer set search_path = '' as $$
  select version from private.policies where is_current
$$;

-- ── who is who, with the switch ────────────────────────────────────────

create or replace function private.is_org_member(p_org uuid, p_roles text[] default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.org_id = p_org and m.user_id = auth.uid() and (p_roles is null or m.role = any (p_roles))
      and (m.role not in ('player', 'guardian') or private.feature_on(m.org_id, 'players'))
  )
$$;

create or replace function private.is_team_member(p_team uuid, p_roles text[] default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m join public.teams t on t.org_id = m.org_id
    where t.id = p_team and m.user_id = auth.uid() and (m.team_id is null or m.team_id = p_team)
      and (p_roles is null or m.role = any (p_roles))
      and (m.role not in ('player', 'guardian') or private.feature_on(m.org_id, 'players'))
  )
$$;

create or replace function private.is_member_of_team(p_org uuid, p_team uuid, p_roles text[] default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.org_id = p_org and m.user_id = auth.uid() and (m.team_id is null or m.team_id = p_team)
      and (p_roles is null or m.role = any (p_roles))
      and (m.role not in ('player', 'guardian') or private.feature_on(m.org_id, 'players'))
  )
$$;

create or replace function private.is_own_player(p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.players p join public.teams t on t.id = p.team_id
    where p.id = p_player and private.feature_on(t.org_id, 'players')
      and (p.user_id = auth.uid()
           or exists (select 1 from public.player_guardians g where g.player_id = p.id and g.user_id = auth.uid()))
  )
$$;

-- Youngest possible age this year from the birth year (null without it).
create function private.player_min_age(p_player uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select extract(year from now() at time zone 'Europe/Rome')::integer - p.birth_year - 1
  from public.players p where p.id = p_player and p.birth_year is not null
$$;

create function private.is_adult(p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.player_min_age(p_player) >= 18, false)
$$;

-- ── invitations of players and guardians ───────────────────────────────

create table public.player_invites (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs (id) on delete cascade,
  team_id     uuid not null references public.teams (id) on delete cascade,
  player_id   uuid not null references public.players (id) on delete cascade,
  role        text not null check (role in ('player', 'guardian')),
  slug        text not null unique,
  expires_at  timestamptz not null default now() + interval '14 days',
  revoked_at  timestamptz null,
  accepted_by uuid null references auth.users (id) on delete set null,
  accepted_at timestamptz null,
  created_by  uuid null default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index player_invites_player on public.player_invites (player_id);

alter table public.player_invites enable row level security;
create policy player_invites_select on public.player_invites for select to authenticated
  using (private.is_team_member(team_id, array['owner', 'coach', 'staff']));
revoke all on public.player_invites from anon, authenticated;
grant select on public.player_invites to authenticated;

-- Players of a team that hold an account (own or of a guardian) or an open invitation.
create function private.player_accounts_used(p_team uuid, p_except uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.players p
  where p.team_id = p_team and p.id is distinct from p_except
    and (p.user_id is not null
         or exists (select 1 from public.player_guardians g where g.player_id = p.id)
         or exists (select 1 from public.player_invites i where i.player_id = p.id and i.accepted_at is null
                    and i.revoked_at is null and i.expires_at > now()))
$$;

-- Switches of an organisation that are on, for its members (the app hides buttons with it; the database decides).
create function public.org_features(p_org uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(f.feature order by f.feature), '{}') from private.org_features f
  where f.org_id = p_org and exists (select 1 from public.members m where m.org_id = p_org and m.user_id = auth.uid())
$$;

create function public.create_player_invite(p_player uuid, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid := private.player_team(p_player);
  v_org uuid := private.team_org(v_team);
  v_max integer;
  v_slug text;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if v_team is null or not private.is_team_member(v_team, array['owner', 'coach', 'staff']) then
    raise exception 'permessi insufficienti' using errcode = '42501';
  end if;
  if not private.feature_on(v_org, 'players') then
    raise exception 'gli account dei giocatori non sono attivi per questa società' using errcode = '42501';
  end if;
  if p_role not in ('player', 'guardian') then raise exception 'ruolo non valido' using errcode = '22023'; end if;
  if p_role = 'player' and coalesce(private.player_min_age(p_player), 0) < 14 then
    raise exception 'il giocatore ha un account suo solo da 14 anni (serve l''anno di nascita); invita un genitore'
      using errcode = '23514';
  end if;
  v_max := (private.limit_of(v_org, 'train', 'player_accounts_max') #>> '{}')::integer;
  if v_max is null then
    raise exception 'gli account dei giocatori richiedono Trama Train' using errcode = '42501';
  end if;
  if v_max >= 0 and private.player_accounts_used(v_team, p_player) >= v_max then
    raise exception 'account dei giocatori finiti: il piano ne ha % per squadra (contano anche gli inviti aperti)', v_max
      using errcode = '23514';
  end if;
  v_slug := substr(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_'), 1, 22);
  insert into public.player_invites (org_id, team_id, player_id, role, slug) values (v_org, v_team, p_player, p_role, v_slug);
  return v_slug;
end $$;

create function public.revoke_player_invite(p_slug text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.player_invites set revoked_at = now()
  where slug = p_slug and revoked_at is null and accepted_at is null
    and private.is_team_member(team_id, array['owner', 'coach', 'staff']);
  if not found then raise exception 'invito non trovato' using errcode = '42501'; end if;
end $$;

-- What an invitation is before accepting: team, first name and initial of the player, role. Null when not valid.
create function public.player_invite_info(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'team', t.name,
    'player', trim(coalesce(p.first_name || ' ', '') || left(p.last_name, 1) || '.'),
    'role', i.role,
    'expiresAt', i.expires_at)
  from public.player_invites i
  join public.teams t on t.id = i.team_id
  join public.players p on p.id = i.player_id
  where i.slug = p_slug and i.revoked_at is null and i.accepted_at is null and i.expires_at > now()
    and private.feature_on(i.org_id, 'players')
$$;

-- The signed-in user becomes the player (players.user_id) or a guardian of the player; returns the player id.
create function public.accept_player_invite(p_slug text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  i public.player_invites;
  v_user uuid := auth.uid();
  v_name text;
  v_owner uuid;
begin
  if v_user is null then raise exception 'accesso richiesto'; end if;
  select * into i from public.player_invites
  where slug = p_slug and revoked_at is null and accepted_at is null and expires_at > now() for update;
  if not found or not private.feature_on(i.org_id, 'players') then
    raise exception 'invito scaduto, già usato o revocato' using errcode = '22023';
  end if;
  if exists (select 1 from public.members m where m.org_id = i.org_id and m.user_id = v_user
             and (m.team_id is null or m.team_id = i.team_id) and m.role in ('owner', 'coach', 'staff', 'viewer')) then
    raise exception 'sei nello staff di questa squadra: per il giocatore usa un altro account' using errcode = '23514';
  end if;
  if i.role = 'player' then
    select user_id into v_owner from public.players where id = i.player_id for update;
    if v_owner is not null and v_owner <> v_user then
      raise exception 'il giocatore è già collegato a un altro account' using errcode = '23514';
    end if;
    update public.players set user_id = v_user where id = i.player_id;
  else
    insert into public.player_guardians (player_id, user_id) values (i.player_id, v_user) on conflict do nothing;
  end if;
  select email into v_name from auth.users where id = v_user;
  insert into public.members (org_id, team_id, user_id, role, display_name)
  values (i.org_id, i.team_id, v_user, i.role, v_name)
  on conflict (org_id, user_id, team_id) do nothing;
  update public.player_invites set accepted_by = v_user, accepted_at = now() where id = i.id;
  return i.player_id;
end $$;

-- Staff unlink an account from a player; the member row goes when the account has no other player in the team.
create function public.revoke_player_access(p_player uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid := private.player_team(p_player);
  v_org uuid := private.team_org(v_team);
begin
  if v_team is null or not private.is_team_member(v_team, array['owner', 'coach', 'staff']) then
    raise exception 'permessi insufficienti' using errcode = '42501';
  end if;
  update public.players set user_id = null where id = p_player and user_id = p_user;
  delete from public.player_guardians where player_id = p_player and user_id = p_user;
  if not exists (select 1 from public.players p where p.team_id = v_team and p.user_id = p_user)
     and not exists (select 1 from public.player_guardians g join public.players p on p.id = g.player_id
                     where p.team_id = v_team and g.user_id = p_user) then
    delete from public.members where org_id = v_org and team_id = v_team and user_id = p_user and role in ('player', 'guardian');
  end if;
end $$;

-- For the staff: per player of the team, linked accounts, open invitations and active consents.
create function public.player_accounts(p_team uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'playerId', p.id,
    'adult', private.is_adult(p.id),
    'minAge', private.player_min_age(p.id),
    'accounts', coalesce((
      select jsonb_agg(jsonb_build_object('userId', a.user_id, 'role', a.role, 'name', m.display_name) order by a.role)
      from (select p.user_id, 'player'::text as role where p.user_id is not null
            union all select g.user_id, 'guardian' from public.player_guardians g where g.player_id = p.id) a
      left join public.members m on m.org_id = t.org_id and m.team_id = p.team_id and m.user_id = a.user_id), '[]'::jsonb),
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object('slug', i.slug, 'role', i.role, 'expiresAt', i.expires_at) order by i.created_at)
      from public.player_invites i
      where i.player_id = p.id and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()), '[]'::jsonb),
    'consents', coalesce((
      select jsonb_agg(jsonb_build_object('kind', c.kind, 'grantedAs', c.granted_as, 'grantedAt', c.granted_at,
                                          'policyVersion', c.policy_version) order by c.kind)
      from public.consents c where c.player_id = p.id and c.revoked_at is null), '[]'::jsonb)
  ) order by p.last_name, p.first_name), '[]'::jsonb)
  from public.players p join public.teams t on t.id = p.team_id
  where p.team_id = p_team and private.is_team_member(p_team, array['owner', 'coach', 'staff'])
    and private.feature_on(t.org_id, 'players')
$$;

-- For the player's app: the players linked to me, with my role, whether adult for sure, and active consents.
create function public.my_players() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'playerId', p.id,
    'firstName', p.first_name,
    'lastName', p.last_name,
    'number', p.number,
    'teamId', t.id,
    'teamName', t.name,
    'orgId', t.org_id,
    'role', case when p.user_id = auth.uid() then 'player' else 'guardian' end,
    'adult', private.is_adult(p.id),
    'consents', coalesce((select jsonb_agg(jsonb_build_object('kind', c.kind, 'grantedAs', c.granted_as,
                                                              'grantedAt', c.granted_at, 'policyVersion', c.policy_version)
                                           order by c.kind)
                          from public.consents c where c.player_id = p.id and c.revoked_at is null), '[]'::jsonb),
    'policyVersion', private.current_policy()
  ) order by t.name, p.last_name), '[]'::jsonb)
  from public.players p join public.teams t on t.id = p.team_id
  where private.is_own_player(p.id)
$$;

-- ── consents from the app ──────────────────────────────────────────────

-- The player or guardian gives a consent; the database decides who they are. A minor's consents only from a guardian.
create function public.grant_consent(p_player uuid, p_kind text, p_policy_version text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_as text;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if not private.is_own_player(p_player) then raise exception 'permessi insufficienti' using errcode = '42501'; end if;
  if p_kind not in ('wellness', 'video') then raise exception 'consenso non valido' using errcode = '22023'; end if;
  if p_policy_version is distinct from private.current_policy() then
    raise exception 'l''informativa è cambiata: rileggila prima di dare il consenso' using errcode = '22023';
  end if;
  if exists (select 1 from public.player_guardians g where g.player_id = p_player and g.user_id = auth.uid()) then
    v_as := 'guardian';
  elsif private.is_adult(p_player) then
    v_as := 'player';
  else
    raise exception 'per un minore il consenso lo dà il genitore' using errcode = '42501';
  end if;
  select id into v_id from public.consents where player_id = p_player and kind = p_kind and revoked_at is null;
  if v_id is not null then return v_id; end if;
  insert into public.consents (player_id, kind, granted_as, policy_version)
  values (p_player, p_kind, v_as, p_policy_version) returning id into v_id;
  return v_id;
end $$;

-- Revoked in one tap by the adult player, a guardian, or the staff that sees wellness (as before, through the policy).
create function public.revoke_consent(p_player uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if not (
    exists (select 1 from public.player_guardians g where g.player_id = p_player and g.user_id = auth.uid()
            and private.is_own_player(p_player))
    or (private.is_own_player(p_player) and private.is_adult(p_player))
    or private.sees_wellness(private.player_team(p_player))
  ) then
    raise exception 'permessi insufficienti' using errcode = '42501';
  end if;
  update public.consents set revoked_at = now() where player_id = p_player and kind = p_kind and revoked_at is null;
end $$;

-- Players and guardians go through the functions (age and notice version); the staff records paper consents directly.
drop policy consents_insert on public.consents;
create policy consents_insert on public.consents for insert to authenticated
  with check (granted_as = 'staff' and private.sees_wellness(private.player_team(player_id)));
drop policy consents_revoke on public.consents;
create policy consents_revoke on public.consents for update to authenticated
  using (private.sees_wellness(private.player_team(player_id)))
  with check (private.sees_wellness(private.player_team(player_id)));

-- ── privileges ─────────────────────────────────────────────────────────

revoke execute on function private.feature_on(uuid, text), private.current_policy(), private.player_min_age(uuid),
  private.is_adult(uuid), private.player_accounts_used(uuid, uuid) from public, anon;
grant execute on function private.feature_on(uuid, text), private.current_policy(), private.player_min_age(uuid),
  private.is_adult(uuid) to authenticated;
revoke execute on function private.player_accounts_used(uuid, uuid) from authenticated;

revoke execute on function public.org_features(uuid), public.create_player_invite(uuid, text), public.revoke_player_invite(text),
  public.player_invite_info(text), public.accept_player_invite(text), public.revoke_player_access(uuid, uuid),
  public.player_accounts(uuid), public.my_players(), public.grant_consent(uuid, text, text), public.revoke_consent(uuid, text)
  from public, anon;
grant execute on function public.org_features(uuid), public.create_player_invite(uuid, text), public.revoke_player_invite(text),
  public.player_invite_info(text), public.accept_player_invite(text), public.revoke_player_access(uuid, uuid),
  public.player_accounts(uuid), public.my_players(), public.grant_consent(uuid, text, text), public.revoke_consent(uuid, text)
  to authenticated;
grant execute on function public.player_invite_info(text) to anon;
