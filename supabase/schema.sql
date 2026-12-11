-- Cozy Prep Hub — Supabase PostgreSQL Schema & Row-Level Security
-- Run this entire script in your Supabase Project -> SQL Editor.

-- 1. User profiles table (automatically synced from Google / Email signups)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- 2. User workspace state table (progress, tasks, notes, sessions, applications, settings)
create table if not exists public.user_states (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  client_updated_at bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.user_states enable row level security;

create policy "Users can view own state"
  on public.user_states for select
  using (auth.uid() = user_id);

create policy "Users can insert own state"
  on public.user_states for insert
  with check (auth.uid() = user_id);

create policy "Users can update own state"
  on public.user_states for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own state"
  on public.user_states for delete
  using (auth.uid() = user_id);

-- 3. Automatic updated_at helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_states_updated_at on public.user_states;
create trigger trg_user_states_updated_at
  before update on public.user_states
  for each row execute function public.set_updated_at();

-- 4. Auto-create profile row when a new user signs up via Google or Email
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture')
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = coalesce(public.profiles.full_name, excluded.full_name),
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5. Explicit table permissions for authenticated users (safe with RLS enabled above)
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.user_states to authenticated;
