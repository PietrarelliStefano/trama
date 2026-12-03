-- F3 (docs/SQUAD_BASE.md §4.3): season statistics of a team in one call. Same rules and same numbers as
-- `seasonStats` in `@trama/method` (comparison: `supabase/tests/zz_season_stats.sql` and `seasonStats.test.ts` share
-- the fixture). Security invoker: the tables' own RLS applies, and only the team's staff may call it.

create or replace function public.season_stats(p_team uuid, p_from date, p_to date, p_competition text default null)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_comp text := nullif(btrim(coalesce(p_competition, '')), '');
  v_players jsonb;
  v_team jsonb;
begin
  if not private.is_team_member(p_team, array['owner', 'coach', 'staff', 'viewer']) then
    raise exception 'solo lo staff della squadra vede le statistiche' using errcode = '42501';
  end if;

  with ev as (
    select e.id, e.kind, (e.starts_at at time zone 'Europe/Rome')::date as day,
           nullif(btrim(coalesce(e.match ->> 'competition', '')), '') as comp,
           case when jsonb_typeof(e.match -> 'goalsFor') = 'number' then (e.match ->> 'goalsFor')::int end as gf,
           case when jsonb_typeof(e.match -> 'goalsAgainst') = 'number' then (e.match ->> 'goalsAgainst')::int end as ga
    from public.events e
    where e.team_id = p_team
  ),
  m as (
    select * from ev
    where kind = 'match' and day between p_from and p_to and (v_comp is null or comp = v_comp)
  ),
  tr as (
    select ev.id, ev.day from ev
    where kind = 'training' and day between p_from and p_to
      and exists (select 1 from public.attendance a where a.event_id = ev.id)
  ),
  pl as (
    select p.id, p.created_at,
           (select min(ev.day) from public.attendance a join ev on ev.id = a.event_id where a.player_id = p.id) as first_day
    from public.players p
    where p.team_id = p_team
  ),
  stats as (
    select pl.id, pl.created_at,
      (select count(*) from public.callups c join m on m.id = c.event_id
        where c.player_id = pl.id and c.response <> 'no') as called,
      (select count(*) from public.attendance a join m on m.id = a.event_id
        where a.player_id = pl.id and coalesce(a.minutes, 0) > 0) as played,
      (select count(*) from public.lineups l join m on m.id = l.event_id
        where jsonb_typeof(l.doc -> 'slots') = 'array' and l.doc -> 'slots' ? pl.id::text) as starts,
      (select coalesce(sum(a.minutes), 0) from public.attendance a join m on m.id = a.event_id
        where a.player_id = pl.id and coalesce(a.minutes, 0) > 0) as minutes,
      (select coalesce(sum(f.goals), 0) from public.match_players f join m on m.id = f.event_id where f.player_id = pl.id) as goals,
      (select coalesce(sum(f.assists), 0) from public.match_players f join m on m.id = f.event_id where f.player_id = pl.id) as assists,
      (select coalesce(sum(f.yellow), 0) from public.match_players f join m on m.id = f.event_id where f.player_id = pl.id) as yellow,
      (select count(*) from public.match_players f join m on m.id = f.event_id where f.player_id = pl.id and f.red) as red,
      (select count(*) from tr where pl.first_day is not null and tr.day >= pl.first_day) as trainings,
      (select count(*) from tr join public.attendance a on a.event_id = tr.id
        where pl.first_day is not null and tr.day >= pl.first_day and a.player_id = pl.id
          and a.status in ('present', 'late')) as present
    from pl
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'playerId', id, 'called', called, 'played', played, 'starts', starts, 'minutes', minutes,
           'goals', goals, 'assists', assists, 'yellow', yellow, 'red', red,
           'trainings', trainings, 'present', present,
           'pct', case when trainings > 0 then round(present * 100.0 / trainings)::int end)
         order by created_at, id), '[]'::jsonb)
  into v_players
  from stats;

  with m as (
    select e.id, (e.starts_at at time zone 'Europe/Rome')::date as day,
           case when jsonb_typeof(e.match -> 'goalsFor') = 'number' then (e.match ->> 'goalsFor')::int end as gf,
           case when jsonb_typeof(e.match -> 'goalsAgainst') = 'number' then (e.match ->> 'goalsAgainst')::int end as ga
    from public.events e
    where e.team_id = p_team and e.kind = 'match'
      and (e.starts_at at time zone 'Europe/Rome')::date between p_from and p_to
      and (v_comp is null or nullif(btrim(coalesce(e.match ->> 'competition', '')), '') = v_comp)
  ),
  done as (
    select id, day, gf, ga,
           case when gf > ga then 3 when gf = ga then 1 else 0 end as pts
    from m where gf is not null and ga is not null
  ),
  run as (
    select id, day, gf, ga, pts,
           sum(pts) over (order by day, id::text rows between unbounded preceding and current row) as total
    from done
  )
  select jsonb_build_object(
    'played', (select count(*) from done),
    'won', (select count(*) from done where gf > ga),
    'drawn', (select count(*) from done where gf = ga),
    'lost', (select count(*) from done where gf < ga),
    'goalsFor', (select coalesce(sum(gf), 0) from done),
    'goalsAgainst', (select coalesce(sum(ga), 0) from done),
    'points', (select coalesce(sum(pts), 0) from done),
    'noResult', (select count(*) from m where gf is null or ga is null),
    'results', coalesce((select jsonb_agg(jsonb_build_object(
        'eventId', id, 'date', to_char(day, 'YYYY-MM-DD'), 'goalsFor', gf, 'goalsAgainst', ga, 'total', total)
        order by day, id::text) from run), '[]'::jsonb))
  into v_team;

  return jsonb_build_object('players', v_players, 'team', v_team);
end $$;
revoke all on function public.season_stats(uuid, date, date, text) from public, anon;
grant execute on function public.season_stats(uuid, date, date, text) to authenticated;
