create table public.learning_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  question text not null,
  reason text not null,
  related_node_ids uuid[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'done', 'dismissed')),
  created_at timestamptz not null default now()
);

alter table public.learning_items enable row level security;
create policy "learning item owner" on public.learning_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.learning_items to authenticated;
