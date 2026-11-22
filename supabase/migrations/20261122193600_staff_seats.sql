-- F11, staff seats (docs/TRAIN_STAGIONE_E_GIOCATORI.md §7, 22/11/2026): with Trama Train Pro a team has at most
-- `train.staff_seats` = 4 staff members (the head coach plus three), Club has no limit (-1), and without a Train limit
-- nothing is counted. A seat is a person with role owner, coach or staff on the team (team members and organisation-wide
-- members alike); viewers and players do not count. Checked when a member is added or promoted (accepting an invitation
-- included) and, counting the invitations still open, when an invitation is created.

-- Seats of a team: used (members, and open invitations when asked) and the limit (null = no limit).
create function private.staff_seats(p_team uuid, p_with_invites boolean default false)
returns table (used integer, seats integer)
language sql
stable
security definer
set search_path = ''
as $$
  with t as (select id, org_id from public.teams where id = p_team),
  lim as (select (private.limit_of(t.org_id, 'train', 'staff_seats') #>> '{}')::integer as v from t)
  select
    (select count(distinct m.user_id)::integer from public.members m, t
      where m.org_id = t.org_id and (m.team_id is null or m.team_id = t.id) and m.role in ('owner', 'coach', 'staff'))
    + case when p_with_invites then
        (select count(*)::integer from public.invites i
          where i.team_id = p_team and i.role in ('coach', 'staff') and i.accepted_at is null and i.revoked_at is null
            and i.expires_at > now())
      else 0 end,
    (select case when v is null or v < 0 then null else v end from lim)
$$;

create function private.members_seats_check() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
  s record;
begin
  if new.role not in ('owner', 'coach', 'staff') then return new; end if;
  -- Already holding a seat on the same teams: nothing changes.
  if tg_op = 'UPDATE' and old.role in ('owner', 'coach', 'staff') and old.team_id is not distinct from new.team_id
     and old.user_id = new.user_id then
    return new;
  end if;
  for t in select id, name from public.teams where org_id = new.org_id and (new.team_id is null or id = new.team_id) loop
    select * into s from private.staff_seats(t.id);
    -- The new row is not in the table yet (before trigger): it takes one more seat unless the person already has one.
    if s.seats is not null and s.used >= s.seats and not exists (
      select 1 from public.members m
      where m.org_id = new.org_id and m.user_id = new.user_id and m.id <> new.id
        and (m.team_id is null or m.team_id = t.id) and m.role in ('owner', 'coach', 'staff')
    ) then
      raise exception 'posti dello staff finiti per «%»: il piano Pro di Trama Train ne ha % per squadra', t.name, s.seats
        using errcode = '23514';
    end if;
  end loop;
  return new;
end $$;

create trigger members_seats_check before insert or update of role, team_id, user_id on public.members
  for each row execute function private.members_seats_check();

-- Invitations: the seat is counted as soon as the invitation exists (same rules as 20261121100000_staff_invites).
create or replace function public.create_invite(p_team uuid, p_role text, p_function text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := private.team_org(p_team);
  v_slug text;
  s record;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if v_org is null or not (private.is_org_member(v_org, array['owner']) or private.is_team_member(p_team, array['coach'])) then
    raise exception 'permessi insufficienti' using errcode = '42501';
  end if;
  if p_role not in ('coach', 'staff', 'viewer') then raise exception 'ruolo non valido' using errcode = '22023'; end if;
  if p_role in ('coach', 'staff') then
    select * into s from private.staff_seats(p_team, true);
    if s.seats is not null and s.used >= s.seats then
      raise exception 'posti dello staff finiti: il piano Pro di Trama Train ne ha % per squadra (contano anche gli inviti aperti)', s.seats
        using errcode = '23514';
    end if;
  end if;
  v_slug := substr(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_'), 1, 22);
  insert into public.invites (org_id, team_id, role, staff_function, slug) values (v_org, p_team, p_role, p_function, v_slug);
  return v_slug;
end $$;

-- For the Staff page: seats used (with open invitations) and the limit (null = no limit), for members of the team.
create function public.team_staff_seats(p_team uuid)
returns table (used integer, seats integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.used, s.seats from private.staff_seats(p_team, true) s
  where private.is_team_member(p_team, array['owner', 'coach', 'staff', 'viewer'])
$$;

revoke all on function private.staff_seats(uuid, boolean), private.members_seats_check() from public, anon, authenticated;
revoke all on function public.team_staff_seats(uuid) from public, anon;
grant execute on function public.team_staff_seats(uuid) to authenticated;
