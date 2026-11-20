-- Trama Train F6, field mode (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F6, §3, §4, §9): actions taken on the pitch,
-- also offline, go into a queue on the device with ids generated there and reach the database once through
-- `apply_field_ops`: attendance with late arrival and early leaving, staff RPE, exercise timers, moving a
-- player between groups, quick ratings, the session note. An op id already seen returns `duplicate`; on the
-- same attendance row the action with the latest device time wins (`field_at`); an action on a group or event
-- that no longer exists returns `rejected` with the reason. Only staff with `train` of the event's team.

alter table public.attendance
  add column late_min       smallint null check (late_min between 0 and 240),
  add column left_early_min smallint null check (left_early_min between 0 and 240),
  add column field_at       timestamptz null;

create table public.client_ops (
  op_id      uuid primary key,
  org_id     uuid not null references public.orgs (id) on delete cascade,
  user_id    uuid not null references auth.users (id),
  device_id  text not null check (char_length(device_id) between 1 and 80),
  kind       text not null check (kind in ('attendance', 'timer', 'group_move', 'rpe', 'rating', 'note')),
  payload    jsonb not null,
  client_at  timestamptz not null,
  result     text not null check (result in ('applied', 'rejected')),
  reason     text null,
  applied_at timestamptz not null default now()
);
create index client_ops_org on public.client_ops (org_id, applied_at);

create table public.session_timers (
  event_id       uuid not null references public.events (id) on delete cascade,
  item_id        text not null check (char_length(item_id) between 1 and 40),
  group_id       text not null check (char_length(group_id) between 1 and 40),
  actual_seconds integer not null check (actual_seconds between 0 and 14400),
  updated_at     timestamptz not null,
  primary key (event_id, group_id, item_id)
);

alter table public.client_ops enable row level security;
alter table public.session_timers enable row level security;
create policy client_ops_select on public.client_ops for select to authenticated
  using (user_id = auth.uid());
create policy session_timers_select on public.session_timers for select to authenticated
  using (private.is_team_member(private.event_team(event_id), array['owner', 'coach', 'staff', 'viewer']));
revoke all on public.client_ops, public.session_timers from anon, authenticated;
grant select on public.client_ops, public.session_timers to authenticated;

-- One action; returns null when applied, otherwise the reason (Italian) it was rejected.
create function private.apply_field_op(p_kind text, p jsonb, p_at timestamptz) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_event uuid := (p ->> 'eventId')::uuid;
  v_player uuid := nullif(p ->> 'playerId', '')::uuid;
  v_doc jsonb;
  v_status text;
begin
  if not exists (select 1 from public.events where id = v_event) then
    return 'evento non trovato';
  end if;
  if not private.is_team_member(private.event_team(v_event), array['owner', 'coach', 'staff'])
     or not private.has_module(private.event_org(v_event), 'train') then
    return 'permessi insufficienti';
  end if;
  if v_player is not null and private.player_team(v_player) is distinct from private.event_team(v_event) then
    return 'giocatore non della squadra';
  end if;

  if p_kind = 'attendance' then
    v_status := p ->> 'status';
    if v_status not in ('present', 'absent', 'excused', 'injured', 'late') then return 'stato non valido'; end if;
    insert into public.attendance as a (event_id, player_id, status, late_min, left_early_min, field_at)
    values (v_event, v_player, v_status, (p ->> 'lateMin')::smallint, (p ->> 'leftEarlyMin')::smallint, p_at)
    on conflict (event_id, player_id) do update
      set status = excluded.status, late_min = excluded.late_min, left_early_min = excluded.left_early_min,
          field_at = excluded.field_at
      where a.field_at is null or a.field_at <= excluded.field_at;
    return null;
  elsif p_kind = 'rpe' then
    select status into v_status from public.attendance where event_id = v_event and player_id = v_player;
    if v_status is null or v_status not in ('present', 'late') then
      return 'RPE per un giocatore non presente';
    end if;
    update public.attendance set rpe = (p ->> 'rpe')::smallint where event_id = v_event and player_id = v_player;
    return null;
  elsif p_kind = 'timer' then
    insert into public.session_timers as t (event_id, item_id, group_id, actual_seconds, updated_at)
    values (v_event, p ->> 'itemId', coalesce(p ->> 'groupId', 'main'), least((p ->> 'seconds')::integer, 14400), p_at)
    on conflict (event_id, group_id, item_id) do update
      set actual_seconds = excluded.actual_seconds, updated_at = excluded.updated_at
      where t.updated_at <= excluded.updated_at;
    return null;
  elsif p_kind = 'rating' then
    if (p -> 'value') is null or jsonb_typeof(p -> 'value') = 'null' then
      delete from public.session_ratings where event_id = v_event and player_id = v_player and rater = auth.uid();
    else
      insert into public.session_ratings (event_id, player_id, value, principle_id)
      values (v_event, v_player, (p ->> 'value')::smallint, nullif(p ->> 'principleId', '')::uuid)
      on conflict (event_id, player_id, rater) do update set value = excluded.value, principle_id = excluded.principle_id;
    end if;
    return null;
  elsif p_kind in ('note', 'group_move') then
    select doc into v_doc from public.sessions where event_id = v_event for update;
    if v_doc is null or v_doc ->> 'schema' <> 'session/2' then return 'seduta non trovata'; end if;
    if p_kind = 'note' then
      v_doc := jsonb_set(v_doc, '{notes}', to_jsonb(left(coalesce(p ->> 'text', ''), 500)));
    else
      if not exists (select 1 from jsonb_array_elements(v_doc -> 'groups') g where g ->> 'id' = p ->> 'groupId') then
        return 'gruppo non più nella seduta';
      end if;
      v_doc := jsonb_set(v_doc, '{groups}', (
        select jsonb_agg(case
          when g ->> 'id' = p ->> 'groupId' and g ->> 'id' <> 'main'
            then jsonb_set(g, '{playerIds}', ((case when jsonb_typeof(g -> 'playerIds') = 'array' then g -> 'playerIds' else '[]'::jsonb end) - (p ->> 'playerId')) || to_jsonb(p ->> 'playerId'))
          when jsonb_typeof(g -> 'playerIds') = 'array'
            then jsonb_set(g, '{playerIds}', (g -> 'playerIds') - (p ->> 'playerId'))
          else g end order by ord)
        from jsonb_array_elements(v_doc -> 'groups') with ordinality as x(g, ord)));
    end if;
    update public.sessions set doc = v_doc where event_id = v_event;
    return null;
  end if;
  return 'azione sconosciuta';
exception when others then
  return 'dati non validi: ' || sqlerrm;
end $$;

-- Applies the actions in device-time order; an op id already seen is a duplicate and changes nothing.
create function public.apply_field_ops(p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  op jsonb;
  v_reason text;
  v_at timestamptz;
  v_out jsonb := '[]'::jsonb;
  v_org uuid;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 500 then
    raise exception 'al massimo 500 azioni per invio' using errcode = '22023';
  end if;
  for op in select value from jsonb_array_elements(p_ops) order by (value ->> 'clientAt')::timestamptz, value ->> 'opId' loop
    if exists (select 1 from public.client_ops where op_id = (op ->> 'opId')::uuid) then
      v_out := v_out || jsonb_build_object('opId', op ->> 'opId', 'result', 'duplicate');
      continue;
    end if;
    -- A device clock more than 12 hours ahead: accepted, ordered by the server's time (§9).
    v_at := (op ->> 'clientAt')::timestamptz;
    if v_at > now() + interval '12 hours' then v_at := clock_timestamp(); end if;
    v_reason := private.apply_field_op(op ->> 'kind', coalesce(op -> 'payload', '{}'::jsonb), v_at);
    v_org := private.event_org(nullif(op -> 'payload' ->> 'eventId', '')::uuid);
    if v_org is not null then
      insert into public.client_ops (op_id, org_id, user_id, device_id, kind, payload, client_at, result, reason)
      values ((op ->> 'opId')::uuid, v_org, auth.uid(), left(coalesce(op ->> 'deviceId', '?'), 80),
              op ->> 'kind', coalesce(op -> 'payload', '{}'::jsonb), v_at,
              case when v_reason is null then 'applied' else 'rejected' end, v_reason);
    end if;
    v_out := v_out || jsonb_build_object('opId', op ->> 'opId', 'result', case when v_reason is null then 'applied' else 'rejected' end,
                                         'reason', v_reason);
  end loop;
  return v_out;
end $$;

revoke execute on function private.apply_field_op(text, jsonb, timestamptz) from public, anon, authenticated;
revoke execute on function public.apply_field_ops(jsonb) from public, anon;
grant execute on function public.apply_field_ops(jsonb) to authenticated;
