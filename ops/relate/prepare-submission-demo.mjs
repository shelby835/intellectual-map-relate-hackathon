// One-time setup through Supabase's admin API. Runtime uses only an ordinary user's password login.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { randomBytes } from 'node:crypto';

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(resolve(root, 'app/package.json'));
const { createClient } = require('@supabase/supabase-js');
const appFile = resolve(root, 'app/.env.submission.local');
const graphFile = resolve(root, 'services/graph/.env.submission.local');
const project = process.argv[process.argv.indexOf('--project') + 1];
const dataset = 'intellectual-map-fictional-v1';
const serialize = values => Object.entries(values).map(([key, value]) => `${key}=${JSON.stringify(String(value))}`).join('\n') + '\n';

try {
  if (!process.argv.includes('--project') || !/^[a-z0-9]{20}$/.test(project)) throw new Error('Provide --project with the dedicated test project reference.');
  const base = parseEnv(await readFile(resolve(root, 'app/.env.local'), 'utf8'));
  const graph = parseEnv(await readFile(resolve(root, 'services/graph/.env.local'), 'utf8'));
  const target = new URL(base.NEXT_PUBLIC_SUPABASE_URL);
  if (target.origin !== `https://${project}.supabase.co` || target.pathname !== '/') throw new Error('Test project mismatch; no account created.');
  if (!base.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Set SUPABASE_SERVICE_ROLE_KEY in the private app/.env.local for setup only.');
  if (!graph.GRAPH_DATABASE_URL || !base.GEMINI_API_KEY) throw new Error('Configure the test database and Gemini before setup.');
  const db = new URL(graph.GRAPH_DATABASE_URL);
  if (!(decodeURIComponent(db.username).endsWith(`.${project}`) || db.hostname === `db.${project}.supabase.co`)) throw new Error('Test database mismatch; no account created.');
  const admin = createClient(target.origin, base.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  let previous;
  try { previous = parseEnv(await readFile(appFile, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  let owner, email, password;
  if (previous?.SUBMISSION_DEMO_USER_ID) {
    const { data, error } = await admin.auth.admin.getUserById(previous.SUBMISSION_DEMO_USER_ID);
    if (error || data.user?.app_metadata?.submission_demo !== true || data.user?.app_metadata?.dataset !== dataset || data.user?.app_metadata?.project_ref !== project || data.user.email !== previous.SUBMISSION_DEMO_EMAIL) throw new Error('Existing demo account mismatch; no account changed.');
    owner = data.user.id; email = previous.SUBMISSION_DEMO_EMAIL; password = previous.SUBMISSION_DEMO_PASSWORD;
  } else {
    email = `im-demo-${randomBytes(8).toString('hex')}@example.invalid`; password = randomBytes(32).toString('hex');
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { submission_demo: true, dataset, project_ref: project } });
    if (error || !data.user) throw new Error('Admin account creation failed. Check the test project key; values are hidden.');
    owner = data.user.id;
  }
  const publicClient = createClient(target.origin, base.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await publicClient.auth.signInWithPassword({ email, password });
  if (error || data.user?.id !== owner) throw new Error('Ordinary demo-user login failed; no runtime files written.');
  const token = previous?.GRAPH_SERVICE_TOKEN || randomBytes(32).toString('hex');
  // Admin key is omitted from both generated runtime files. No secrets are printed.
  await writeFile(appFile, serialize({ NEXT_PUBLIC_SUPABASE_URL: target.origin, NEXT_PUBLIC_SUPABASE_ANON_KEY: base.NEXT_PUBLIC_SUPABASE_ANON_KEY, GEMINI_API_KEY: base.GEMINI_API_KEY, GRAPH_EXPLORER_ENABLED: 'true', GRAPH_SERVICE_URL: 'http://127.0.0.1:7477', GRAPH_SERVICE_TOKEN: token, SUBMISSION_DEMO_ENABLED: 'true', SUBMISSION_DEMO_PROJECT_REF: project, SUBMISSION_DEMO_USER_ID: owner, SUBMISSION_DEMO_EMAIL: email, SUBMISSION_DEMO_PASSWORD: password }), { mode: 0o600 });
  await writeFile(graphFile, serialize({ GRAPH_MODE: 'sync', GRAPH_STORE: '../../data/submission-demo/graph', GRAPH_USER_ID: owner, GRAPH_SERVICE_TOKEN: token, GRAPH_DEMO_ENABLED: 'false', GRAPH_DATABASE_URL: graph.GRAPH_DATABASE_URL, APP_ENV_FILE: '../../app/.env.submission.local', PORT: '7477' }), { mode: 0o600 });
  console.log('Dedicated fictional-demo user authenticated; private runtime files prepared. Values hidden. No email was sent.');
} catch (error) {
  const safe = /^(Provide |Set |Configure |Test |Existing |Admin account creation|Ordinary demo-user)/;
  console.error(safe.test(error.message) ? error.message : 'Submission setup failed. Check private settings; values are hidden.');
  process.exitCode = 1;
}
