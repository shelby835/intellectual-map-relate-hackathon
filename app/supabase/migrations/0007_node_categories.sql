create table public.node_categories (
  node_id uuid primary key references public.nodes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  major_name text not null,
  minor_name text not null,
  updated_at timestamptz not null default now()
);

alter table public.node_categories enable row level security;

create policy "node category owner" on public.node_categories
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.node_categories to authenticated;
