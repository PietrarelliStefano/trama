-- Corsia 6, G3 (docs/PIANO_GIOCATORI.md §5, SQUAD_BASE.md §1): the player or a guardian answers the call-up from the app,
-- behind the `players` switch of G1.
--
-- - callups.response_source ('staff' | 'player' | 'guardian') and responded_by: who answered last.
-- - respond_callup: only a called-up player (or their guardian), until kick-off, yes / no / maybe and a short note.
-- - The staff's page saves the whole list: a save that would put back «pending», or repeat the same answer, over an answer
--   given from the app keeps the player's answer and note (the staff page may have been opened before). Choosing another
--   answer is a decision of the staff and wins.
-- - notify_callup: the staff (with `squad`) queue the «you have been called up» reminder for the accounts of the players
--   still pending (once per user, match and day: the queue's unique index).
-- - my_callups: the player's call-ups from 7 days ago on, with the match and the answer; never the line-up or the notes
--   of the staff.

alter table public.callups
  add column response_source text null check (response_source in ('staff', 'player', 'guardian')),
  add column responded_by    uuid null references auth.users (id) on delete set null;

create or replace function private.squad_match_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  v_source text;
begin
  select * into e from public.events where id = new.event_id;
  if e.kind is distinct from 'match' then
    raise exception 'convocazioni, distinta e statistiche vanno su una partita' using errcode = '23514';
  end if;
  -- `new.player_id` only exists on call-ups and figures: checked in a nested block.
  if tg_table_name <> 'lineups' then
    if private.player_team((to_jsonb(new) ->> 'player_id')::uuid) is distinct from e.team_id then
      raise exception 'il giocatore non è della squadra della partita' using errcode = '23514';
    end if;
  end if;
  if tg_table_name = 'callups' then
    v_source := nullif(current_setting('trama.callup_source', true), '');
    if tg_op = 'UPDATE' and v_source is null and old.response_source in ('player', 'guardian')
       and (new.response = 'pending' or new.response = old.response) then
      -- A save of the staff's page over an answer from the app: the answer stays.
      new.response := old.response;
      new.note := old.note;
      new.responded_at := old.responded_at;
      new.responded_by := old.responded_by;
      new.response_source := old.response_source;
      return new;
    end if;
    if tg_op = 'INSERT' or new.response is distinct from old.response or v_source is not null then
      new.responded_at := case when new.response = 'pending' then null else now() end;
      new.responded_by := case when new.response = 'pending' then null else auth.uid() end;
      new.response_source := case when new.response = 'pending' then null else coalesce(v_source, 'staff') end;
    else
      new.responded_at := old.responded_at;
      new.responded_by := old.responded_by;
      new.response_source := old.response_source;
    end if;
  end if;
  return new;
end $$;

create function public.respond_callup(p_event uuid, p_player uuid, p_response text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_start timestamptz;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if not private.is_own_player(p_player) then raise exception 'permessi insufficienti' using errcode = '42501'; end if;
  if p_response not in ('yes', 'no', 'maybe') then raise exception 'risposta non valida' using errcode = '22023'; end if;
  if p_note is not null and char_length(p_note) > 200 then
    raise exception 'la nota della convocazione è di 200 caratteri al massimo' using errcode = '23514';
  end if;
  select starts_at into v_start from public.events where id = p_event;
  if not exists (select 1 from public.callups c where c.event_id = p_event and c.player_id = p_player) then
    raise exception 'non risulti convocato per questa partita' using errcode = '23514';
  end if;
  if now() >= v_start then
    raise exception 'la partita è già iniziata: per cambiare la risposta senti lo staff' using errcode = '23514';
  end if;
  perform set_config('trama.callup_source',
    case when exists (select 1 from public.players p where p.id = p_player and p.user_id = auth.uid()) then 'player'
         else 'guardian' end, true);
  update public.callups set response = p_response, note = nullif(trim(coalesce(p_note, '')), '')
  where event_id = p_event and player_id = p_player;
  perform set_config('trama.callup_source', '', true);
end $$;

create function public.notify_callup(p_event uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid := private.event_team(p_event);
  v_org uuid := private.team_org(v_team);
  n integer;
begin
  if v_team is null or not private.is_team_member(v_team, array['owner', 'coach', 'staff'])
     or not private.has_module(v_org, 'squad') then
    raise exception 'permessi insufficienti' using errcode = '42501';
  end if;
  if not private.feature_on(v_org, 'players') then
    raise exception 'gli account dei giocatori non sono attivi per questa società' using errcode = '42501';
  end if;
  insert into public.push_outbox (user_id, kind, ref, day)
  select distinct u, 'callup', p_event, (e.starts_at at time zone 'Europe/Rome')::date
  from public.callups c
  join public.events e on e.id = c.event_id
  cross join lateral private.player_accounts_of(c.player_id) u
  where c.event_id = p_event and c.response = 'pending' and e.starts_at > now()
    and exists (select 1 from public.push_subscriptions s where s.user_id = u)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.my_callups(p_player uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'eventId', e.id, 'startsAt', e.starts_at, 'title', e.title, 'location', e.location,
    'opponent', e.match ->> 'opponent', 'home', (e.match ->> 'home')::boolean, 'competition', e.match ->> 'competition',
    'response', c.response, 'note', c.note, 'respondedAt', c.responded_at, 'source', c.response_source,
    'open', now() < e.starts_at
  ) order by e.starts_at), '[]'::jsonb)
  from public.callups c join public.events e on e.id = c.event_id
  where c.player_id = p_player and private.is_own_player(p_player) and e.starts_at > now() - interval '7 days'
$$;

revoke execute on function public.respond_callup(uuid, uuid, text, text), public.notify_callup(uuid),
  public.my_callups(uuid) from public, anon;
grant execute on function public.respond_callup(uuid, uuid, text, text), public.notify_callup(uuid),
  public.my_callups(uuid) to authenticated;
