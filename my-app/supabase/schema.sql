-- Run this once in the Supabase SQL editor (Project → SQL Editor → New query).
-- user_id stores the Firebase UID (text), not a Supabase auth.users id —
-- identity lives in Firebase, Supabase is only the data store.

create extension if not exists pgcrypto;

create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  title text not null default 'Untitled note',
  preview text not null default '',
  content text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notes_user_id_updated_at_idx on notes (user_id, updated_at desc);

create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  title text not null default 'New task',
  description text not null default '',
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  due_date date,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists tasks_user_id_created_at_idx on tasks (user_id, created_at desc);

create table if not exists alerts (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  title text not null,
  message text not null default '',
  type text not null default 'info' check (type in ('info', 'warning', 'error', 'success')),
  timestamp timestamptz not null default now(),
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists alerts_user_id_created_at_idx on alerts (user_id, created_at desc);

-- RLS is enabled with no policies: only the Next.js server (using the
-- service-role key, which bypasses RLS) can read or write these tables. No
-- other client — including the anon key — gets access.
alter table notes enable row level security;
alter table tasks enable row level security;
alter table alerts enable row level security;
