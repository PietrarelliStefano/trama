-- F11, permissions by staff function, second part (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F11): on a session the
-- fitness coach changes only the recovery groups (and the planned RPE), the goalkeeping coach only the
-- goalkeepers groups; neither creates or deletes sessions. A member with a broader role or function on the
-- team (owner, coach, staff head coach or assistant, or staff without function) keeps changing everything.

-- Which group kinds the signed-in user may change on the team's sessions; null = everything.
create function private.session_scope(p_team uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  with m as (
    select m.role, m.staff_function from public.members m join public.teams t on t.org_id = m.org_id
    where t.id = p_team and m.user_id = auth.uid() and (m.team_id is null or m.team_id = p_team)
  )
  select case
    when exists (select 1 from m where role in ('owner', 'coach')
                 or (role = 'staff' and coalesce(staff_function, '') in ('', 'head_coach', 'assistant'))) then null
    else coalesce((select array_agg(distinct case staff_function when 'fitness' then 'recovery' when 'goalkeeping' then 'goalkeepers' end)
                   from m where role = 'staff' and staff_function in ('fitness', 'goalkeeping')), '{}')
  end
$$;

-- The session document without the groups of the given kinds (what a limited member must leave as it is).
create function private.session_rest(p_doc jsonb, p_kinds text[]) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when p_doc is null or p_doc ->> 'schema' <> 'session/2' then p_doc
    else jsonb_set(p_doc, '{groups}', coalesce((
      select jsonb_agg(g order by ord) from jsonb_array_elements(p_doc -> 'groups') with ordinality as x(g, ord)
      where not (g ->> 'kind' = any (p_kinds))), '[]'::jsonb))
  end
$$;

create function private.sessions_scope_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_scope text[];
begin
  -- Only requests of signed-in users are limited (not migrations, maintenance or cascades by the owner).
  if auth.uid() is null or current_setting('role', true) is distinct from 'authenticated' then
    return coalesce(new, old);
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

create trigger sessions_scope_check before insert or update or delete on public.sessions
  for each row execute function private.sessions_scope_check();

revoke execute on function private.session_scope(uuid), private.session_rest(jsonb, text[]), private.sessions_scope_check() from public, anon;
grant execute on function private.session_scope(uuid) to authenticated;
revoke execute on function private.sessions_scope_check() from authenticated;
