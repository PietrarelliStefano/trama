-- Deletion of one's own account (docs/PIANO_CRITICITA.md, C7; decisions of Stefano of 27/11):
-- - the team data the user wrote in organisations that stay to other members remain, with the author left empty
--   (library exercises, ratings, evaluations, wellness entered, consents registered, week models, analyses sent
--   from Trama Match): the club does not lose work, the account is not named any more;
-- - the personal things go with the account: assistant chats, AI usage, beta data, personal boards (already
--   `on delete cascade`), shared links and invitations the user created, the field-mode log of their devices;
-- - an organisation where the user is the only member is deleted with everything in it (the app offers «Scarica i
--   miei dati» first); one where the user is the only owner while others are members refuses: ownership passes first.

-- ── the author left empty, or the row gone with the account ─────────────

-- A quick rating keeps the coach who gave it in its key: a key of its own instead, and the same three columns unique
-- (the field mode writes with `on conflict (event_id, player_id, rater)`), so the rater can be emptied.
alter table public.session_ratings drop constraint session_ratings_pkey;
alter table public.session_ratings add column id uuid not null default gen_random_uuid() primary key;
alter table public.session_ratings add constraint session_ratings_rater_unique unique (event_id, player_id, rater);

do $$
declare
  r record;
  v_con text;
begin
  for r in
    select * from (values
      ('consents', 'granted_by', 'set null'),
      ('consents', 'revoked_by', 'set null'),
      ('wellness', 'entered_by', 'set null'),
      ('drills', 'created_by', 'set null'),
      ('session_ratings', 'rater', 'set null'),
      ('evaluations', 'evaluator', 'set null'),
      ('match_analyses', 'sent_by', 'set null'),
      ('week_models', 'created_by', 'set null'),
      ('share_links', 'created_by', 'cascade'),
      ('invites', 'created_by', 'cascade'),
      ('client_ops', 'user_id', 'cascade')
    ) v(t, c, a)
  loop
    select con.conname into v_con
      from pg_constraint con
      join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
     where con.conrelid = format('public.%I', r.t)::regclass and con.contype = 'f'
       and con.confrelid = 'auth.users'::regclass and att.attname = r.c;
    if v_con is null then raise exception 'chiave verso auth.users non trovata: %.%', r.t, r.c; end if;
    execute format('alter table public.%I drop constraint %I', r.t, v_con);
    if r.a = 'set null' then execute format('alter table public.%I alter column %I drop not null', r.t, r.c); end if;
    execute format('alter table public.%I add constraint %I foreign key (%I) references auth.users (id) on delete %s',
                   r.t, v_con, r.c, r.a);
  end loop;
end $$;

-- The triggers that write the author (who is signed in) or keep it fixed let the database empty it when the
-- account is deleted: the column goes to null and the account no longer exists (as `members_keep_owner` does).

create or replace function private.wellness_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Rome')::date;
begin
  if tg_op = 'UPDATE' and new.entered_by is null and old.entered_by is not null
     and not exists (select 1 from auth.users u where u.id = old.entered_by) then
    return new;
  end if;
  new.entered_by := auth.uid();
  new.entered_at := now();
  if new.day > today then
    raise exception 'il benessere non si inserisce per un giorno futuro' using errcode = '23514';
  end if;
  if new.source = 'player' and new.day < today - 1 then
    raise exception 'il giocatore inserisce il benessere di oggi o di ieri' using errcode = '23514';
  end if;
  return new;
end $$;

create or replace function private.consents_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.granted_by := auth.uid();
    new.granted_at := now();
    new.revoked_at := null;
    new.revoked_by := null;
    return new;
  end if;
  -- The account that registered or revoked it was deleted: the record stays, without that account.
  if (new.player_id, new.kind, new.granted_as, new.policy_version, new.granted_at, new.revoked_at)
       is not distinct from (old.player_id, old.kind, old.granted_as, old.policy_version, old.granted_at, old.revoked_at)
     and ((new.granted_by is null and old.granted_by is not null
           and not exists (select 1 from auth.users u where u.id = old.granted_by))
       or (new.revoked_by is null and old.revoked_by is not null
           and not exists (select 1 from auth.users u where u.id = old.revoked_by)))
     and (new.granted_by is not distinct from old.granted_by or new.granted_by is null)
     and (new.revoked_by is not distinct from old.revoked_by or new.revoked_by is null) then
    return new;
  end if;
  if (new.player_id, new.kind, new.granted_by, new.granted_as, new.policy_version, new.granted_at)
     is distinct from (old.player_id, old.kind, old.granted_by, old.granted_as, old.policy_version, old.granted_at)
     or old.revoked_at is not null or new.revoked_at is null then
    raise exception 'un consenso si può solo revocare' using errcode = '23514';
  end if;
  new.revoked_at := now();
  new.revoked_by := auth.uid();
  return new;
end $$;

create or replace function private.ratings_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.rater is null and old.rater is not null
     and not exists (select 1 from auth.users u where u.id = old.rater) then
    return new;
  end if;
  if private.player_team(new.player_id) is distinct from private.event_team(new.event_id) then
    raise exception 'il giocatore non è della squadra della seduta' using errcode = '23514';
  end if;
  new.rater := auth.uid();
  return new;
end $$;

create or replace function private.evaluations_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from jsonb_each(new.scores) s
             where jsonb_typeof(s.value) <> 'number' or (s.value)::numeric not in (1, 2, 3, 4, 5)) then
    raise exception 'i voti della valutazione vanno da 1 a 5' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    new.evaluator := auth.uid();
  elsif not (new.evaluator is null and old.evaluator is not null
             and not exists (select 1 from auth.users u where u.id = old.evaluator)) then
    new.evaluator := old.evaluator;
  end if;
  return new;
end $$;

create or replace function private.drills_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  if not (new.created_by is null and old.created_by is not null
          and not exists (select 1 from auth.users u where u.id = old.created_by)) then
    new.created_by := old.created_by;
  end if;
  new.org_id := old.org_id;
  return new;
end $$;

-- ── delete_my_account ───────────────────────────────────────────────────

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_name text;
begin
  if v_user is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  -- The only owner of an organisation that has other members: ownership passes first.
  select o.name into v_name
    from public.orgs o
   where exists (select 1 from public.members m where m.org_id = o.id and m.user_id = v_user and m.role = 'owner')
     and not exists (select 1 from public.members m where m.org_id = o.id and m.role = 'owner' and m.user_id <> v_user)
     and exists (select 1 from public.members m where m.org_id = o.id and m.user_id <> v_user)
   limit 1;
  if v_name is not null then
    raise exception 'sei l''unico proprietario di «%»: passa la proprietà a un altro membro prima di eliminare l''account', v_name
      using errcode = '23514';
  end if;
  -- Organisations with no other member go with the account (teams, squad, calendar, sessions, library).
  delete from public.orgs o
   where exists (select 1 from public.members m where m.org_id = o.id and m.user_id = v_user)
     and not exists (select 1 from public.members m where m.org_id = o.id and m.user_id <> v_user);
  -- The rest follows the keys: memberships, chats, AI usage, beta data, boards, links, invitations (cascade);
  -- the team data left to the others keep no author (set null).
  delete from auth.users where id = v_user;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
