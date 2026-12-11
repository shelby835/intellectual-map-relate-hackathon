import http from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { parseRequest, isUuid, GraphError } from './contracts.mjs';
import { runWorker } from './runner.mjs';
import { SyncOwner } from './sync-owner.mjs';
import { PgSyncSource } from './sync-source.mjs';
import { GraphSync } from './sync.mjs';

export async function createGraphServer(config) {
  const { storePath, token } = config;
  const owner = typeof config.owner === 'string' ? config.owner.toLowerCase() : config.owner;
  if (!storePath || !isUuid(owner) || typeof token !== 'string' || token.length < 32) throw new Error('Set GRAPH_STORE, GRAPH_USER_ID and GRAPH_SERVICE_TOKEN (at least 32 characters).');
  const store = resolve(storePath);
  const mode = config.mode ?? 'snapshot';
  if (!['snapshot','sync'].includes(mode)) throw new Error('GRAPH_MODE must be snapshot or sync.');
  const demo = config.demo === true;
  if (mode === 'sync' && (demo || store.endsWith('.rl'))) throw new Error('Sync mode requires a dedicated directory store and disables the public demo.');
  let syncEngine, sync, metadata;
  if (mode === 'sync') {
    const source = config.syncSource ?? PgSyncSource.connect(config.databaseUrl);
    syncEngine = new SyncOwner(store, owner);
    sync = new GraphSync(owner, source, syncEngine, config.syncIntervalMs ?? 1000);
    await sync.poll(); sync.start();
  } else metadata = await runWorker(store, owner, null, 10000);
  // Public demo is restricted to this exact, shipped synthetic snapshot.
  if (demo && (owner !== '00000000-0000-4000-8000-000000000001' || metadata.hash !== 'cf8b24880c49259b694093a8032fa795fac322974a70c37b1211e1ec2d6d71b6')) throw new Error('Public demo requires the unchanged synthetic fixture.');
  const demoHtml = demo ? await readFile(new URL('./demo.html', import.meta.url), 'utf8') : null;
  let active = 0;
  const expectedToken = createHash('sha256').update(`Bearer ${token}`).digest();
  const server = http.createServer(async (request, response) => {
    const send = (status, body) => { response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); response.end(JSON.stringify(body)); };
    if (request.method === 'GET' && request.url === '/health') {
      const ready = !sync || (sync.status().appliedRevision !== null && !!syncEngine.child && !['initializing','unavailable','paused'].includes(sync.status().status));
      return send(ready ? 200 : 503, { ok: ready });
    }
    if (demo && request.method === 'GET' && request.url === '/demo') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'", 'X-Content-Type-Options': 'nosniff' });
      return response.end(demoHtml);
    }
    const demoRequest = demo && request.method === 'POST' && request.url === '/demo/explore';
    const provided = createHash('sha256').update(request.headers.authorization ?? '').digest();
    if (!demoRequest && (!timingSafeEqual(expectedToken, provided) || request.headers['x-graph-user-id'] !== owner)) return send(401, { error: 'unauthorized' });
    if (request.method === 'GET' && request.url === '/sync-status') return send(200, sync ? sync.status() : { mode:'c1', status:'snapshot', asOf:metadata.asOf });
    if (!demoRequest && (request.method !== 'POST' || request.url !== '/explore')) return send(404, { error: 'not_found' });
    if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') return send(415, { error: 'json_required' });
    if (active >= 2) return send(503, { error: 'busy' });
    active++;
    try {
      let size = 0; const chunks = [];
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 8192) throw new GraphError('body_too_large', 'Request too large.', 413);
        chunks.push(chunk);
      }
      let parsed;
      try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new GraphError('invalid_json', 'Invalid JSON.'); }
      const input = parseRequest(parsed);
      const result = sync ? await syncEngine.request('explore', input, config.timeoutMs ?? 2000) : await runWorker(store, owner, input, config.timeoutMs ?? 2000);
      // A running service serves one immutable generation. Replacing the file requires restart.
      if (!sync && (result.generation !== metadata.generation || result.hash !== metadata.hash)) throw new GraphError('generation_changed', 'Restart service for a new generation.', 503);
      send(200, sync ? { ...result, sync: sync.status(result) } : result);
    } catch (error) { send(error.status ?? 503, { error: error.code ?? 'engine_unavailable' }); }
    finally { active--; }
  });
  server.requestTimeout = 5000;
  server.headersTimeout = 5000;
  server.keepAliveTimeout = 1000;
  let stopPromise;
  server.stopGraph = () => stopPromise ??= (async () => { if (sync) await sync.stop(); if (syncEngine) await syncEngine.stop(); })();
  server.on('close', () => { void server.stopGraph().catch(() => {}); });
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const server = await createGraphServer({ storePath: process.env.GRAPH_STORE, owner: process.env.GRAPH_USER_ID, token: process.env.GRAPH_SERVICE_TOKEN, demo: process.env.GRAPH_DEMO_ENABLED === 'true', mode: process.env.GRAPH_MODE ?? 'snapshot', databaseUrl: process.env.GRAPH_DATABASE_URL });
    const port = Number(process.env.PORT ?? 7475);
    server.listen(port, process.env.HOST ?? '127.0.0.1', () => console.log(`Graph service listening on port ${port}`));
    const shutdown = () => server.close(async () => { await server.stopGraph(); process.exit(0); });
    process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
  } catch (error) { console.error(error.message); process.exit(1); }
}
