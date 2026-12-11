import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { mkdtempSync, statSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseSnapshot } from '../../services/graph/src/contracts.mjs';

const [engine, countArg, repeatArg, runArg] = process.argv.slice(2);
const count = Number(countArg), repeats = Number(repeatArg), runs = Number(runArg);
const owner = '00000000-0000-4000-8000-000000000001';
const uid = (n, prefix = '10000000') => `${prefix}-0000-4000-8000-${String(n).padStart(12, '0')}`;
let seed = 9173;
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed; };
const nodes = Array.from({ length: count }, (_, i) => ({ id: uid(i + 1), user_id: owner, name: `概念${i + 1}`, description: `合成データ${i + 1}`, status: 'approved' }));
const edges = [];
for (let i = 0; i < count; i++) for (let j = 0; j < 5; j++) {
  let target = j === 0 ? (i + 1) % count : random() % count;
  if (target === i) target = (target + 1) % count;
  edges.push({ id: uid(edges.length + 1, '20000000'), user_id: owner, from_node_id: nodes[i].id, to_node_id: nodes[target].id, relation_type: '関連', evidence: '合成データ', status: 'approved' });
}
const snapshot = parseSnapshot({ version: 1, userId: owner, asOf: '2026-12-10T00:00:00.000Z', nodes, edges });
const directory = mkdtempSync(join(tmpdir(), `im-bench-${engine}-`));
let store, relation, client, query, loadMs, openMs, diskBytes;
const start = performance.now();
if (engine === 'relate') {
  const { Database } = await import('../../services/graph/node_modules/@relate/relate/index.js');
  const { importSnapshot } = await import('../../services/graph/src/import.mjs');
  store = Database.open(join(directory, 'graph'));
  importSnapshot(store, snapshot); relation = store.connect(); relation.setStatementTimeout(2000);
  query = async (text, params) => relation.query(text, params).rows;
  diskBytes = () => readdirSync(join(directory, 'graph'), { recursive: true }).reduce((sum, name) => { const entry = statSync(join(directory, 'graph', name)); return sum + (entry.isFile() ? entry.size : 0); }, 0);
} else {
  if (engine === 'sqlite') {
    store = new DatabaseSync(join(directory, 'graph.sqlite'));
    store.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA cache_size=-8192;');
    query = async (text, params = []) => /^(SELECT|EXPLAIN)/.test(text) ? store.prepare(text).all(...params) : store.prepare(text).run(...params);
    store.exec('CREATE TABLE nodes(id TEXT PRIMARY KEY,user_id TEXT,name TEXT,description TEXT,status TEXT,UNIQUE(user_id,name)); CREATE TABLE edges(id TEXT PRIMARY KEY,user_id TEXT,from_node_id TEXT REFERENCES nodes(id),to_node_id TEXT REFERENCES nodes(id),relation_type TEXT,evidence TEXT,status TEXT);');
    store.exec('BEGIN');
    const insertNode = store.prepare('INSERT INTO nodes VALUES(?,?,?,?,?)'), insertEdge = store.prepare('INSERT INTO edges VALUES(?,?,?,?,?,?,?)');
    nodes.forEach((n) => insertNode.run(n.id, owner, n.name, n.description, n.status));
    edges.forEach((e) => insertEdge.run(e.id, owner, e.from_node_id, e.to_node_id, e.relation_type, e.evidence, e.status));
    store.exec('COMMIT');
    diskBytes = () => ['', '-wal', '-shm'].reduce((sum, suffix) => { try { return sum + statSync(join(directory, `graph.sqlite${suffix}`)).size; } catch { return sum; } }, 0);
  } else {
    const require = createRequire(new URL('../../services/graph/package.json', import.meta.url));
    const { Client } = require('pg'); client = new Client({ connectionString: process.env.PG_BENCH_URL }); await client.connect();
    query = async (text, params = []) => (await client.query(text, params)).rows;
    await query("SET statement_timeout = '2s'");
    await query('CREATE TEMP TABLE nodes(id TEXT PRIMARY KEY,user_id TEXT,name TEXT,description TEXT,status TEXT,UNIQUE(user_id,name)); CREATE TEMP TABLE edges(id TEXT PRIMARY KEY,user_id TEXT,from_node_id TEXT REFERENCES nodes(id),to_node_id TEXT REFERENCES nodes(id),relation_type TEXT,evidence TEXT,status TEXT)');
    await query('BEGIN');
    for (const n of nodes) await query('INSERT INTO nodes VALUES($1,$2,$3,$4,$5)', [n.id, owner, n.name, n.description, n.status]);
    for (const e of edges) await query('INSERT INTO edges VALUES($1,$2,$3,$4,$5,$6,$7)', [e.id, owner, e.from_node_id, e.to_node_id, e.relation_type, e.evidence, e.status]);
    await query('COMMIT');
    diskBytes = async () => Number((await query("SELECT pg_total_relation_size('pg_temp.nodes') + pg_total_relation_size('pg_temp.edges') AS bytes"))[0].bytes);
  }
  await query('CREATE INDEX edges_out ON edges(user_id,status,from_node_id,to_node_id,id)');
  await query('CREATE INDEX edges_in ON edges(user_id,status,to_node_id,from_node_id,id)');
  await query('ANALYZE nodes'); await query('ANALYZE edges');
}
loadMs = performance.now() - start;
// A directory store permits a separate read-only opener beside its writer.
// Never copy an open .rl file. This is a warm PROCESS startup, not cold I/O.
const reopenStart = performance.now();
if (engine !== 'postgres') {
  const opened = spawnSync(process.execPath, [fileURLToPath(new URL('./startup.mjs', import.meta.url)), engine, join(directory, engine === 'relate' ? 'graph' : 'graph.sqlite')], { encoding: 'utf8', windowsHide: true });
  if (opened.status !== 0) throw new Error(opened.stderr);
}
openMs = engine === 'postgres' ? null : performance.now() - reopenStart;

const placeholders = (n, offset = 0) => Array.from({ length: n }, (_, i) => engine === 'postgres' ? `$${i + offset + 1}` : '?').join(',');
const neighborRows = async (frontier, limit) => {
  if (engine === 'relate') return query(`MATCH (a:Concept)-[r:RELATES]->(b:Concept)
    WHERE a.user_id=$owner AND b.user_id=$owner AND r.user_id=$owner AND a.id IN $frontier
    RETURN a.id AS parent,b.id AS id,r.id AS edge_id ORDER BY a.id,r.id LIMIT $limit`, { owner, frontier, limit });
  return query(`SELECT e.from_node_id AS parent,e.to_node_id AS id,e.id AS edge_id FROM edges e JOIN nodes n ON n.id=e.to_node_id AND n.user_id=e.user_id AND n.status='approved' WHERE e.user_id=${placeholders(1)} AND e.status='approved' AND e.from_node_id IN (${placeholders(frontier.length, 1)}) ORDER BY e.from_node_id,e.id LIMIT ${limit}`, [owner, ...frontier]);
};
const reference = new Map(); edges.forEach((edge) => { const list = reference.get(edge.from_node_id) ?? []; list.push({ parent: edge.from_node_id, id: edge.to_node_id, edge_id: edge.id }); reference.set(edge.from_node_id, list); });
for (const list of reference.values()) list.sort((a, b) => a.edge_id.localeCompare(b.edge_id));
async function reachable(provider, startId, hops) {
  const seen = new Map([[startId, 0]]); let frontier = [startId], consumed = 0, truncated = false;
  for (let depth = 1; depth <= hops && frontier.length; depth++) {
    const budget = 500 - consumed;
    const rows = await provider(frontier, budget + 1); if (rows.length > budget) truncated = true;
    const next = [];
    for (const row of rows.slice(0, budget)) { consumed++; if (!seen.has(row.id)) { if (seen.size >= 200) { truncated = true; break; } seen.set(row.id, depth); next.push(row.id); } }
    frontier = next; if (truncated) break;
  }
  return { nodes: [...seen].sort((a, b) => a[0].localeCompare(b[0])), truncated };
}
const referenceProvider = async (frontier, limit) => frontier.flatMap((id) => reference.get(id) ?? []).sort((a, b) => a.parent.localeCompare(b.parent) || a.edge_id.localeCompare(b.edge_id)).slice(0, limit);
const measurements = [];
async function measure(name, fn) {
  for (let i = 0; i < 30; i++) await fn(i);
  const samples = [];
  for (let run = 0; run < runs; run++) for (let i = 0; i < repeats; i++) { const t = performance.now(); await fn(i); samples.push(performance.now() - t); }
  samples.sort((a, b) => a - b);
  measurements.push({ name, samples: samples.length, p50Ms: samples[Math.floor(samples.length * .5)], p95Ms: samples[Math.min(samples.length - 1, Math.floor(samples.length * .95))] });
}
await measure('single_node', async (i) => {
  if (engine === 'relate') return query('MATCH (n:Concept {user_id:$owner,id:$id}) RETURN n.id AS id', { owner, id: nodes[i % count].id });
  return query(`SELECT id FROM nodes WHERE user_id=${placeholders(1)} AND id=${placeholders(1, 1)}`, [owner, nodes[i % count].id]);
});
await measure('adjacency_ids', (i) => neighborRows([nodes[i % count].id], 501));
for (let hops = 1; hops <= 5; hops++) {
  for (const sample of [nodes[0].id, nodes[Math.floor(count / 2)].id]) {
    const actual = await reachable(neighborRows, sample, hops), expected = await reachable(referenceProvider, sample, hops);
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`Correctness mismatch at ${hops} hops.`);
  }
  await measure(`reachable_${hops}_hops`, (i) => reachable(neighborRows, nodes[i % count].id, hops));
}
const tempId = uid(count + 1);
await measure('create_update_delete_commit', async () => {
  if (engine === 'relate') {
    await query('CREATE (:Concept {id:$id,user_id:$owner,name:$name})', { id: tempId, owner, name: 'temporary' });
    await query('MATCH (n:Concept {id:$id}) SET n.description=$value', { id: tempId, value: 'updated' });
    return query('MATCH (n:Concept {id:$id}) DELETE n', { id: tempId });
  }
  await query(`INSERT INTO nodes(id,user_id,name,status) VALUES(${placeholders(4)})`, [tempId, owner, 'temporary', 'approved']);
  await query(`UPDATE nodes SET description=${placeholders(1)} WHERE id=${placeholders(1, 1)}`, ['updated', tempId]);
  return query(`DELETE FROM nodes WHERE id=${placeholders(1)}`, [tempId]);
});
let plan;
if (engine === 'relate') plan = relation.query('EXPLAIN MATCH (n:Concept {id:$id}) RETURN n.id', { id: nodes[0].id }).plan;
else plan = await query(`${engine === 'sqlite' ? 'EXPLAIN QUERY PLAN' : 'EXPLAIN (FORMAT JSON)'} SELECT to_node_id FROM edges WHERE user_id=${placeholders(1)} AND status='approved' AND from_node_id=${placeholders(1, 1)}`, [owner, nodes[0].id]);
if (plan instanceof Promise) plan = await plan;
const report = { engine, loadAndIndexMs: loadMs, warmProcessStartupMs: openMs, diskBytes: await diskBytes(), processRssBytes: process.memoryUsage().rss, processPeakRssKiB: process.resourceUsage().maxRSS, postgresServerMemory: engine === 'postgres' ? 'not measured; client RSS is not server memory' : undefined, correctness: 'matched reference reachability/distance with common bounds', measurements, plan };
if (client) await client.end();
console.log(JSON.stringify(report));
process.exit(0);
