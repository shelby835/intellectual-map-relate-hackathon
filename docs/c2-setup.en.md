# Run the main application with C2 automatic synchronization

The standalone `/demo` is a small C1 graph example. This guide runs the main application: add a source, extract concepts with Gemini, review and approve them, wait for C2 synchronization, and find a path in the knowledge map.

Use Node.js 22.20 or later. Windows x64 has been tested. This integration runs as one graph service per authenticated owner. Multi-user graph-service routing and Linux/container execution have not been validated.

## 1. Prepare a separate Supabase test project

Create a new development project; no existing project or private documents are needed. Enable the Data API. The migrations explicitly configure table grants and row-level security, so automatic grants to every new table are unnecessary.

In SQL Editor, apply these files in order to the new project:

1. `app/supabase/migrations/0001_mvp_schema.sql`
2. `app/supabase/migrations/0002_auth_storage.sql`
3. `app/supabase/migrations/0003_table_grants.sql`
4. `app/supabase/migrations/0004_edge_evidence.sql`
5. `app/supabase/migrations/0005_source_knowledge_links.sql`
6. `app/supabase/migrations/0006_connection_jobs.sql`
7. `app/supabase/migrations/0007_node_categories.sql`
8. `app/supabase/migrations/0008_semantic_search.sql`
9. `app/supabase/migrations/0009_learning_items.sql`
10. `app/supabase/migrations/0010_graph_projection_outbox.sql`

These are initialization migrations, not an idempotent reset script. Do not repeatedly apply them to an existing installation. C2 adds state/outbox tables, source-change triggers, and synchronization functions. Each source write and its change notification share a PostgreSQL transaction; a complete multi-request approval is not one atomic transaction.

Under Authentication → URL Configuration, set Site URL to `http://localhost:3000` and allow `http://localhost:3000/auth/callback` as a redirect URL. Keep email authentication enabled. The user opens the sign-in email in the same browser used to request it.

## 2. Configure the application

Copy `app/.env.example` to `app/.env.local` and fill in:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR-PUBLISHABLE-OR-LEGACY-ANON-KEY
GEMINI_API_KEY=YOUR-GEMINI-KEY
GRAPH_EXPLORER_ENABLED=true
GRAPH_SERVICE_URL=http://127.0.0.1:7475
GRAPH_SERVICE_TOKEN=YOUR-RANDOM-TOKEN-OF-AT-LEAST-32-CHARACTERS
```

Use the project origin as the Supabase URL, with no `/rest/v1` suffix. The variable is named ANON_KEY for compatibility with this code; a publishable key also works. Do not place a secret/service-role API key in that variable. `SUPABASE_SERVICE_ROLE_KEY` is not needed for this app flow.

Gemini is called on the server. The extraction model is `gemini-3.8-flash`, configured in `app/src/lib/ai/gemini.ts`. Optional semantic-search features use `gemini-embedding-001`; the core source-to-path flow does not require generating embeddings. Judges provide their own API key and service quota. Interface language changes do not translate stored source text or force the AI output language.

From `app`:

```powershell
npm ci --ignore-scripts
npm run dev
```

Open `http://localhost:3000/login`, select English, and sign in. In Supabase Authentication → Users, copy the signed-in user's UUID for the next step. Path search can show unavailable until the graph service is started.

## 3. Configure the C2 service

Copy `services/graph/.env.example` to `services/graph/.env.local`. Set:

```dotenv
GRAPH_MODE=sync
GRAPH_STORE=../../data/c2/graph
GRAPH_USER_ID=YOUR-SIGNED-IN-USER-UUID
GRAPH_SERVICE_TOKEN=THE-SAME-TOKEN-AS-THE-APPLICATION
GRAPH_DEMO_ENABLED=false
GRAPH_DATABASE_URL="YOUR-TEST-POSTGRESQL-CONNECTION-STRING"
APP_ENV_FILE=../../app/.env.local
```

Use a dedicated directory store for C2, not the bundled C1 `.rl`. The application never receives the database password or service token in browser code.

Get the PostgreSQL connection string from the project's Connect panel. A Session pooler connection is suitable when the machine cannot reach the direct IPv6 endpoint. Substitute the database password and URL-encode reserved characters in it. Use TLS certificate and hostname verification (`sslmode=verify-full`). Download the project's CA certificate from Database → Settings → SSL Configuration and reference it using the `sslrootcert` URL parameter, with the local path URL-encoded. For example, the non-secret parameter can look like `sslrootcert=C%3A%2Fpath%2Fprod-ca-2021.crt` on Windows. Do not disable certificate verification to resolve a connection error.

For initial development validation, the test project's admin DB connection can perform setup and `c2:check`, which reads `auth.users`. A deployed worker should use a dedicated DB login with only the synchronization-function privileges it needs. The migration grants those functions to `service_role`; a Supabase API key is not a PostgreSQL password. Production role provisioning is outside this submission.

Open a **fresh terminal** in `services/graph`, without C1 `GRAPH_*` environment variables inherited from an earlier demo:

```powershell
npm ci --ignore-scripts
npm run c2:check
node --env-file=.env.local src/server.mjs
```

`c2:check` reads configuration and checks the schema/account; it does not apply migrations. Node does not automatically load this private file when running plain `npm start`; use the `--env-file` command above. The first poll bootstraps the approved graph, and subsequent polls normally run about once per second.

## 4. Rehearse the source-to-path flow

1. In Home, use title `C2 English rehearsal` and paste `examples/relate-demo/app-e2e-source.en.txt` into Notes. Save the source.
2. In Archive, choose Extract with AI. Review the actual suggestions and their evidence; do not assume the model always produces the same concepts.
3. Approve the concepts and relationships you want to keep. Approval reloads the app; the selected interface language persists.
4. In Knowledge Map, inspect Automatic sync. "Up to date" means through the last successful check, not immediate consistency at every instant.
5. Under Paths between ideas, select the actual extracted starting and destination concepts, outgoing relationships, and at most five hops. If the supplied four-concept chain was extracted, Observation Lens → Hypothesis Card has three hops.
6. Inspect intermediate concepts, relation evidence, and Highlight path on the map. Try a two-hop bound to demonstrate the depth limit.

No manual export/import is part of C2. If the graph is still catching up, wait for synchronization before interpreting a missing new relationship. If paused or unavailable, check the service and the private configuration; do not delete the source database or outbox to restart.

## 5. Persistence and rollback

Stop the graph service gracefully, then restart it using the same directory to reuse its checkpoint and persisted graph. Do not run multiple writers against the same store. Logs and the authenticated `/sync-status` endpoint report synchronization; service credentials remain server-side.

To disable graph exploration, set `GRAPH_EXPLORER_ENABLED=false` and stop the service. Sources and approved knowledge remain in Supabase. C2 triggers retain notifications while the service is stopped, so monitor outbox growth during prolonged shutdown. No reverse data migration is needed.

For snapshot C1 import/export, retry/recovery details, and deployment configuration, see `ops/relate/runbook.md`. Those are reference instructions; Docker and production hosting are not prerequisites for a local submission demo.

Official setup references:

- https://supabase.com/docs/guides/database/connecting-to-postgres
- https://supabase.com/docs/guides/platform/ssl-enforcement
- https://supabase.com/docs/guides/getting-started/quickstarts/nextjs
