-- Trama Train F9 and F4 (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2, §3): quick ratings of a session (below / in
-- line / above, with an optional principle; never visible to players) and evaluations of a player on the
-- organisation's forms (criteria 1–5; the form is copied into the evaluation; visible to the player or the
-- parent only when shared). Written by owner, coach and staff with `train`.

create table public.session_ratings (
  event_id     uuid not null references public.events (id) on delete cascade,
  player_id    uuid not null references public.players (id) on delete cascade,
  rater        uuid not null default auth.uid() references auth.users (id),
  value        smallint not null check (value between 1 and 3),
  principle_id uuid null references public.principles (id) on delete set null,
  created_at   timestamptz not null default now(),
  primary key (event_id, player_id, rater)
);

create table public.evaluation_templates (
  id       uuid primary key default gen_random_uuid(),
  org_id   uuid not null references public.orgs (id) on delete cascade,
  name     text not null check (char_length(name) between 1 and 80),
  criteria jsonb not null,
  constraint evaluation_templates_criteria check (jsonb_typeof(criteria) = 'array' and jsonb_array_length(criteria) between 1 and 40)
);

create table public.evaluations (
  id                 uuid primary key default gen_random_uuid(),
  player_id          uuid not null references public.players (id) on delete cascade,
  template_id        uuid null references public.evaluation_templates (id) on delete set null,
  template_snapshot  jsonb not null,
  evaluated_on       date not null,
  evaluator          uuid not null default auth.uid() references auth.users (id),
  scores             jsonb not null,
  note               text null check (note is null or char_length(note) <= 2000),
  shared_with_player boolean not null default false,
  constraint evaluations_scores check (jsonb_typeof(scores) = 'object'),
  constraint evaluations_snapshot check (jsonb_typeof(template_snapshot) = 'array')
);
create index evaluations_player on public.evaluations (player_id, evaluated_on);

-- Ratings and evaluations: of a player of the event's team; scores between 1 and 5; the rater is who is signed in.
create function private.ratings_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.player_team(new.player_id) is distinct from private.event_team(new.event_id) then
    raise exception 'il giocatore non è della squadra della seduta' using errcode = '23514';
  end if;
  new.rater := auth.uid();
  return new;
end $$;
create trigger session_ratings_check before insert or update on public.session_ratings
  for each row execute function private.ratings_check();

create function private.evaluations_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from jsonb_each(new.scores) s
             where jsonb_typeof(s.value) <> 'number' or (s.value)::numeric not in (1, 2, 3, 4, 5)) then
    raise exception 'i voti della valutazione vanno da 1 a 5' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then new.evaluator := auth.uid(); else new.evaluator := old.evaluator; end if;
  return new;
end $$;
create trigger evaluations_check before insert or update on public.evaluations
  for each row execute function private.evaluations_check();

alter table public.session_ratings enable row level security;
alter table public.evaluation_templates enable row level security;
alter table public.evaluations enable row level security;

create policy session_ratings_select on public.session_ratings for select to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff', 'viewer']));
create policy session_ratings_write on public.session_ratings for all to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
         and private.has_module(private.event_org(event_id), 'train'))
  with check (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff'])
              and private.has_module(private.event_org(event_id), 'train'));

create policy evaluation_templates_select on public.evaluation_templates for select to authenticated
  using (private.is_org_member(org_id, array['owner', 'coach', 'staff', 'viewer']));
create policy evaluation_templates_write on public.evaluation_templates for all to authenticated
  using (private.is_org_member(org_id, array['owner', 'coach', 'staff']) and private.has_module(org_id, 'train'))
  with check (private.is_org_member(org_id, array['owner', 'coach', 'staff']) and private.has_module(org_id, 'train'));

create policy evaluations_select on public.evaluations for select to authenticated
  using (private.is_team_member(private.player_team(player_id), array['owner', 'coach', 'staff', 'viewer'])
         or (shared_with_player and private.is_own_player(player_id)));
create policy evaluations_write on public.evaluations for all to authenticated
  using (private.is_team_member(private.player_team(player_id), array['owner', 'coach', 'staff'])
         and private.has_module(private.player_org(player_id), 'train'))
  with check (private.is_team_member(private.player_team(player_id), array['owner', 'coach', 'staff'])
              and private.has_module(private.player_org(player_id), 'train'));

revoke all on public.session_ratings, public.evaluation_templates, public.evaluations from anon, authenticated;
grant select, insert, update, delete on public.session_ratings, public.evaluation_templates, public.evaluations to authenticated;
revoke execute on function private.ratings_check(), private.evaluations_check() from public, anon, authenticated;
