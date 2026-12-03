-- Corsia 6, G5 (docs/PIANO_GIOCATORI.md §7, docs/PIANO_CLUB.md §3): the first piece of the Club plan, the view of the
-- sporting director, behind a new `club` switch (no catalog change: the tier `club` comes later with corsia 4).
--
-- No new data: owners and coaches of the whole organisation already read every team. club_overview returns, in one
-- call, the ingredients the client needs to compute the loads with @trama/method (weekLoads): per event its kind,
-- start, minutes, planned RPE, the RPE values of who was there (no player ids) and the attendance counts; per team the
-- number of evaluations of the period. Never wellness, never names.

alter table private.org_features drop constraint org_features_feature_check;
alter table private.org_features add constraint org_features_feature_check check (feature in ('players', 'clips', 'club'));

create function public.club_overview(p_org uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := (p_from::timestamp at time zone 'Europe/Rome');
  v_to timestamptz := ((p_to + 1)::timestamp at time zone 'Europe/Rome');
begin
  -- The whole organisation: owner, or coach without a team of their own.
  if not exists (select 1 from public.members m
                 where m.org_id = p_org and m.user_id = auth.uid()
                   and (m.role = 'owner' or (m.role = 'coach' and m.team_id is null))) then
    raise exception 'permessi insufficienti' using errcode = '42501';
  end if;
  if not private.feature_on(p_org, 'club') then
    raise exception 'la vista della società non è attiva' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 92 then
    raise exception 'periodo non valido (al massimo 3 mesi)' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'teamId', t.id, 'name', t.name, 'category', t.category, 'matchWeekday', t.match_weekday,
      'players', (select count(*) from public.players p where p.team_id = t.id),
      'evaluations', (select count(*) from public.evaluations v join public.players p on p.id = v.player_id
                      where p.team_id = t.id and v.evaluated_on between p_from and p_to),
      'events', coalesce((
        select jsonb_agg(jsonb_build_object(
          'kind', e.kind, 'startsAt', e.starts_at, 'minutes', e.duration_min,
          'plannedRpe', s.planned_rpe,
          'rpes', coalesce((select jsonb_agg(a.rpe) from public.attendance a
                            where a.event_id = e.id and a.status in ('present', 'late') and a.rpe is not null), '[]'::jsonb),
          'present', (select count(*) from public.attendance a where a.event_id = e.id and a.status in ('present', 'late')),
          'recorded', (select count(*) from public.attendance a where a.event_id = e.id)
        ) order by e.starts_at)
        from public.events e left join public.sessions s on s.event_id = e.id
        where e.team_id = t.id and e.kind in ('training', 'match') and e.starts_at >= v_from and e.starts_at < v_to
      ), '[]'::jsonb)
    ) order by t.name)
    from public.teams t where t.org_id = p_org
  ), '[]'::jsonb);
end $$;

revoke execute on function public.club_overview(uuid, date, date) from public, anon;
grant execute on function public.club_overview(uuid, date, date) to authenticated;
