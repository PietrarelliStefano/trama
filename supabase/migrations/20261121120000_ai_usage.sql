-- Trama Train AI (docs/TRAIN_STAGIONE_E_GIOCATORI.md F12, §8; ARCHITETTURA §4.3): one row per request to
-- `/api/ai`, written by the function with the user's own token, so the daily limit is counted per user. No
-- prompt and no answer are stored: only who, when and what kind.

create table public.ai_usage (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  org_id     uuid null references public.orgs (id) on delete cascade,
  kind       text not null check (kind in ('week', 'session', 'chat')),
  created_at timestamptz not null default now()
);
create index ai_usage_user on public.ai_usage (user_id, created_at);

alter table public.ai_usage enable row level security;
create policy ai_usage_select on public.ai_usage for select to authenticated using (user_id = auth.uid());
create policy ai_usage_insert on public.ai_usage for insert to authenticated
  with check (user_id = auth.uid() and (org_id is null or private.is_org_member(org_id, array['owner', 'coach', 'staff'])));
revoke all on public.ai_usage from anon, authenticated;
grant select, insert on public.ai_usage to authenticated;
