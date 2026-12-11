import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { parseEnv } from 'node:util';
import pg from 'pg';

// Read-only readiness check. Never applies migrations or prints configuration values.
const configPath = resolve(process.argv[2] ?? '.env.local');
let pool;
try {
  const config = parseEnv(await readFile(configPath, 'utf8'));
  const required = ['GRAPH_DATABASE_URL', 'GRAPH_USER_ID', 'GRAPH_SERVICE_TOKEN', 'APP_ENV_FILE'];
  const missing = required.filter(key => !config[key]?.trim());
  if (missing.length) throw new Error(`Missing settings: ${missing.join(', ')}`);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(config.GRAPH_USER_ID)) throw new Error('GRAPH_USER_ID must be a UUID.');
  if (config.GRAPH_SERVICE_TOKEN.length < 32) throw new Error('GRAPH_SERVICE_TOKEN must contain at least 32 characters.');
  if (config.GRAPH_MODE !== 'sync' || config.GRAPH_DEMO_ENABLED !== 'false') throw new Error('Set GRAPH_MODE=sync and GRAPH_DEMO_ENABLED=false.');
  if (!config.GRAPH_STORE || config.GRAPH_STORE.endsWith('.rl')) throw new Error('Set a dedicated directory GRAPH_STORE for C2.');
  const app = parseEnv(await readFile(resolve(dirname(configPath), config.APP_ENV_FILE), 'utf8'));
  const appMissing = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'GEMINI_API_KEY'].filter(key => !app[key]?.trim());
  if (appMissing.length) throw new Error(`Missing application settings: ${appMissing.join(', ')}`);
  if (app.GRAPH_EXPLORER_ENABLED !== 'true' || app.GRAPH_SERVICE_TOKEN !== config.GRAPH_SERVICE_TOKEN) throw new Error('Enable GRAPH_EXPLORER_ENABLED and use matching GRAPH_SERVICE_TOKEN in both files.');
  const endpoint = new URL(app.GRAPH_SERVICE_URL);
  if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password) throw new Error('Invalid GRAPH_SERVICE_URL.');
  const database = new URL(config.GRAPH_DATABASE_URL);
  if (!['postgres:', 'postgresql:'].includes(database.protocol)) throw new Error('GRAPH_DATABASE_URL must be a PostgreSQL connection string.');
  console.log('Local settings: ready (values hidden).');
  if (!process.argv.includes('--offline')) {
    pool = new pg.Pool({ connectionString: config.GRAPH_DATABASE_URL, max: 1, connectionTimeoutMillis: 5000, query_timeout: 10000 });
    const client = await pool.connect();
    try {
      await client.query('begin read only');
      const { rows } = await client.query(`select
        to_regclass('public.graph_projection_state') is not null as state_ready,
        to_regclass('public.graph_projection_outbox') is not null as outbox_ready,
        to_regprocedure('public.graph_projection_claim(uuid,integer)') is not null as functions_ready,
        exists(select 1 from auth.users where id=$1::uuid) as owner_ready`, [config.GRAPH_USER_ID]);
      if (!Object.values(rows[0]).every(Boolean)) throw new Error('Database setup incomplete: verify C2 migration and the selected test account.');
      await client.query('rollback');
      console.log('Read-only database schema/account check: passed. Runtime permissions and end-to-end behavior still need verification.');
    } finally { client.release(); }
  }
} catch (error) {
  // PostgreSQL errors can include host names, usernames or connection strings.
  const known = /^(Missing settings:|Missing application settings:|GRAPH_|Set |Enable |Invalid GRAPH_|Database setup incomplete:)/;
  console.error(known.test(error.message) ? error.message : 'Readiness check failed. Verify private file paths, connectivity and database access; configuration values are hidden.');
  process.exitCode = 1;
} finally { await pool?.end(); }
