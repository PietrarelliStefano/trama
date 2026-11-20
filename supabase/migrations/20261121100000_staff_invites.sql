-- Trama Train F11 (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F11): staff of a team joins with an invitation link
-- instead of the user id (no email service needed): the owner or a coach of the team creates it with the
-- access role (coach, staff, viewer) and the staff function; whoever opens it signed in becomes a member.
-- Links last 7 days, are used once and can be revoked. Members get a name to show (`display_name`, from the
-- account's email at acceptance), since the account table is not readable by the app.

alter table public.members add column display_name text null check (display_name is null or char_length(display_name) <= 120);

create table public.invites (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.orgs (id) on delete cascade,
  team_id        uuid not null references public.teams (id) on delete cascade,
  role           text not null check (role in ('coach', 'staff', 'viewer')),
  staff_function text null check (staff_function in ('head_coach', 'assistant', 'fitness', 'goalkeeping', 'analyst', 'team_manager')),
  slug           text not null unique,
  expires_at     timestamptz not null default now() + interval '7 days',
  revoked_at     timestamptz null,
  accepted_by    uuid null references auth.users (id) on delete set null,
  accepted_at    timestamptz null,
  created_by     uuid not null default auth.uid() references auth.users (id),
  created_at     timestamptz not null default now()
);

alter table public.invites enable row level security;
create policy invites_select on public.invites for select to authenticated
  using (private.is_org_member(org_id, array['owner']) or private.is_team_member(team_id, array['coach']));
revoke all on public.invites from anon, authenticated;
grant select on public.invites to authenticated;

create function public.create_invite(p_team uuid, p_role text, p_function text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := private.team_org(p_team);
  v_slug text;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if v_org is null or not (private.is_org_member(v_org, array['owner']) or private.is_team_member(p_team, array['coach'])) then
    raise exception 'permessi insufficienti' using errcode = '42501';
  end if;
  if p_role not in ('coach', 'staff', 'viewer') then raise exception 'ruolo non valido' using errcode = '22023'; end if;
  v_slug := substr(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_'), 1, 22);
  insert into public.invites (org_id, team_id, role, staff_function, slug) values (v_org, p_team, p_role, p_function, v_slug);
  return v_slug;
end $$;

create function public.revoke_invite(p_slug text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.invites set revoked_at = now()
  where slug = p_slug and revoked_at is null and accepted_at is null
    and (private.is_org_member(org_id, array['owner']) or private.is_team_member(team_id, array['coach']));
  if not found then raise exception 'invito non trovato' using errcode = '42501'; end if;
end $$;

-- What an invitation is (team, role, function) before accepting; null when not valid any more.
create function public.invite_info(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('team', t.name, 'role', i.role, 'staffFunction', i.staff_function, 'expiresAt', i.expires_at)
  from public.invites i join public.teams t on t.id = i.team_id
  where i.slug = p_slug and i.revoked_at is null and i.accepted_at is null and i.expires_at > now()
$$;

-- The signed-in user joins the team; returns the team id. An existing membership of the team is updated.
create function public.accept_invite(p_slug text) returns uuid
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
  return i.team_id;
end $$;

revoke execute on function public.create_invite(uuid, text, text), public.revoke_invite(text), public.invite_info(text),
  public.accept_invite(text) from public;
grant execute on function public.create_invite(uuid, text, text), public.revoke_invite(text), public.accept_invite(text) to authenticated;
grant execute on function public.invite_info(text) to anon, authenticated;
