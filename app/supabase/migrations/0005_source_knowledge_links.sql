create table public.source_nodes (
  source_id uuid not null references public.sources(id) on delete cascade,
  node_id uuid not null references public.nodes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (source_id, node_id)
);

create table public.source_edges (
  source_id uuid not null references public.sources(id) on delete cascade,
  edge_id uuid not null references public.edges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (source_id, edge_id)
);

alter table public.source_nodes enable row level security;
alter table public.source_edges enable row level security;

create policy "source node owner" on public.source_nodes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "source edge owner" on public.source_edges for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.source_nodes to authenticated;
grant select, insert, update, delete on public.source_edges to authenticated;
