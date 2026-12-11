import { GraphError } from './contracts.mjs';
import { nodeById, adjacency } from './store.mjs';

export function explore(connection, metadata, owner, request) {
  const start = nodeById(connection, owner, request.startId);
  const end = request.operation === 'path' ? nodeById(connection, owner, request.endId) : null;
  if (!start || (request.operation === 'path' && !end)) throw new GraphError('node_not_found', 'Concept is not available in this snapshot.', 404);
  const nodes = new Map([[start.id, start]]), edges = new Map(), parents = new Map();
  const distances = new Map([[start.id, 0]]);
  let frontier = [start.id], truncated = false, exhausted = false;
  let found = request.operation === 'path' && start.id === end.id;
  for (let depth = 1; depth <= request.maxHops && frontier.length && !found; depth++) {
    const budget = 500 - edges.size;
    const rows = adjacency(connection, owner, frontier, request.direction, request.relationTypes, budget + 1);
    if (rows.length > budget) truncated = true;
    const next = [];
    for (const row of rows.slice(0, budget)) {
      if (!nodes.has(row.id) && nodes.size >= 200) { truncated = true; break; }
      const edge = { id: row.edge_id, from_node_id: row.from_node_id, to_node_id: row.to_node_id, relation_type: row.relation_type, evidence: row.evidence };
      edges.set(edge.id, edge);
      if (!nodes.has(row.id)) {
        nodes.set(row.id, { id: row.id, name: row.name, description: row.description, major_name: row.major_name, minor_name: row.minor_name });
        distances.set(row.id, depth); parents.set(row.id, { node: row.parent, edge: edge.id }); next.push(row.id);
      }
    }
    frontier = next;
    found = request.operation === 'path' && nodes.has(end.id);
    if (truncated) break;
    if (!frontier.length) exhausted = true;
  }
  let path = [], pathEdgeIds = [];
  // Once a search budget is hit, do not claim the globally shortest path.
  if (found && !truncated) {
    let id = end.id; path = [id];
    while (id !== start.id) { const parent = parents.get(id); pathEdgeIds.unshift(parent.edge); id = parent.node; path.unshift(id); }
  }
  const isPath = request.operation === 'path';
  const status = truncated ? 'truncated' : isPath ? (found ? 'found' : 'not_found_within_hops') : 'ok';
  return {
    backend: 'relate', ...metadata, status, truncated, maxHops: request.maxHops, direction: request.direction,
    nodes: isPath && path.length ? path.map((id) => nodes.get(id)) : [...nodes.values()],
    edges: isPath && path.length ? pathEdgeIds.map((id) => edges.get(id)) : [...edges.values()],
    path, pathEdgeIds, distance: path.length ? path.length - 1 : null, exhausted,
  };
}
