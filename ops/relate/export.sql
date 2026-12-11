-- Run as the authenticated user, or replace auth.uid() with one explicitly
-- selected user UUID in a trusted administrative SQL session.
-- One statement gives all tables the same PostgreSQL MVCC snapshot.
-- Save the result privately as data/snapshot.json. Do not commit this output.
with owner as (select auth.uid() as id),
approved_nodes as (
  select n.id, n.user_id, n.name, n.description, n.status,
         c.major_name, c.minor_name
  from public.nodes n cross join owner o
  left join public.node_categories c on c.node_id = n.id and c.user_id = o.id
  where n.user_id = o.id and n.status = 'approved'
), approved_edges as (
  select e.id, e.user_id, e.from_node_id, e.to_node_id,
         e.relation_type, e.evidence, e.status
  from public.edges e cross join owner o
  join approved_nodes a on a.id = e.from_node_id
  join approved_nodes b on b.id = e.to_node_id
  where e.user_id = o.id and e.status = 'approved'
)
select jsonb_build_object(
  'version', 1, 'userId', (select id from owner),
  'asOf', statement_timestamp(),
  'nodes', coalesce((select jsonb_agg(n order by n.id) from approved_nodes n), '[]'::jsonb),
  'edges', coalesce((select jsonb_agg(e order by e.id) from approved_edges e), '[]'::jsonb)
) as snapshot;
