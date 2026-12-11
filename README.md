# Intellectual Map — Find the ideas between ideas

Turn a source into a reviewed knowledge graph, then explore the intermediate concepts connecting two ideas. Intellectual Map uses **Relate 1.5.0** as a persistent graph projection, with Supabase as the hosted source of truth or embedded PGlite for the self-contained local submission mode.

[日本語の概要](README.ja.md) · [Local judging setup (recommended)](docs/local-submission.en.md) · [Hosted C2 setup](docs/c2-setup.en.md)

## What to try

| Entry point | What it demonstrates | Requirements |
|---|---|---|
| Local main application, C2 (recommended) | Actual LLM extraction → review → automatic sync → Relate exploration | Node.js and your selected LLM API key; [local setup](docs/local-submission.en.md) |
| Hosted test-project mode, C2 | Same core flow in a dedicated Supabase project | Operator-provided Supabase/Gemini setup; [advanced setup](docs/submission-mode.en.md) |
| Main application, C2 | Source → actual Gemini extraction → human approval → automatic synchronization → path search | Your own Supabase test project and Gemini key |
| Standalone synthetic demo, C1 | Persistent graph queries, intermediate concepts, direction and hop bounds | Node.js only; no accounts or API keys |

The standalone demo is a reproducible way to inspect Relate. It does not claim to reproduce source ingestion, AI extraction, or automatic C2 synchronization.

## Recommended: local main application (no Supabase account)

From the repository root, run `npm run setup:submission`, copy `.env.judge.example` to `.env.judge.local`, and set **LLM_PROVIDER**, **LLM_MODEL**, and **LLM_API_KEY**. Then run `npm run start:local` and open `http://127.0.0.1:3000/submission`.

Choose **Anthropic/Claude**, **OpenAI**, **Gemini**, or an **OpenAI-compatible endpoint** (also set LLM_BASE_URL). Keys are not interchangeable: choose the matching provider and a model your account can use. No Supabase account, DB password, certificate, Docker, or email sign-in is required for this local mode. See [the full local guide](docs/local-submission.en.md).

The main app uses persistent PGlite as its local source of truth and the same actual C2 SQL/worker to synchronize approved knowledge into embedded Relate. Both stores are created automatically and persist across restarts. Only bundled fictional source notes are accepted. Normal hosted authentication remains available outside local mode.

## Quick start: no-key standalone demo

Use Node.js 22.20 or later (the verified runtime is Node 22.20 on Windows x64). Windows x64 is verified; Linux/container execution is not verified. From the repository root, open PowerShell:

```powershell
cd services/graph
npm ci --ignore-scripts
$env:GRAPH_MODE='snapshot'
$env:GRAPH_STORE='../../examples/relate-demo/knowledge.rl'
$env:GRAPH_USER_ID='00000000-0000-4000-8000-000000000001'
$env:GRAPH_SERVICE_TOKEN=(node -p "require('node:crypto').randomBytes(32).toString('hex')")
$env:GRAPH_DEMO_ENABLED='true'
npm start
```

Open **http://127.0.0.1:7475/demo**. English is the default. Search from Weber to AI automation with outgoing relationships and five hops:

```text
Weber → Rationalization → Bureaucracy → AI automation
```

These five concepts and four relationships are synthetic examples, not academic claims. A two-hop bound cannot reach the destination. Both directions can traverse the example in reverse.

To restart, stop the process and run it again with the same settings and store. To regenerate the synthetic graph, import its JSON to a **new filename**, then change GRAPH_STORE:

```powershell
npm run import -- ../../examples/relate-demo/knowledge.json ../../data/regenerated-demo.rl
```

The importer refuses to overwrite an existing file and verifies imported counts and properties. The public demo is restricted to this exact fixed synthetic owner and content hash. Never enable it for personal data.

## Full application: C2 automatic synchronization

Follow **[the complete English C2 setup guide](docs/c2-setup.en.md)**. It specifies all ten migrations, authentication callbacks, the Gemini provider/model/key location, TLS setup, owner UUID, private configuration, and startup commands.

1. Start the main app using your own Supabase and Gemini configuration.
2. Select English and sign in with the email link.
3. Add `examples/relate-demo/app-e2e-source.en.txt` as a source.
4. Extract with AI, review the actual concepts and evidence, and approve them.
5. Wait for Automatic sync to catch up, then search between the extracted concepts.

No manual export/import occurs in this flow. A source write and its outbox notification commit together in PostgreSQL. A worker captures committed changes and applies the graph update plus its epoch/revision checkpoint in one Relate transaction. It acknowledges only after application; replay is idempotent. Startup, gaps, and resets can rebuild the projection.

English/Japanese switching covers every application screen, including source details, map help and filters, connection proposals, learning lists, Profile/Lookbook/Cabinet, and error pages. Selections, edits, and search results survive switching. Source text, concept names, evidence, AI output, and user-edited titles remain in their original language. Native browser/OS dialogs use their own language settings.

## How and why Relate is used

- **Model:** `Concept` nodes, `RELATES` relationships, and projection metadata. Original IDs and ownership boundaries are retained.
- **C1 mode:** a single immutable `.rl` file, easy to distribute and inspect. Short-lived read-only child processes release the SDK's file handles on exit.
- **C2 mode:** a dedicated persistent directory, with one long-lived writer/connection per owner. It serializes synchronization and exploration and restores its checkpoint on restart.
- **Queries:** Relate/Cypher retrieves adjacency. A bounded breadth-first traversal in JavaScript finds unweighted shortest paths and intermediate concepts. Results are not hardcoded.
- **Consistency:** Supabase remains authoritative. The authenticated Next.js path API checks every returned concept/relationship against the current owner and approved state and refreshes descriptions/evidence. Stale or changed topology can return 409.

Relate explores connected context alongside the existing relational application. This implementation does **not** establish a speed advantage: a small indexed SQLite comparison was faster than this candidate implementation. Embedding similarity remains in Supabase/pgvector; GraphRAG is not implemented.

## Architecture

```text
Browser → Next.js UI/API → Supabase Auth, PostgreSQL, Storage
                    ├──→ Gemini: extraction and optional AI features
                    └──→ Node graph service → embedded Relate

PostgreSQL source change + outbox → C2 worker → Relate projection
```

Relate is embedded inside the Node graph service; it does not require an independently installed Relate database server. The service is an application process added by this integration.

## Persistent data

- Included, inspectable synthetic graph: `examples/relate-demo/knowledge.rl`.
- Regeneration input: `examples/relate-demo/knowledge.json`.
- C2 runtime graph: e.g. `data/c2/graph/`, created for the configured authenticated user, **not included**.
- In hosted mode, source documents, approved knowledge, embeddings, and extraction records remain in the configured Supabase project. Local mode uses `data/local-submission/postgres/` and `data/local-submission/graph/`; runtime data are excluded from distribution.

Only the fixed synthetic `.rl` is allowed into source distribution. Private env files, database credentials, auth sessions, private snapshots, and runtime graph stores are excluded. Only the optional hosted mode needs a separately obtained database CA certificate; local judging mode does not.

## Validation

From `services/graph`:

```powershell
npm test
# Optional browser checks require installed Edge and app development dependencies:
npm run test:app-language
```

From `app`:

```powershell
npm ci --ignore-scripts
npm test
npm run lint:graph
npm run lint:i18n
npm run lint:submission
npm run build
```

The i18n lint command reports existing non-blocking warnings; the original general-purpose lint has a baseline configuration issue. See [validation notes](docs/submission-validation.en.md) for the exact checks, test doubles, and unverified areas.

## Limits

- One graph service per owner; automatic multi-user routing is not provided.
- At most five hops, 200 nodes, and 500 edges per exploration. Truncation differs from no path.
- C2 is eventually consistent. “Current” means through the last successful database check.
- Current authentication/re-authorization does not make an older graph contain newly added shortcuts.
- No verified Linux/Docker deployment, production hosting, large-load guarantee, or hosted multi-connection concurrency/recovery test.
- C2's migration and triggers are implemented; actual production migration was not performed. A separate hosted test project was used.
- No benchmark-based performance improvement is claimed. No GraphRAG implementation is claimed.

## AI assistance and reused work

Intellectual Map is the existing application developed during the contest period. This submission adds the Relate integration, synchronization, path exploration, and bilingual interface to that codebase. OpenAI Codex significantly assisted implementation, tests, investigation, and documentation. Submission-mode extraction supports explicitly selected Anthropic, OpenAI, Gemini, or compatible APIs; judges supply their own provider keys. Optional hosted AI features retain their existing Gemini implementation. Third-party packages and their versions are recorded in both lockfiles.

The project owner retains responsibility for the work and submission. Project-owned code is licensed under the [MIT License](LICENSE). Third-party dependencies retain their own licenses; see [dependency notices](THIRD_PARTY_NOTICES.md). The [1-minute-56-second English-captioned demo](https://youtu.be/gdM9hwNZ7VM) is available on YouTube as Unlisted. Devpost submission has not been completed.

English is the default interface language for first-time visitors, including errors and the standalone demo. An explicitly saved English/Japanese preference is restored; the selector remains available. The demo video uses English UI and English captions throughout.

## Submission provenance and demo

This standalone submission repository is prepared from development snapshot `ee4c2288e7d26596b8400c5cb370d33e2f88e638` (`submission/relate-hackathon`). Its initial history intentionally contains the reviewed source snapshot rather than the development repository's old download caches and local history. The original development repository is preserved. See [provenance](docs/submission-provenance.md).

Public source repository: [https://github.com/shelby835/intellectual-map-relate-hackathon](https://github.com/shelby835/intellectual-map-relate-hackathon).

Watch the [approved demo on YouTube](https://youtu.be/gdM9hwNZ7VM) (Unlisted, 1:56, English burned-in captions, no audio). No public hosted application is required to run the local mode.
