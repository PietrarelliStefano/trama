-- Deleting a training deletes its session by cascade. By then the event row is gone, so the team of the
-- session could not be found and every member (owner included) looked limited: the delete failed with
-- «non crei né elimini sedute», and so did replacing the week's sessions. A session that goes with its event
-- follows the event's own permissions (RLS on events).

create or replace function private.sessions_scope_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_scope text[];
begin
  -- Only requests of signed-in users are limited (not migrations, maintenance or cascades by the owner).
  if auth.uid() is null or current_setting('role', true) is distinct from 'authenticated' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' and not exists (select 1 from public.events e where e.id = old.event_id) then
    return old;
  end if;
  v_scope := private.session_scope(private.event_team(coalesce(new.event_id, old.event_id)));
  if v_scope is null then return coalesce(new, old); end if;
  if tg_op <> 'UPDATE' then
    raise exception 'con la tua funzione nello staff modifichi solo il tuo gruppo, non crei né elimini sedute' using errcode = '42501';
  end if;
  if new.md is distinct from old.md or new.focus is distinct from old.focus
     or (new.planned_rpe is distinct from old.planned_rpe and not ('recovery' = any (v_scope)))
     or private.session_rest(new.doc, v_scope) is distinct from private.session_rest(old.doc, v_scope) then
    raise exception 'con la tua funzione nello staff modifichi solo il gruppo %', array_to_string(v_scope, ', ') using errcode = '42501';
  end if;
  return new;
end $$;

revoke execute on function private.sessions_scope_check() from public, anon, authenticated;
