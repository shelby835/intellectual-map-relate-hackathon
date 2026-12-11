create extension if not exists "pgcrypto";
create extension if not exists vector;

create type public.source_type as enum ('book', 'paper', 'article', 'video', 'note');
create type public.review_status as enum ('pending', 'approved', 'rejected');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type public.source_type not null,
  title text not null,
  url text,
  status public.review_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.sources(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  position integer,
  created_at timestamptz not null default now()
);

create table public.nodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  status public.review_status not null default 'pending',
  embedding vector,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.edges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  from_node_id uuid not null references public.nodes(id) on delete cascade,
  to_node_id uuid not null references public.nodes(id) on delete cascade,
  relation_type text not null,
  status public.review_status not null default 'pending',
  created_at timestamptz not null default now(),
  check (from_node_id <> to_node_id)
);

create table public.extraction_jobs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued',
  result jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table public.profiles enable row level security;
alter table public.sources enable row level security;
alter table public.notes enable row level security;
alter table public.nodes enable row level security;
alter table public.edges enable row level security;
alter table public.extraction_jobs enable row level security;

create policy "profile owner" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy "source owner" on public.sources for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "note owner" on public.notes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "node owner" on public.nodes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "edge owner" on public.edges for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "job owner" on public.extraction_jobs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
