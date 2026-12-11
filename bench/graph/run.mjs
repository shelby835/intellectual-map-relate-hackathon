// Orchestrates isolated benchmark processes so RSS values are not cumulative
// across engines. PostgreSQL only uses session-local TEMP tables.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = dirname(fileURLToPath(import.meta.url));
const nodes = Number(process.env.BENCH_NODES ?? 1000);
const repeats = Number(process.env.BENCH_REPEATS ?? 300);
const runs = Number(process.env.BENCH_RUNS ?? 3);
if (![nodes, repeats, runs].every((n) => Number.isInteger(n) && n > 0) || nodes < 2 || nodes > 100000 || repeats > 10000 || runs > 10) throw new Error('Invalid benchmark bounds.');
const result = { createdAt: new Date().toISOString(), node: process.version, platform: `${process.platform}/${process.arch}`, nodes, edgesPerNode: 5, warmup: 30, repeats, runs, scope: 'same-host engine queries; no LLM/network; reachability capped to 200 nodes and 500 edges', engines: [] };
for (const engine of ['sqlite', 'relate', 'postgres']) {
  if (engine === 'postgres' && !process.env.PG_BENCH_URL) { result.engines.push({ engine, skipped: true, reason: 'PG_BENCH_URL not configured; no PostgreSQL performance claim.' }); continue; }
  const child = spawnSync(process.execPath, [resolve(directory, 'worker.mjs'), engine, String(nodes), String(repeats), String(runs)], { encoding: 'utf8', windowsHide: true, timeout: 600000, maxBuffer: 2 * 1024 * 1024 });
  if (child.status !== 0) throw new Error(`${engine} benchmark failed: ${child.stderr || child.error?.message}`);
  const output = JSON.parse(child.stdout);
  result.engines.push(output);
}
const output = resolve(directory, 'results', `benchmark-${Date.now()}.json`);
mkdirSync(dirname(output), { recursive: true }); writeFileSync(output, JSON.stringify(result, null, 2));
console.log(JSON.stringify({ output, ...result }, null, 2));
