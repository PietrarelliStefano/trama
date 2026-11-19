-- BoardMind: folders and boards (docs/BOARDMIND_PROGETTAZIONE.md §9.1).
-- Owner-only access for now; org_id is ready for the suite's shared core (TRAINMIND_SCORPORO.md),
-- whose orgs table does not exist yet: no foreign key until it does.
-- Migrations are only appended, never edited once applied.

-- As on Supabase, pgcrypto lives in the `extensions` schema (already there on Supabase).
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table public.board_folders (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.boards (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  org_id      uuid null,
  folder_id   uuid null references public.board_folders (id) on delete set null,
  title       text not null check (char_length(title) <= 200),
  doc         jsonb not null,
  schema      text not null default 'board/1' check (schema ~ '^board/[1-9][0-9]*$'),
  visibility  text not null default 'private' check (visibility in ('private', 'link')),
  share_slug  text unique check (share_slug is null or share_slug ~ '^[A-Za-z0-9_-]{22}$'),
  thumb_path  text,
  updated_at  timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  -- §4.5: a document is at most 512 KB.
  constraint boards_doc_size check (octet_length(doc::text) <= 524288),
  constraint boards_doc_schema check (doc ->> 'schema' = schema),
  -- A link exists only for shared boards.
  constraint boards_slug_visibility check ((visibility = 'link') = (share_slug is not null))
);

create index boards_owner_updated on public.boards (owner_id, updated_at desc);
create index boards_folder on public.boards (folder_id);

-- updated_at follows every change.
create function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger boards_touch before update on public.boards
  for each row execute function public.touch_updated_at();

-- A board can only go into one of its owner's folders.
create function public.boards_folder_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.folder_id is not null and not exists (
    select 1 from public.board_folders f where f.id = new.folder_id and f.owner_id = new.owner_id
  ) then
    raise exception 'cartella inesistente' using errcode = '23503';
  end if;
  return new;
end $$;

create trigger boards_folder_check before insert or update of folder_id, owner_id on public.boards
  for each row execute function public.boards_folder_owner();

-- Row level security: owners only.
alter table public.board_folders enable row level security;
alter table public.boards enable row level security;

create policy folders_owner on public.board_folders
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy boards_owner on public.boards
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Anonymous users get nothing. Signed-in users write only the columns the app edits: sharing
-- (visibility, share_slug) goes through share_board/unshare_board, org_id waits for the core.
revoke all on public.boards, public.board_folders from anon, authenticated;
grant select, delete on public.boards to authenticated;
grant insert (id, title, doc, schema, folder_id, thumb_path) on public.boards to authenticated;
grant update (title, doc, schema, folder_id, thumb_path) on public.boards to authenticated;
grant select, insert, update, delete on public.board_folders to authenticated;

-- Shared links (§9.1): no anonymous read of the table, only title and doc of `link` boards.
create function public.get_shared_board(slug text)
returns table (title text, doc jsonb)
language sql stable security definer set search_path = public as $$
  select b.title, b.doc from public.boards b
  where b.visibility = 'link' and b.share_slug = slug
$$;

revoke all on function public.get_shared_board(text) from public;
grant execute on function public.get_shared_board(text) to anon, authenticated;

-- Creates (or keeps) the share link of an owned board; returns the slug.
create function public.share_board(board uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  s text;
begin
  select share_slug into s from public.boards where id = board and owner_id = auth.uid();
  if not found then
    raise exception 'lavagna inesistente' using errcode = '42501';
  end if;
  if s is null then
    -- 22 URL-safe characters from 16 random bytes: not guessable.
    s := substr(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_'), 1, 22);
    update public.boards set visibility = 'link', share_slug = s where id = board;
  end if;
  return s;
end $$;

-- Makes an owned board private again: the old link stops working at once (§12).
create function public.unshare_board(board uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.boards set visibility = 'private', share_slug = null
  where id = board and owner_id = auth.uid();
  if not found then
    raise exception 'lavagna inesistente' using errcode = '42501';
  end if;
end $$;

revoke all on function public.share_board(uuid), public.unshare_board(uuid) from public;
grant execute on function public.share_board(uuid), public.unshare_board(uuid) to authenticated;
