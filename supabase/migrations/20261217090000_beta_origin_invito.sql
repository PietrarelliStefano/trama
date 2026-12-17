-- The bare `invito` is an invitation too (docs/BETA_INVITO.md §10): the dashboard's access email and the link to copy both carry
-- `da=invito` with no id, and beta_origin_of only recognised `invito-<id>`, so every invited tester was saved as 'altro' with
-- 'invito' as detail (found with the first tester of wave 1, 07/12). Same function, one more case; the rows already saved are fixed.

create or replace function private.beta_origin_of(p_da text, out origin text, out detail text)
language plpgsql immutable set search_path = '' as $$
declare
  v text := lower(btrim(coalesce(p_da, '')));
begin
  if v = '' then
    origin := 'diretto';
  elsif v in ('ig-bio', 'ig-reel', 'tiktok', 'yt', 'sito', 'passaparola') then
    origin := v;
  elsif v = 'invito' then
    origin := 'invito';
  elsif v ~ '^invito-[a-z0-9-]{1,32}$' then
    origin := 'invito';
    detail := substr(v, 8);
  else
    origin := 'altro';
    detail := nullif(left(regexp_replace(v, '[^a-z0-9_-]+', '', 'g'), 40), '');
  end if;
end $$;
revoke execute on function private.beta_origin_of(text) from public, anon, authenticated;

update public.beta_testers set origin = 'invito', origin_detail = null
 where origin = 'altro' and origin_detail = 'invito';
