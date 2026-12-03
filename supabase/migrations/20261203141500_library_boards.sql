-- Public library of the site (docs/PIANO_SITO.md §5, lane 5): animated exercises chosen by Trama, readable by
-- anyone without an account on tramafootball.com/libreria. Read-only for everybody through RLS (the site reads
-- with the public key); only the admin publishes, and only a COPY of one of their own boards, with photos and
-- names of players taken out of every element (numbers on the discs stay). No tester data ever ends up here.

create table public.library_boards (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title        text not null check (char_length(title) between 1 and 120),
  summary      text not null check (char_length(summary) between 1 and 300),
  category     text not null check (category in
                 ('riscaldamento', 'possesso', 'costruzione', 'finalizzazione', 'transizioni', 'difesa', 'palle-inattive')),
  doc          jsonb not null,
  schema       text not null check (schema ~ '^board/[1-9][0-9]*$'),
  source_board uuid null references public.boards (id) on delete set null,
  published_at timestamptz null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint library_boards_doc_size check (octet_length(doc::text) <= 524288),
  constraint library_boards_doc_schema check (doc ->> 'schema' = schema)
);

create index library_boards_published on public.library_boards (category, published_at) where published_at is not null;

alter table public.library_boards enable row level security;

-- Anyone reads what is published, and only that.
create policy library_boards_public on public.library_boards for select to anon, authenticated
  using (published_at is not null and published_at <= now());

-- Only the public columns (the source board stays private); no write grant to anybody.
revoke all on public.library_boards from public, anon, authenticated;
grant select (id, slug, title, summary, category, doc, schema, published_at, updated_at)
  on public.library_boards to anon, authenticated;

-- Publishes (or republishes, same slug) a copy of one of the admin's own boards.
create function public.library_publish(p_board uuid, p_slug text, p_title text, p_summary text, p_category text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_doc jsonb;
  v_schema text;
  v_id uuid;
begin
  perform private.require_admin();
  select b.doc, b.schema into v_doc, v_schema from public.boards b where b.id = p_board and b.owner_id = auth.uid();
  if not found then raise exception 'lavagna inesistente' using errcode = '42501'; end if;
  -- Photos and names of players never leave the account: only the numbers on the discs stay.
  if jsonb_typeof(v_doc -> 'entities') = 'array' then
    v_doc := jsonb_set(v_doc, '{entities}', coalesce((
      select jsonb_agg(e - 'photo' - 'rosterRef' - 'labelTop' - 'labelBottom' order by n)
      from jsonb_array_elements(v_doc -> 'entities') with ordinality as x(e, n)), '[]'::jsonb));
  end if;
  if v_doc ? 'title' then v_doc := jsonb_set(v_doc, '{title}', to_jsonb(p_title)); end if;
  insert into public.library_boards as l (slug, title, summary, category, doc, schema, source_board, published_at)
  values (p_slug, p_title, p_summary, p_category, v_doc, v_schema, p_board, now())
  on conflict (slug) do update
    set title = excluded.title, summary = excluded.summary, category = excluded.category, doc = excluded.doc,
        schema = excluded.schema, source_board = excluded.source_board,
        published_at = coalesce(l.published_at, now()), updated_at = now()
  returning l.id into v_id;
  return v_id;
end $$;

-- Takes an exercise out of the library (the row stays, unpublished, for a later republish).
create function public.library_unpublish(p_slug text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.library_boards set published_at = null, updated_at = now() where slug = p_slug;
  if not found then raise exception 'esercizio inesistente' using errcode = '42501'; end if;
end $$;

revoke execute on function public.library_publish(uuid, text, text, text, text), public.library_unpublish(text) from public, anon;
grant execute on function public.library_publish(uuid, text, text, text, text), public.library_unpublish(text) to authenticated;
