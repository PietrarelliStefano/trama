-- The assistant keeps every conversation, as TrainMind did (collection `chat`, «Storico»): one row per
-- conversation, the person's own (as train_chats), at most 30 per person and team (the oldest go). No player
-- names reach it (the AI function refuses them); size capped. The single conversation kept so far becomes the
-- first saved one; train_chats stays for the apps already open and is no longer written.

create table public.train_chat_threads (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.teams (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title      text not null default '' check (char_length(title) <= 120),
  messages   jsonb not null default '[]'::jsonb
             check (jsonb_typeof(messages) = 'array' and pg_column_size(messages) <= 262144),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index train_chat_threads_list on public.train_chat_threads (team_id, user_id, updated_at desc);

create trigger train_chat_threads_touch before update on public.train_chat_threads
  for each row execute function public.touch_updated_at();

alter table public.train_chat_threads enable row level security;

create policy train_chat_threads_own on public.train_chat_threads for all to authenticated
  using (user_id = auth.uid() and private.is_team_member(team_id, array['owner', 'coach', 'staff']))
  with check (user_id = auth.uid() and private.is_team_member(team_id, array['owner', 'coach', 'staff']));

grant select, insert, update, delete on public.train_chat_threads to authenticated;

-- Only the 30 most recent conversations of a person and team stay.
create function private.train_chat_threads_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.train_chat_threads
  where team_id = new.team_id and user_id = new.user_id
    and id in (
      select id from public.train_chat_threads
      where team_id = new.team_id and user_id = new.user_id
      order by updated_at desc, created_at desc
      offset 30
    );
  return null;
end $$;
revoke all on function private.train_chat_threads_cap() from public;

create trigger train_chat_threads_cap after insert on public.train_chat_threads
  for each row execute function private.train_chat_threads_cap();

insert into public.train_chat_threads (team_id, user_id, title, messages, created_at, updated_at)
select c.team_id, c.user_id,
       left(regexp_replace(coalesce((select m ->> 'content' from jsonb_array_elements(c.messages) m
                                     where m ->> 'role' = 'user' limit 1), ''), '\s+', ' ', 'g'), 70),
       c.messages, c.updated_at, c.updated_at
from public.train_chats c
where jsonb_array_length(c.messages) > 0;
