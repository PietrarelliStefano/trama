-- Parity with TrainMind classic (collection `chat`): the assistant's conversation is kept, one per user and
-- team, readable and writable only by that user while they are on the team's staff. No player names reach
-- it (the AI function refuses them); size capped.

create table public.train_chats (
  team_id    uuid not null references public.teams (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  messages   jsonb not null default '[]'::jsonb
             check (jsonb_typeof(messages) = 'array' and pg_column_size(messages) <= 262144),
  updated_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create trigger train_chats_touch before update on public.train_chats
  for each row execute function public.touch_updated_at();

alter table public.train_chats enable row level security;

create policy train_chats_own on public.train_chats for all to authenticated
  using (user_id = auth.uid() and private.is_team_member(team_id, array['owner', 'coach', 'staff']))
  with check (user_id = auth.uid() and private.is_team_member(team_id, array['owner', 'coach', 'staff']));

grant select, insert, update, delete on public.train_chats to authenticated;
