-- Where a tester came from (docs/PIANO_BETA_PUBBLICA.md, block 3): the site passes `?da=` to «Entra gratis», the app keeps it
-- until the first sign-in and calls beta_origin once. A label among a few fixed ones, tied to the tester like the measuring of use
-- (docs/BETA_ADMIN.md B7): never saved for those who object, and deleted when they object later.
-- Values: ig-bio, ig-reel, tiktok, yt, sito, passaparola as they are; invito-<id> → 'invito' with the id as detail; anything
-- else → 'altro' with the cleaned text (up to 40 characters) as detail; nothing → 'diretto'. With the link by email the value
-- travels also in the user's metadata (`da`), so it survives the email's link opening in another browser.

alter table public.beta_testers
  add column origin        text null check (origin in ('ig-bio', 'ig-reel', 'tiktok', 'yt', 'sito', 'passaparola', 'invito',
                                                         'altro', 'diretto')),
  add column origin_detail text null check (origin_detail is null or origin_detail ~ '^[a-z0-9_-]{1,40}$'),
  -- When the origin was decided (saved, or not saved because of the objection); null = not yet: it is decided only once.
  add column origin_at     timestamptz null;

-- The accounts that exist already came before the public beta: decided, with no origin.
update public.beta_testers set origin_at = now() where origin_at is null;

/** The label and its detail for a raw `da` (null or blank = 'diretto'). */
create function private.beta_origin_of(p_da text, out origin text, out detail text)
language plpgsql immutable set search_path = '' as $$
declare
  v text := lower(btrim(coalesce(p_da, '')));
begin
  if v = '' then
    origin := 'diretto';
  elsif v in ('ig-bio', 'ig-reel', 'tiktok', 'yt', 'sito', 'passaparola') then
    origin := v;
  elsif v ~ '^invito-[a-z0-9-]{1,32}$' then
    origin := 'invito';
    detail := substr(v, 8);
  else
    origin := 'altro';
    detail := nullif(left(regexp_replace(v, '[^a-z0-9_-]+', '', 'g'), 40), '');
  end if;
end $$;
revoke execute on function private.beta_origin_of(text) from public, anon, authenticated;

/**
 * Saves the signed-in tester's origin, once: the argument, or the `da` of the email sign-in's metadata. Nothing is saved for
 * those who object to the measuring.
 */
create function public.beta_origin(p_da text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_tester public.beta_testers;
  v_raw    text;
  v_origin text;
  v_detail text;
begin
  if auth.uid() is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  v_tester := private.ensure_tester(auth.uid());
  if v_tester.origin_at is not null then return; end if;
  if v_tester.opted_out_at is not null then
    update public.beta_testers set origin_at = now() where user_id = auth.uid();
    return;
  end if;
  v_raw := coalesce(nullif(btrim(left(p_da, 200)), ''),
                    (select nullif(btrim(left(u.raw_user_meta_data ->> 'da', 200)), '') from auth.users u where u.id = auth.uid()));
  select o.origin, o.detail into v_origin, v_detail from private.beta_origin_of(v_raw) o;
  update public.beta_testers set origin = v_origin, origin_detail = v_detail, origin_at = now() where user_id = auth.uid();
end $$;

/** The right to object (BETA_ADMIN B7), now also deleting the origin already saved. */
create or replace function public.beta_set_opt_out(p_out boolean) returns void
language sql security definer set search_path = '' as $$
  select private.ensure_tester(auth.uid());
  update public.beta_testers
     set opted_out_at = case when p_out then coalesce(opted_out_at, now()) end,
         origin = case when p_out then null else origin end,
         origin_detail = case when p_out then null else origin_detail end,
         origin_at = case when p_out then coalesce(origin_at, now()) else origin_at end
   where user_id = auth.uid();
$$;

revoke execute on function public.beta_origin(text) from public, anon;
grant execute on function public.beta_origin(text) to authenticated;

-- ── the admin and the Monday email ───────────────────────────────────────
-- The functions of P1–P3 stay as they are, moved to `private`; the public ones add the origin to what they return.

alter function public.admin_testers() set schema private;
alter function private.admin_testers() rename to admin_testers_base;
revoke execute on function private.admin_testers_base() from public, anon, authenticated;

/** admin_testers() of P1 with `origin` and `originDetail` on each row. */
create function public.admin_testers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(r.value || jsonb_build_object('origin', b.origin, 'originDetail', b.origin_detail) order by r.ord)
    from jsonb_array_elements(private.admin_testers_base()) with ordinality r(value, ord)
    left join public.beta_testers b on b.user_id = (r.value ->> 'userId')::uuid
  ), '[]'::jsonb);
end $$;

alter function public.admin_tester(uuid) set schema private;
alter function private.admin_tester(uuid) rename to admin_tester_base;
revoke execute on function private.admin_tester_base(uuid) from public, anon, authenticated;

/** admin_tester() of P2 with the origin in the profile. */
create function public.admin_tester(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  v := private.admin_tester_base(p_user);
  return jsonb_set(v, '{profile}', coalesce(v -> 'profile', '{}'::jsonb) || (
    select jsonb_build_object('origin', b.origin, 'originDetail', b.origin_detail)
    from public.beta_testers b where b.user_id = p_user));
end $$;

alter function public.beta_digest() set schema private;
alter function private.beta_digest() rename to beta_digest_base;
revoke execute on function private.beta_digest_base() from public, anon, authenticated, service_role;

/** beta_digest() of P3 with the testers who joined in the week counted by origin (unknown when not saved). */
create function public.beta_digest() returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.beta_digest_base() || jsonb_build_object('newByOrigin', coalesce((
    select jsonb_object_agg(o, n) from (
      select coalesce(b.origin, 'sconosciuta') as o, count(*) as n
      from public.beta_testers b
      where b.joined_at > now() - interval '7 days' and b.status <> 'left'
        and not exists (select 1 from private.admins a where a.user_id = b.user_id)
      group by 1) x), '{}'::jsonb))
$$;

revoke execute on function public.admin_testers(), public.admin_tester(uuid), public.beta_digest() from public, anon;
grant execute on function public.admin_testers(), public.admin_tester(uuid) to authenticated;
revoke execute on function public.beta_digest() from authenticated;
grant execute on function public.beta_digest() to service_role;
