import { readFile, mkdir, stat, open } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Database } from '@relate/relate';
import { parseSnapshot } from './contracts.mjs';

export function importSnapshot(db, snapshot) {
  const connection = db.connect();
  const hash = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
  const metadata = { generation: hash.slice(0, 24), hash, asOf: snapshot.asOf, nodeCount: snapshot.nodes.length, edgeCount: snapshot.edges.length };
  connection.query('CREATE CONSTRAINT concept_id IF NOT EXISTS FOR (n:Concept) REQUIRE n.id IS UNIQUE');
  connection.begin();
  try {
    // Import only into an empty generation. Never MERGE by name or collapse parallel edges.
    if (connection.query('MATCH (n) RETURN count(n) AS count').rows[0].count !== 0) throw new Error('Destination is not empty.');
    for (let index = 0; index < snapshot.nodes.length; index += 250) {
      connection.query('UNWIND $rows AS row CREATE (n:Concept) SET n = row', { rows: snapshot.nodes.slice(index, index + 250) });
    }
    for (let index = 0; index < snapshot.edges.length; index += 250) {
      connection.query('UNWIND $rows AS row MATCH (a:Concept {id: row.from_node_id}), (b:Concept {id: row.to_node_id}) CREATE (a)-[r:RELATES]->(b) SET r = row', { rows: snapshot.edges.slice(index, index + 250) });
    }
    const nodeCount = connection.query('MATCH (n:Concept) RETURN count(n) AS count').rows[0].count;
    const edgeCount = connection.query('MATCH ()-[r:RELATES]->() RETURN count(r) AS count').rows[0].count;
    if (nodeCount !== metadata.nodeCount || edgeCount !== metadata.edgeCount) throw new Error('Imported counts differ.');
    const readNodes = connection.query('MATCH (n:Concept) RETURN properties(n) AS value').rows.map((row) => row.value);
    const readEdges = connection.query('MATCH ()-[r:RELATES]->() RETURN properties(r) AS value').rows.map((row) => row.value);
    const canonical = (rows, template) => rows.map((row) => Object.fromEntries(Object.keys(template).map((key) => [key, row[key] ?? null]))).sort((a, b) => a.id.localeCompare(b.id));
    const restored = { ...snapshot, nodes: snapshot.nodes.length ? canonical(readNodes, snapshot.nodes[0]) : [], edges: snapshot.edges.length ? canonical(readEdges, snapshot.edges[0]) : [] };
    if (createHash('sha256').update(JSON.stringify(restored)).digest('hex') !== hash) throw new Error('Imported properties differ.');
    connection.query('CREATE (m:Projection) SET m = $metadata', { metadata: { ...metadata, user_id: snapshot.userId } });
    connection.commit(); db.checkpoint(); return metadata;
  } catch (error) { try { connection.rollback(); } catch { /* failed transaction */ } throw error; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , inputPath, outputPath] = process.argv;
    if (!inputPath || !outputPath) throw new Error('Usage: npm run import -- input.json new-generation.rl');
    if ((await stat(inputPath)).size > 64 * 1024 * 1024) throw new Error('Snapshot exceeds 64 MiB import limit.');
    const snapshot = parseSnapshot(JSON.parse((await readFile(inputPath, 'utf8')).replace(/^\uFEFF/, '')));
    const destination = resolve(outputPath);
    if (!destination.endsWith('.rl')) throw new Error('Use a new .rl file for this MVP.');
    await mkdir(dirname(destination), { recursive: true });
    // Exclusive reservation prevents overwriting any existing generation.
    const reservation = await open(destination, 'wx'); await reservation.close();
    const metadata = importSnapshot(Database.open(destination), snapshot);
    console.log(JSON.stringify({ ...metadata, store: destination })); process.exit(0);
  } catch (error) { console.error(error.message); process.exit(1); }
}
