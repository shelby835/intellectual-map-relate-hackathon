import { Database } from '@relate/relate';
import { GraphError } from './contracts.mjs';

export function openStore(path, owner) {
  const db = Database.open(path, { readOnly: true });
  const connection = db.connect();
  connection.setStatementTimeout(1500);
  const rows = connection.query('MATCH (m:Projection {user_id: $owner}) RETURN m.generation AS generation, m.asOf AS asOf, m.nodeCount AS nodeCount, m.edgeCount AS edgeCount, m.hash AS hash', { owner }).rows;
  if (rows.length !== 1) throw new GraphError('snapshot_unavailable', 'No valid snapshot for this owner.', 503);
  return { connection, metadata: rows[0] };
}

// Only these three fixed patterns can enter a query; all values are parameters.
const patterns = {
  out: '(a:Concept)-[r:RELATES]->(b:Concept)',
  in: '(a:Concept)<-[r:RELATES]-(b:Concept)',
  both: '(a:Concept)-[r:RELATES]-(b:Concept)',
};
export function nodeById(connection, owner, id) {
  return connection.query('MATCH (n:Concept {user_id: $owner, id: $id}) RETURN n.id AS id, n.name AS name, n.description AS description, n.major_name AS major_name, n.minor_name AS minor_name', { owner, id }).rows[0];
}
export function adjacency(connection, owner, frontier, direction, relationTypes, limit) {
  return connection.query(`MATCH ${patterns[direction]}
    WHERE a.user_id = $owner AND b.user_id = $owner AND r.user_id = $owner
      AND a.id IN $frontier AND (size($types) = 0 OR r.relation_type IN $types)
    RETURN a.id AS parent, b.id AS id, b.name AS name, b.description AS description,
      b.major_name AS major_name, b.minor_name AS minor_name,
      r.id AS edge_id, r.from_node_id AS from_node_id, r.to_node_id AS to_node_id,
      r.relation_type AS relation_type, r.evidence AS evidence
    ORDER BY a.id, r.id LIMIT $limit`, { owner, frontier, types: relationTypes, limit }).rows;
}
