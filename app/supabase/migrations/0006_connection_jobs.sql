create table public.connection_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'processing',
  result jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table public.connection_jobs enable row level security;

create policy "connection job owner" on public.connection_jobs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.connection_jobs to authenticated;
