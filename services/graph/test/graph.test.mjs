import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync, fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { Database } from '@relate/relate';
import { parseRequest, parseSnapshot } from '../src/contracts.mjs';
import { importSnapshot } from '../src/import.mjs';
import { explore } from '../src/explore.mjs';
import { createGraphServer } from '../src/server.mjs';
import { runWorker } from '../src/runner.mjs';

const fixturePath = new URL('../../../examples/relate-demo/knowledge.json', import.meta.url);
const raw = JSON.parse(readFileSync(fixturePath, 'utf8'));
const fixture = parseSnapshot(raw);
const id = (n) => fixture.nodes[n - 1].id;
const request = (overrides = {}) => parseRequest({ operation: 'path', startId: id(1), endId: id(5), direction: 'out', maxHops: 5, ...overrides });
const db = Database.open(':memory:');
const metadata = importSnapshot(db, fixture);
const query = (input) => explore(db.connect(), metadata, fixture.userId, request(input));

test('shortest path has the expected UUIDs, direction and preserved evidence', () => {
  const result = query({});
  assert.equal(result.status, 'found'); assert.equal(result.distance, 3);
  assert.deepEqual(result.path, [id(1), id(2), id(3), id(5)]);
  assert.equal(result.edges[0].evidence, fixture.edges[0].evidence);
});
test('bounds, direction, filters and identity are distinct', () => {
  assert.equal(query({ maxHops: 2 }).status, 'not_found_within_hops');
  assert.equal(query({ startId: id(5), endId: id(1) }).status, 'not_found_within_hops');
  assert.equal(query({ startId: id(5), endId: id(1), direction: 'in' }).distance, 3);
  assert.equal(query({ startId: id(5), endId: id(1), direction: 'both' }).distance, 3);
  assert.equal(query({ relationTypes: ['not a relation'] }).status, 'not_found_within_hops');
  assert.equal(query({ endId: id(1) }).distance, 0);
});
test('neighbors/reachable return unique nodes and do not invent paths', () => {
  const result = query({ operation: 'neighbors', startId: id(2) });
  assert.deepEqual(new Set(result.nodes.map((n) => n.id)), new Set([id(2), id(3), id(4)]));
  assert.deepEqual(result.path, []);
  assert.equal(query({ operation: 'reachable' }).nodes.length, 5);
});
test('unknown fields, invalid hops, snapshots with foreign owners or missing endpoints are rejected', () => {
  assert.throws(() => parseRequest({ ...request(), cypher: 'MATCH (n) DETACH DELETE n' }));
  assert.throws(() => request({ maxHops: 6 }));
  assert.throws(() => request({ maxHops: 1.5 }));
  assert.throws(() => parseSnapshot({ ...raw, nodes: [{ ...raw.nodes[0], user_id: id(2) }] }));
  assert.throws(() => parseSnapshot({ ...raw, nodes: raw.nodes.slice(0, 2) }));
  assert.throws(() => importSnapshot(db, fixture), /empty/);
});
test('owner is checked at start, destination and every intermediate hop', () => {
  assert.throws(() => explore(db.connect(), metadata, id(1), request()), /available/);
  const mixed = Database.open(':memory:');
  importSnapshot(mixed, fixture);
  mixed.connect().query('MATCH (n:Concept {id: $id}) SET n.user_id = $owner', { id: id(3), owner: id(2) });
  assert.equal(explore(mixed.connect(), metadata, fixture.userId, request()).status, 'not_found_within_hops');
});
test('parallel edges and cycles retain identity and terminate', () => {
  const changed = structuredClone(raw);
  changed.edges.push({ ...raw.edges[0], id: '20000000-0000-4000-8000-000000000099', evidence: 'second source' });
  changed.edges.push({ ...raw.edges[0], id: '20000000-0000-4000-8000-000000000098', from_node_id: id(5), to_node_id: id(1) });
  const cyclic = Database.open(':memory:'); const data = parseSnapshot(changed); const meta = importSnapshot(cyclic, data);
  const result = explore(cyclic.connect(), meta, data.userId, request({ operation: 'reachable' }));
  assert.equal(result.nodes.length, 5); assert.equal(result.edges.length, 6);
});
test('high degree search is truncated without claiming no path or shortest path', () => {
  const data = structuredClone(raw); data.nodes = [data.nodes[0]]; data.edges = [];
  for (let n = 2; n <= 205; n++) {
    const nodeId = `30000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    data.nodes.push({ ...raw.nodes[0], id: nodeId, name: `node ${n}` });
    data.edges.push({ ...raw.edges[0], id: `40000000-0000-4000-8000-${String(n).padStart(12, '0')}`, to_node_id: nodeId });
  }
  const limited = Database.open(':memory:'); const parsed = parseSnapshot(data); const meta = importSnapshot(limited, parsed);
  const result = explore(limited.connect(), meta, parsed.userId, parseRequest({ operation: 'path', startId: id(1), endId: data.nodes[1].id }));
  assert.equal(result.status, 'truncated'); assert.equal(result.path.length, 0); assert.ok(result.nodes.length <= 200);
});

test('fresh process reads durable graph; importer refuses overwrite; HTTP enforces auth and schema', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'im-graph-test-')); const store = join(directory, 'graph.rl');
  const imported = spawnSync(process.execPath, ['src/import.mjs', fileURLToPath(fixturePath), store], { cwd: resolve('.'), encoding: 'utf8', windowsHide: true });
  assert.equal(imported.status, 0, imported.stderr);
  assert.equal((await runWorker(store, fixture.userId, request())).distance, 3);
  const backup = join(directory, 'backup.rl'); copyFileSync(store, backup);
  const restored = await runWorker(backup, fixture.userId, request());
  assert.equal(restored.distance, 3); assert.equal(restored.hash, metadata.hash);
  const retry = spawnSync(process.execPath, ['src/import.mjs', fileURLToPath(fixturePath), store], { encoding: 'utf8', windowsHide: true });
  assert.notEqual(retry.status, 0);
  assert.equal((await runWorker(store, fixture.userId, request())).distance, 3);
  await assert.rejects(runWorker(store, fixture.userId, request(), 1), (error) => error.code === 'timeout');
  const token = 'test-token-'.repeat(4);
  const server = await createGraphServer({ storePath: store, owner: fixture.userId, token });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise((done) => server.close(done)));
  const url = `http://127.0.0.1:${server.address().port}`;
  assert.deepEqual(await (await fetch(`${url}/health`)).json(), { ok: true });
  assert.equal((await fetch(`${url}/explore`, { method: 'POST' })).status, 401);
  const call = (input, owner = fixture.userId) => fetch(`${url}/explore`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'X-Graph-User-Id': owner }, body: JSON.stringify(input) });
  assert.equal((await call(request(), id(1))).status, 401);
  assert.equal((await call({ ...request(), userId: fixture.userId })).status, 400);
  const response = await call(request()); assert.equal(response.status, 200); assert.equal((await response.json()).distance, 3);
});

test('full durability recovers an acknowledged WAL write after forced process termination', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'im-durability-test-')); const store = join(directory, 'crash.rl');
  const script = fileURLToPath(new URL('./durability-child.mjs', import.meta.url));
  const writer = fork(script, ['write', store], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true, env: { ...process.env, RELATE_DURABILITY_MODE: 'full' } });
  const timer = setTimeout(() => writer.kill(), 10000);
  try {
    const [message] = await once(writer, 'message'); assert.equal(message.acknowledged, true);
    const exited = once(writer, 'exit'); writer.kill('SIGKILL'); await exited;
  } finally { clearTimeout(timer); writer.kill(); }
  const reader = spawnSync(process.execPath, [script, 'read', store], { encoding: 'utf8', windowsHide: true });
  assert.equal(reader.status, 0, reader.stderr); assert.equal(JSON.parse(reader.stdout).count, 1);
});

test('public demo is opt-in and restricted to the exact synthetic snapshot', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'im-demo-test-')); const store = join(directory, 'graph.rl');
  const imported = spawnSync(process.execPath, ['src/import.mjs', fileURLToPath(fixturePath), store], { encoding: 'utf8', windowsHide: true });
  assert.equal(imported.status, 0, imported.stderr);
  const token = 'test-demo-token-only-'.repeat(2);
  const server = await createGraphServer({ storePath: store, owner: fixture.userId, token, demo: true });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise((done) => server.close(done)));
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/demo`)).status, 200);
  const result = await fetch(`${base}/demo/explore`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request()) });
  assert.equal(result.status, 200); assert.equal((await result.json()).distance, 3);
  const changed = { ...raw, asOf: '2026-12-10T01:00:00.000Z' }; const changedPath = join(directory, 'changed.json'), changedStore = join(directory, 'changed.rl');
  writeFileSync(changedPath, JSON.stringify(changed));
  assert.equal(spawnSync(process.execPath, ['src/import.mjs', changedPath, changedStore], { windowsHide: true }).status, 0);
  await assert.rejects(createGraphServer({ storePath: changedStore, owner: fixture.userId, token, demo: true }), /unchanged synthetic/);
});
