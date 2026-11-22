-- Boards of the organisation (BOARDMIND_PROGETTAZIONE.md §9, ARCHITETTURA §4.1, 22/11): a board stays its author's; the
-- author can put it «in the organisation», where the organisation's staff sees it and can copy it among their own boards,
-- never change or delete the original. The table stays owner-only (the personal list is unchanged): the organisation's
-- boards are read through functions that check membership.

alter table public.boards
  add constraint boards_org_fk foreign key (org_id) references public.orgs (id) on delete set null;
create index boards_org on public.boards (org_id) where org_id is not null;

-- The author puts a board in an organisation where they are staff (or takes it out with null).
create function public.set_board_org(p_board uuid, p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.boards where id = p_board and owner_id = auth.uid()) then
    raise exception 'lavagna inesistente' using errcode = '42501';
  end if;
  if p_org is not null and not private.is_org_member(p_org, array['owner', 'coach', 'staff']) then
    raise exception 'non fai parte dello staff di questa società' using errcode = '42501';
  end if;
  update public.boards set org_id = p_org where id = p_board;
end $$;

-- The organisation's boards for a member (staff and viewers), most recent first, with who made them.
create function public.org_boards(p_org uuid)
returns table (id uuid, title text, doc jsonb, updated_at timestamptz, mine boolean, author text)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.title, b.doc, b.updated_at, b.owner_id = auth.uid(),
         coalesce((select m.display_name from public.members m
                   where m.org_id = b.org_id and m.user_id = b.owner_id and m.display_name is not null limit 1), '')
  from public.boards b
  where b.org_id = p_org
    and private.is_org_member(p_org, array['owner', 'coach', 'staff', 'viewer'])
  order by b.updated_at desc
$$;

-- One board of an organisation the caller belongs to (to view it or copy it).
create function public.get_org_board(p_board uuid)
returns table (title text, doc jsonb, org_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select b.title, b.doc, b.org_id from public.boards b
  where b.id = p_board and b.org_id is not null
    and private.is_org_member(b.org_id, array['owner', 'coach', 'staff', 'viewer'])
$$;

revoke all on function public.set_board_org(uuid, uuid), public.org_boards(uuid), public.get_org_board(uuid) from public, anon;
grant execute on function public.set_board_org(uuid, uuid), public.org_boards(uuid), public.get_org_board(uuid) to authenticated;
