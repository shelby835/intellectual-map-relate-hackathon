import { createHash, randomUUID } from 'node:crypto';
import { GraphError } from './contracts.mjs';
import { parseSyncBatch } from './sync-batch.mjs';

export function projectionMetadata(connection, owner) {
  return connection.query(`MATCH (m:Projection {user_id:$owner}) RETURN m.generation AS generation,m.hash AS hash,m.asOf AS asOf,
    m.nodeCount AS nodeCount,m.edgeCount AS edgeCount,m.syncRevision AS syncRevision,m.sourceEpoch AS sourceEpoch`, { owner }).rows[0] ?? null;
}

export function applySyncBatch(db, owner, input, connection) {
  const batch = parseSyncBatch(input, owner);
  connection.setStatementTimeout(10000);
  connection.begin();
  try {
    const current = projectionMetadata(connection, owner);
    const currentRevision = current?.syncRevision ?? '-1', currentEpoch = current?.sourceEpoch ?? null;
    if (currentEpoch === batch.epoch && BigInt(batch.targetRevision) <= BigInt(currentRevision)) { connection.rollback(); return current; }
    if (batch.fromRevision !== currentRevision || batch.fromEpoch !== currentEpoch) throw new GraphError('projection_base_mismatch', 'Batch does not match local checkpoint.', 409);
    if ((!current || batch.epoch !== currentEpoch) && !batch.full) throw new GraphError('bootstrap_required', 'A full capture is required.', 409);
    if (batch.full) {
      connection.query('MATCH (n:Concept {user_id:$owner}) DETACH DELETE n', { owner });
    } else {
      const replacedEdges = [...new Set([...batch.affectedEdgeIds, ...batch.edges.map((e) => e.id)])];
      connection.query(`MATCH ()-[r:RELATES]->() WHERE r.user_id=$owner AND
        (r.id IN $edges OR r.from_node_id IN $nodes OR r.to_node_id IN $nodes) DELETE r`, { owner, edges: replacedEdges, nodes: batch.affectedNodeIds });
      const present = new Set(batch.nodes.map((n) => n.id));
      const removed = batch.affectedNodeIds.filter((id) => !present.has(id));
      connection.query('MATCH (n:Concept {user_id:$owner}) WHERE n.id IN $removed DETACH DELETE n', { owner, removed });
    }
    for (let i = 0; i < batch.nodes.length; i += 250) connection.query('UNWIND $rows AS row MERGE (n:Concept {id:row.id}) SET n=row', { rows: batch.nodes.slice(i, i + 250) });
    for (let i = 0; i < batch.edges.length; i += 250) {
      const rows = batch.edges.slice(i, i + 250);
      const result = connection.query(`UNWIND $rows AS row MATCH (a:Concept {id:row.from_node_id,user_id:$owner}),
        (b:Concept {id:row.to_node_id,user_id:$owner}) CREATE (a)-[r:RELATES]->(b) SET r=row RETURN r.id AS id`, { rows, owner });
      if (result.rows.length !== rows.length) throw new GraphError('missing_endpoint', 'An edge endpoint is missing.', 409);
    }
    const nodeCount = connection.query('MATCH (n:Concept {user_id:$owner}) RETURN count(n) AS count', { owner }).rows[0].count;
    const edgeCount = connection.query('MATCH ()-[r:RELATES]->() WHERE r.user_id=$owner RETURN count(r) AS count', { owner }).rows[0].count;
    if (nodeCount>100000 || edgeCount>500000) throw new GraphError('capacity_exceeded', 'Projection exceeds the configured capacity.', 503);
    if (batch.full && (nodeCount!==batch.nodes.length || edgeCount!==batch.edges.length)) throw new GraphError('projection_mismatch', 'Full projection counts differ.', 503);
    const metadata = {
      generation: batch.full ? randomUUID() : current.generation,
      hash: createHash('sha256').update(JSON.stringify({ previous: current?.hash ?? null, batch })).digest('hex'),
      asOf: batch.asOf, nodeCount, edgeCount, syncRevision: batch.targetRevision, sourceEpoch: batch.epoch,
    };
    connection.query('MERGE (m:Projection {user_id:$owner}) SET m=$metadata, m.user_id=$owner', { owner, metadata });
    connection.commit(); // checkpoint travels atomically with graph mutations in the WAL
    return metadata;
  } catch (error) { try { connection.rollback(); } catch { /* already failed */ } throw error; }
}
