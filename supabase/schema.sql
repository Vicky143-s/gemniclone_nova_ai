-- Optional Supabase Postgres schema for NOVA AI conversation persistence
-- Run this in your Supabase SQL Editor when enabling VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.

create table if not exists public.nova_conversations (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation',
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists nova_conversations_user_updated_idx
  on public.nova_conversations (user_id, updated_at desc);

alter table public.nova_conversations enable row level security;

create policy "Users can view own conversations"
  on public.nova_conversations
  for select
  using (auth.uid() = user_id);

create policy "Users can insert own conversations"
  on public.nova_conversations
  for insert
  with check (auth.uid() = user_id);

create policy "Users can update own conversations"
  on public.nova_conversations
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own conversations"
  on public.nova_conversations
  for delete
  using (auth.uid() = user_id);
