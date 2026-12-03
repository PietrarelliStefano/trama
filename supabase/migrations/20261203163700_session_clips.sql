-- Corsia 6, G4 (docs/PIANO_GIOCATORI.md §6, MATCH_TRAIN_COLLEGAMENTO.md §3 and §6): short match clips attached to a
-- training session, behind the `clips` switch of G1.
--
-- - orgs.video_release_confirmed_at / _by: an owner declares that the club holds the filming releases
--   (confirm_video_release). Without it the clips are for the staff only.
-- - session_clips: 6 per session, 30 s, 25 MB, 3 GB per team; deleted 60 days after the session.
-- - Files in the private bucket `session-clips` at `org/event/id.mp4`. The staff uploads the file, then registers the row
--   with add_session_clip. The Storage policies repeat the rules of the table; the client asks signed URLs of 10 minutes.
-- - A player or guardian sees a clip only with both switches on (`players`, `clips`), the releases confirmed, the player
--   in the clip's group of the session and, for a minor, an active `video` consent.
-- - Expiry: an expired clip is hidden at once; api/clips-purge.ts (daily, secret key) reads clips_expired(), deletes the
--   files and confirms with clips_purged(), which removes the rows. A row deleted otherwise (by the staff, or with its
--   session) leaves its file path in private.clip_trash, so that no file stays behind.

alter table public.orgs
  add column video_release_confirmed_at timestamptz null,
  add column video_release_confirmed_by uuid null references auth.users (id) on delete set null;

create table public.session_clips (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.orgs (id) on delete cascade,
  event_id     uuid not null references public.events (id) on delete cascade,
  group_id     text not null default 'main' check (char_length(group_id) between 1 and 64),
  analysis_id  uuid null references public.match_analyses (id) on delete set null,
  principle_id uuid null references public.principles (id) on delete set null,
  title        text not null check (char_length(title) between 1 and 80),
  storage_path text not null unique,
  duration_s   smallint not null check (duration_s between 1 and 30),
  size_bytes   integer not null check (size_bytes between 1 and 25000000),
  sort         smallint not null default 0,
  uploaded_by  uuid null references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  delete_after date not null
);
create index session_clips_event on public.session_clips (event_id);
create index session_clips_expiry on public.session_clips (delete_after);

create table private.clip_trash (
  path text primary key,
  at   timestamptz not null default now()
);

create function private.clip_to_trash() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.clip_trash (path) values (old.storage_path) on conflict do nothing;
  return old;
end $$;
create trigger session_clips_trash after delete on public.session_clips
  for each row execute function private.clip_to_trash();

create function private.rome_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Rome')::date $$;

-- Staff who upload: owner, coach, or staff with the head coach, assistant or analyst function, of the team.
create function private.is_clip_staff(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m join public.teams t on t.org_id = m.org_id
    where t.id = p_team and m.user_id = auth.uid() and (m.team_id is null or m.team_id = p_team)
      and (m.role in ('owner', 'coach')
           or (m.role = 'staff' and m.staff_function in ('head_coach', 'assistant', 'analyst')))
  )
$$;

-- The group of the session a player is in (session/2 and later): the first extra group that lists them, otherwise the
-- group that takes the rest (the main one).
create function private.session_group_of(p_event uuid, p_player uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select g ->> 'id' from public.sessions s, jsonb_array_elements(coalesce(s.doc -> 'groups', '[]'::jsonb)) g
     where s.event_id = p_event and jsonb_typeof(g -> 'playerIds') = 'array' and g -> 'playerIds' ? p_player::text
     limit 1),
    (select g ->> 'id' from public.sessions s, jsonb_array_elements(coalesce(s.doc -> 'groups', '[]'::jsonb)) g
     where s.event_id = p_event and jsonb_typeof(g -> 'playerIds') is distinct from 'array'
     limit 1),
    'main')
$$;

-- Whether the signed-in user sees the clip: staff of the team, or a player / guardian under the rules above.
create function private.can_see_clip(c public.session_clips) returns boolean
language sql stable security definer set search_path = '' as $$
  select c.delete_after >= private.rome_today() and private.feature_on(c.org_id, 'clips') and (
    private.is_team_member(private.event_team(c.event_id), array['owner', 'coach', 'staff', 'viewer'])
    or (
      exists (select 1 from public.orgs o where o.id = c.org_id and o.video_release_confirmed_at is not null)
      and exists (
        select 1 from public.players p
        where p.team_id = private.event_team(c.event_id) and private.is_own_player(p.id)
          and private.session_group_of(c.event_id, p.id) = c.group_id
          and (private.is_adult(p.id) or private.has_consent(p.id, 'video'))
      )
    )
  )
$$;

create function private.can_read_clip_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.can_see_clip(c) from public.session_clips c where c.storage_path = p_path), false)
$$;

-- Upload allowed under `org/event/`: clip staff of the event's team, event of that organisation, switch on.
create function private.can_upload_clip_file(p_path text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_parts text[] := string_to_array(p_path, '/');
  v_org uuid;
  v_event uuid;
begin
  if array_length(v_parts, 1) <> 3 or v_parts[3] !~ '^[0-9a-f-]{36}\.mp4$' then return false; end if;
  begin
    v_org := v_parts[1]::uuid;
    v_event := v_parts[2]::uuid;
  exception when others then
    return false;
  end;
  return private.event_org(v_event) = v_org and private.feature_on(v_org, 'clips')
    and private.is_clip_staff(private.event_team(v_event));
end $$;

-- A file uploaded but never registered (limit reached, page closed) can be removed by who uploaded it.
create function private.can_drop_clip_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_upload_clip_file(p_path)
    and not exists (select 1 from public.session_clips c where c.storage_path = p_path)
$$;

alter table public.session_clips enable row level security;
create policy session_clips_select on public.session_clips for select to authenticated
  using (private.can_see_clip(session_clips));
create policy session_clips_delete on public.session_clips for delete to authenticated
  using (private.is_clip_staff(private.event_team(event_id)));
grant select, delete on public.session_clips to authenticated;

-- ── RPCs ────────────────────────────────────────────────────────────────

create function public.confirm_video_release(p_org uuid, p_confirmed boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org, array['owner']) then
    raise exception 'solo il proprietario della società conferma le liberatorie video' using errcode = '42501';
  end if;
  update public.orgs
  set video_release_confirmed_at = case when p_confirmed then now() end,
      video_release_confirmed_by = case when p_confirmed then auth.uid() end
  where id = p_org;
end $$;

create function public.video_release(p_org uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('confirmedAt', o.video_release_confirmed_at)
  from public.orgs o where o.id = p_org and private.is_org_member(o.id, array['owner', 'coach', 'staff', 'viewer'])
$$;

-- Registers a clip uploaded at `org/event/<p_id>.mp4`. Where Storage exists the size is read from the file.
create function public.add_session_clip(
  p_event uuid, p_id uuid, p_title text, p_group text, p_duration_s integer, p_size_bytes integer
) returns public.session_clips
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  v_org uuid;
  v_path text;
  v_size bigint := p_size_bytes;
  v_day date;
  r public.session_clips;
begin
  select * into e from public.events where id = p_event;
  if not found or not private.is_clip_staff(e.team_id) then
    raise exception 'permessi insufficienti' using errcode = '42501';
  end if;
  v_org := private.team_org(e.team_id);
  if not private.feature_on(v_org, 'clips') then
    raise exception 'i video nelle sedute non sono attivi per questa società' using errcode = '42501';
  end if;
  if e.kind <> 'training' then
    raise exception 'i video si allegano a una seduta di allenamento' using errcode = '23514';
  end if;
  if p_duration_s is null or p_duration_s not between 1 and 30 then
    raise exception 'un video dura al massimo 30 secondi' using errcode = '23514';
  end if;
  v_path := v_org || '/' || p_event || '/' || p_id || '.mp4';
  if to_regclass('storage.objects') is not null then
    execute $q$select (metadata ->> 'size')::bigint from storage.objects where bucket_id = 'session-clips' and name = $1$q$
      into v_size using v_path;
    if v_size is null then raise exception 'file del video non trovato' using errcode = 'P0002'; end if;
  end if;
  if v_size is null or v_size not between 1 and 25000000 then
    raise exception 'un video pesa al massimo 25 MB' using errcode = '23514';
  end if;
  if (select count(*) from public.session_clips where event_id = p_event) >= 6 then
    raise exception 'al massimo 6 video per seduta' using errcode = '23514';
  end if;
  if (select coalesce(sum(c.size_bytes), 0) from public.session_clips c join public.events x on x.id = c.event_id
      where x.team_id = e.team_id) + v_size > 3000000000 then
    raise exception 'spazio per i video della squadra esaurito (3 GB): elimina i video che non servono più' using errcode = '23514';
  end if;
  v_day := (e.starts_at at time zone 'Europe/Rome')::date;
  insert into public.session_clips (id, org_id, event_id, group_id, title, storage_path, duration_s, size_bytes, sort,
                                    uploaded_by, delete_after)
  values (p_id, v_org, p_event, coalesce(nullif(trim(p_group), ''), 'main'), trim(p_title), v_path, p_duration_s,
          v_size, (select count(*) from public.session_clips where event_id = p_event), auth.uid(), v_day + 60)
  returning * into r;
  return r;
end $$;

-- The player's sessions of the last 60 days and the next 7, with the clips they see, or why there are none.
create function public.my_session_clips(p_player uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_org uuid := private.player_org(p_player);
  v_reason text;
begin
  if not private.is_own_player(p_player) then
    raise exception 'permessi insufficienti' using errcode = '42501';
  end if;
  v_reason := case
    when not private.feature_on(v_org, 'clips') then 'off'
    when not exists (select 1 from public.orgs o where o.id = v_org and o.video_release_confirmed_at is not null)
      then 'release'
    when not (private.is_adult(p_player) or private.has_consent(p_player, 'video')) then 'consent'
  end;
  return jsonb_build_object('reason', v_reason, 'sessions', coalesce((
    select jsonb_agg(jsonb_build_object(
      'eventId', e.id, 'startsAt', e.starts_at, 'title', e.title, 'location', e.location,
      'clips', coalesce((
        select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'path', c.storage_path,
                                            'durationS', c.duration_s) order by c.sort, c.created_at)
        from public.session_clips c
        where c.event_id = e.id and v_reason is null and private.can_see_clip(c)), '[]'::jsonb)
    ) order by e.starts_at desc)
    from public.events e join public.players p on p.team_id = e.team_id
    where p.id = p_player and e.kind = 'training'
      and e.starts_at between now() - interval '60 days' and now() + interval '7 days'), '[]'::jsonb));
end $$;

-- For api/clips-purge.ts only: files to delete (expired clips and rows deleted otherwise).
create function public.clips_expired(p_limit integer default 200) returns setof text
language sql stable security definer set search_path = '' as $$
  (select storage_path from public.session_clips where delete_after < private.rome_today()
   union
   select path from private.clip_trash)
  limit greatest(1, least(p_limit, 1000))
$$;

create function public.clips_purged(p_paths text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  delete from public.session_clips where storage_path = any (p_paths) and delete_after < private.rome_today();
  delete from private.clip_trash where path = any (p_paths);
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.confirm_video_release(uuid, boolean), public.video_release(uuid),
  public.add_session_clip(uuid, uuid, text, text, integer, integer), public.my_session_clips(uuid),
  public.clips_expired(integer), public.clips_purged(text[]) from public, anon;
grant execute on function public.confirm_video_release(uuid, boolean), public.video_release(uuid),
  public.add_session_clip(uuid, uuid, text, text, integer, integer), public.my_session_clips(uuid) to authenticated;
revoke execute on function public.clips_expired(integer), public.clips_purged(text[]) from authenticated;
grant execute on function public.clips_expired(integer), public.clips_purged(text[]) to service_role;

revoke execute on function private.clip_to_trash(), private.rome_today(), private.is_clip_staff(uuid),
  private.session_group_of(uuid, uuid), private.can_see_clip(public.session_clips),
  private.can_read_clip_file(text), private.can_upload_clip_file(text), private.can_drop_clip_file(text) from public, anon;
-- The policies of the table and of Storage call these as the signed-in user.
grant execute on function private.rome_today(), private.is_clip_staff(uuid), private.can_see_clip(public.session_clips),
  private.can_read_clip_file(text), private.can_upload_clip_file(text), private.can_drop_clip_file(text) to authenticated;

-- The private bucket, where Supabase's Storage exists (not in the local test database).
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('session-clips', 'session-clips', false, 25000000, array['video/mp4'])
    on conflict (id) do nothing;
    execute $p$create policy session_clips_upload on storage.objects for insert to authenticated
      with check (bucket_id = 'session-clips' and private.can_upload_clip_file(name))$p$;
    execute $p$create policy session_clips_read on storage.objects for select to authenticated
      using (bucket_id = 'session-clips' and private.can_read_clip_file(name))$p$;
    execute $p$create policy session_clips_drop on storage.objects for delete to authenticated
      using (bucket_id = 'session-clips' and private.can_drop_clip_file(name))$p$;
  end if;
end $$;
