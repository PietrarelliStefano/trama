-- Version on the saves of the session, the match plan and the week (docs/PIANO_CRITICITA.md, C2): two devices must
-- not overwrite each other in silence. Each row carries `version`, raised by the database whenever the document
-- changes; the app writes with the version it read (`update … where version = <read>`) and zero rows touched means
-- someone else saved in between. Columns beside the document do not raise it: the outcome of a session
-- (`saveSessionOutcome`) and the attendance (another table) never conflict with the document. The granular actions of
-- field mode (`apply_field_ops`) change the document, so they raise it and an editor open elsewhere hears of them.

alter table public.sessions add column version integer not null default 1 check (version >= 1);
alter table public.match_plans add column version integer not null default 1 check (version >= 1);
alter table public.train_weeks add column version integer not null default 1 check (version >= 1);

-- A new row starts at 1 whatever the client sends; an update raises it only when the document changes.
create function private.sessions_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  elsif (new.md, new.planned_rpe, new.focus, new.doc) is distinct from (old.md, old.planned_rpe, old.focus, old.doc) then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  return new;
end $$;
create trigger sessions_version before insert or update on public.sessions
  for each row execute function private.sessions_version();

create function private.match_plans_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  elsif new.doc is distinct from old.doc then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  return new;
end $$;
create trigger match_plans_version before insert or update on public.match_plans
  for each row execute function private.match_plans_version();

create function private.train_weeks_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  elsif (new.plan, new.review) is distinct from (old.plan, old.review) then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  return new;
end $$;
create trigger train_weeks_version before insert or update on public.train_weeks
  for each row execute function private.train_weeks_version();
