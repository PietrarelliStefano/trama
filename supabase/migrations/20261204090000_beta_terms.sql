-- Terms of the public beta (docs/PIANO_BETA_PUBBLICA.md, block 1): at the first sign-in the app asks to accept the beta's
-- terms and the privacy notice (pages /termini-beta and /privacy of the site) and does not open without it. One row per
-- version accepted, with the time: when the terms change the app asks for the new version (TERMS_VERSION in apps/web).
-- Not reachable as a table through the API: my_terms and accept_terms only.

create table private.terms_acceptances (
  user_id     uuid not null references auth.users (id) on delete cascade,
  version     text not null check (version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[a-z0-9-]{0,10}$'),
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);
revoke all on private.terms_acceptances from public, anon, authenticated;

/** The last version of the terms the signed-in user accepted, and when (null when never). */
create function public.my_terms() returns jsonb
language sql stable security definer set search_path = '' as $$
  select (select jsonb_build_object('version', t.version, 'acceptedAt', t.accepted_at)
            from private.terms_acceptances t
           where t.user_id = auth.uid()
           order by t.accepted_at desc, t.version desc
           limit 1)
$$;

/** Accepts a version of the terms (again: the first time is kept). */
create function public.accept_terms(p_version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'accesso richiesto' using errcode = '42501'; end if;
  perform private.ensure_tester(auth.uid());
  insert into private.terms_acceptances (user_id, version) values (auth.uid(), p_version)
  on conflict (user_id, version) do nothing;
end $$;

revoke execute on function public.my_terms(), public.accept_terms(text) from public, anon;
grant execute on function public.my_terms(), public.accept_terms(text) to authenticated;
