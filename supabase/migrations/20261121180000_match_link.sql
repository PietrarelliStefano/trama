-- Match → Train link, the suite's side (docs/MATCH_TRAIN_COLLEGAMENTO.md §3–§4, without the clips, which wait for
-- the privacy review): the summary of an analysed match by principle and outcome (counts only: never video,
-- frames, tracks or player names), the mapping of Match's tags to principles, and the RPCs Trama Match calls.
-- Read by the organisation's staff; written only through the RPCs, by owner, coach, or staff with the function
-- analyst, head coach or assistant, while the organisation has `match`.

create table public.match_analyses (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.orgs (id) on delete cascade,
  team_id          uuid not null references public.teams (id) on delete cascade,
  event_id         uuid null references public.events (id) on delete set null,
  client_id        uuid not null,                       -- id of the analysis in Match: sending is idempotent
  opponent         text not null check (char_length(opponent) between 1 and 120),
  played_on        date not null,
  competition      text null check (competition is null or char_length(competition) <= 120),
  score_for        smallint null check (score_for between 0 and 99),
  score_against    smallint null check (score_against between 0 and 99),
  analyzed_minutes smallint not null check (analyzed_minutes between 1 and 150),
  app_version      text not null check (char_length(app_version) <= 40),
  sent_by          uuid not null references auth.users (id),
  sent_at          timestamptz not null default now(),
  unique (org_id, client_id)
);
create index match_analyses_team on public.match_analyses (team_id, played_on desc);

create table public.match_findings (
  analysis_id   uuid not null references public.match_analyses (id) on delete cascade,
  principle_id  uuid not null references public.principles (id) on delete cascade,
  outcome       text not null check (outcome in ('positive', 'negative', 'neutral')),
  clip_count    smallint not null check (clip_count >= 0),
  total_seconds integer not null check (total_seconds >= 0),
  minutes       smallint[] not null default '{}',     -- minute of play of each clip
  primary key (analysis_id, principle_id, outcome)
);

create table public.tag_principle_map (
  org_id          uuid not null references public.orgs (id) on delete cascade,
  match_tag       text not null check (char_length(match_tag) between 1 and 120),  -- lower case, spaces collapsed
  principle_id    uuid not null references public.principles (id) on delete cascade,
  default_outcome text null check (default_outcome in ('positive', 'negative', 'neutral')),
  updated_at      timestamptz not null default now(),
  primary key (org_id, match_tag, principle_id)
);

-- Who may send analyses and change the tag mapping.
create function private.can_send_match(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_module(p_org, 'match') and exists (
    select 1 from public.members m
    where m.org_id = p_org and m.user_id = auth.uid()
      and (m.role in ('owner', 'coach')
           or (m.role = 'staff' and m.staff_function in ('analyst', 'head_coach', 'assistant')))
  )
$$;
revoke execute on function private.can_send_match(uuid) from public, anon;
grant execute on function private.can_send_match(uuid) to authenticated;

alter table public.match_analyses enable row level security;
alter table public.match_findings enable row level security;
alter table public.tag_principle_map enable row level security;

create policy match_analyses_select on public.match_analyses for select to authenticated
  using (private.is_org_member(org_id, array['owner', 'coach', 'staff', 'viewer']));
create policy match_findings_select on public.match_findings for select to authenticated
  using (exists (select 1 from public.match_analyses a where a.id = analysis_id
                 and private.is_org_member(a.org_id, array['owner', 'coach', 'staff', 'viewer'])));
create policy tag_principle_map_select on public.tag_principle_map for select to authenticated
  using (private.is_org_member(org_id, array['owner', 'coach', 'staff', 'viewer']));
-- An analysis sent by mistake can be removed by who may send.
create policy match_analyses_delete on public.match_analyses for delete to authenticated
  using (private.can_send_match(org_id));

grant select, delete on public.match_analyses to authenticated;
grant select on public.match_findings, public.tag_principle_map to authenticated;

-- ── RPCs for Trama Match ────────────────────────────────────────────────

-- The game model and the tag mapping, with a version (latest change) so that Match downloads only when needed.
create function public.match_model(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org, array['owner', 'coach', 'staff', 'viewer']) then
    raise exception 'organizzazione non accessibile' using errcode = '42501';
  end if;
  if not private.has_module(p_org, 'match') then
    raise exception 'Trama Match non è attivo per questa organizzazione' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'schema', 'match-model/1',
    'org_id', p_org,
    'principles', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'parent_id', p.parent_id, 'phase', p.phase, 'name', p.name,
                                          'sort', p.sort) order by p.phase, p.sort, p.name)
      from public.principles p where p.org_id = p_org), '[]'::jsonb),
    'tags', coalesce((
      select jsonb_agg(jsonb_build_object('match_tag', t.match_tag, 'principle_id', t.principle_id,
                                          'default_outcome', t.default_outcome) order by t.match_tag)
      from public.tag_principle_map t where t.org_id = p_org), '[]'::jsonb),
    'teams', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'season', t.season) order by t.name)
      from public.teams t where t.org_id = p_org), '[]'::jsonb),
    'version', md5(coalesce((select string_agg(p.id::text || p.name || p.phase || coalesce(p.parent_id::text, ''), ',' order by p.id)
                             from public.principles p where p.org_id = p_org), '')
                   || coalesce((select max(t.updated_at)::text || count(*)::text from public.tag_principle_map t where t.org_id = p_org), ''))
  );
end $$;

-- Replaces the organisation's tag mapping. Rows: [{ match_tag, principle_id, default_outcome? }].
create function public.upsert_tag_mapping(p_org uuid, p_rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if not private.can_send_match(p_org) then
    raise exception 'non puoi cambiare la mappatura dei tag' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'mappatura non valida' using errcode = '22023';
  end if;
  delete from public.tag_principle_map where org_id = p_org;
  insert into public.tag_principle_map (org_id, match_tag, principle_id, default_outcome)
  select distinct on (tag, pid) p_org, tag, pid, r ->> 'default_outcome'
  from jsonb_array_elements(p_rows) r,
       lateral (select lower(regexp_replace(btrim(r ->> 'match_tag'), '\s+', ' ', 'g')) as tag,
                       (r ->> 'principle_id')::uuid as pid) x
  where tag <> '' and exists (select 1 from public.principles p where p.id = pid and p.org_id = p_org);
  get diagnostics n = row_count;
  return n;
end $$;

-- Creates or replaces (same client_id) the analysis of a match and its findings, in one transaction.
-- Findings on principles the organisation does not have are refused row by row; the rest goes through.
-- Returns { id, findings, rejected: [{ principle_id, reason }] }.
create function public.submit_match_analysis(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid := (p_payload ->> 'team_id')::uuid;
  v_org uuid;
  v_event uuid := nullif(p_payload ->> 'event_id', '')::uuid;
  v_id uuid;
  v_rejected jsonb := '[]'::jsonb;
  v_count integer := 0;
  f jsonb;
  v_pid uuid;
begin
  if p_payload ->> 'schema' is distinct from 'match-analysis/1' then
    raise exception 'formato non riconosciuto: serve match-analysis/1' using errcode = '22023';
  end if;
  select org_id into v_org from public.teams where id = v_team;
  if v_org is null or not private.can_send_match(v_org) then
    raise exception 'non puoi inviare analisi per questa squadra (serve Trama Match attivo e il ruolo di analista o allenatore)'
      using errcode = '42501';
  end if;
  if v_event is not null and not exists (
    select 1 from public.events e where e.id = v_event and e.team_id = v_team and e.kind = 'match') then
    v_event := null;
  end if;
  if jsonb_typeof(p_payload -> 'findings') <> 'array' or jsonb_array_length(p_payload -> 'findings') > 600 then
    raise exception 'riepilogo non valido' using errcode = '22023';
  end if;

  insert into public.match_analyses (org_id, team_id, event_id, client_id, opponent, played_on, competition,
                                     score_for, score_against, analyzed_minutes, app_version, sent_by)
  values (v_org, v_team, v_event, (p_payload ->> 'client_id')::uuid, btrim(p_payload ->> 'opponent'),
          (p_payload ->> 'played_on')::date, nullif(btrim(p_payload ->> 'competition'), ''),
          (p_payload ->> 'score_for')::smallint, (p_payload ->> 'score_against')::smallint,
          (p_payload ->> 'analyzed_minutes')::smallint, coalesce(p_payload ->> 'app_version', '?'), auth.uid())
  on conflict (org_id, client_id) do update set
    team_id = excluded.team_id, event_id = excluded.event_id, opponent = excluded.opponent,
    played_on = excluded.played_on, competition = excluded.competition, score_for = excluded.score_for,
    score_against = excluded.score_against, analyzed_minutes = excluded.analyzed_minutes,
    app_version = excluded.app_version, sent_by = excluded.sent_by, sent_at = now()
  returning id into v_id;

  delete from public.match_findings where analysis_id = v_id;
  for f in select * from jsonb_array_elements(p_payload -> 'findings') loop
    v_pid := (f ->> 'principle_id')::uuid;
    if not exists (select 1 from public.principles p where p.id = v_pid and p.org_id = v_org) then
      v_rejected := v_rejected || jsonb_build_object('principle_id', v_pid, 'reason', 'principio non più nel modello di gioco');
      continue;
    end if;
    insert into public.match_findings (analysis_id, principle_id, outcome, clip_count, total_seconds, minutes)
    values (v_id, v_pid, f ->> 'outcome', (f ->> 'clip_count')::smallint, (f ->> 'total_seconds')::integer,
            coalesce(array(select least(150, greatest(0, (m)::int))::smallint
                           from jsonb_array_elements_text(coalesce(f -> 'minutes', '[]'::jsonb)) m limit 200), '{}'))
    on conflict (analysis_id, principle_id, outcome) do update set
      clip_count = public.match_findings.clip_count + excluded.clip_count,
      total_seconds = public.match_findings.total_seconds + excluded.total_seconds,
      minutes = public.match_findings.minutes || excluded.minutes;
    v_count := v_count + 1;
  end loop;
  return jsonb_build_object('id', v_id, 'findings', v_count, 'rejected', v_rejected);
end $$;

-- Matches of the calendar near a date (±3 days), the closest first: Match proposes the one to link.
create function public.suggest_match_event(p_team uuid, p_played_on date, p_opponent text default null)
returns table (event_id uuid, starts_at timestamptz, opponent text)
language sql stable security definer set search_path = '' as $$
  select e.id, e.starts_at, e.match ->> 'opponent'
  from public.events e
  where e.team_id = p_team and e.kind = 'match'
    and private.is_team_member(p_team, array['owner', 'coach', 'staff', 'viewer'])
    and (e.starts_at at time zone 'Europe/Rome')::date between p_played_on - 3 and p_played_on + 3
  order by (lower(coalesce(e.match ->> 'opponent', '')) = lower(coalesce(p_opponent, ''))) desc,
           abs((e.starts_at at time zone 'Europe/Rome')::date - p_played_on)
  limit 5
$$;

revoke execute on function public.match_model(uuid), public.upsert_tag_mapping(uuid, jsonb),
  public.submit_match_analysis(jsonb), public.suggest_match_event(uuid, date, text) from public, anon;
grant execute on function public.match_model(uuid), public.upsert_tag_mapping(uuid, jsonb),
  public.submit_match_analysis(jsonb), public.suggest_match_event(uuid, date, text) to authenticated;
