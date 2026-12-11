alter table public.nodes
  alter column embedding type vector(768) using embedding::vector(768);

create index if not exists nodes_embedding_cosine_idx
  on public.nodes using ivfflat (embedding vector_cosine_ops) with (lists = 100);

create or replace function public.match_nodes(
  query_embedding vector(768),
  match_count integer default 5
)
returns table (id uuid, name text, description text, similarity double precision)
language sql stable security invoker set search_path = public
as $$
  select nodes.id, nodes.name, nodes.description, 1 - (nodes.embedding <=> query_embedding) as similarity
  from public.nodes
  where nodes.user_id = auth.uid() and nodes.status = 'approved' and nodes.embedding is not null
  order by nodes.embedding <=> query_embedding
  limit greatest(match_count, 1);
$$;

grant execute on function public.match_nodes(vector(768), integer) to authenticated;
