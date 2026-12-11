# Local submission mode — no Supabase setup

This mode runs the main application's source registration, actual LLM extraction, review/approval, C2 automatic synchronization, and Relate path exploration. Judges do not need a Supabase account, email login, DB password, CA certificate, Docker, or a separate PostgreSQL installation.

## Quick start

Use Node.js **22.20 or later**, npm, and a supported native Relate platform. Windows x64 is verified; Linux/macOS are not verified here. From the repository root:

```powershell
npm run setup:submission
Copy-Item .env.judge.example .env.judge.local
```

Edit `.env.judge.local` with a text editor. Select the provider explicitly, enter a model available to your account, and set that provider's API key. The file is ignored by Git. Do not paste keys into a browser, commit them, or use a ChatGPT/Claude consumer subscription credential in place of an API key.

```dotenv
LLM_PROVIDER=anthropic
LLM_MODEL=YOUR_CLAUDE_MODEL_ID
LLM_API_KEY=YOUR_ANTHROPIC_API_KEY
```

Then:

```powershell
npm run start:local
```

Open **http://127.0.0.1:3000/submission**. The launcher automatically creates the local schema, C2 SQL functions/triggers, PostgreSQL-compatible data directory and Relate graph directory. No manual DB setup or graph import is required. The first startup may take a few seconds.

`setup:submission` installs the two lockfile dependency trees and builds Next.js. A fresh source extraction is recommended. Ordinary `npm start` inside app continues to use the normal Supabase authentication setup; `npm run start:local` at the repository root explicitly selects local submission mode. The older hosted test-project mode remains documented separately in [submission-mode.en.md](submission-mode.en.md).

## Provider selection

| LLM_PROVIDER | Protocol / key | LLM_MODEL | LLM_BASE_URL |
|---|---|---|---|
| `anthropic` | Claude Messages API, Anthropic API key | Required, use an available Claude model ID | Not used; fixed Anthropic endpoint |
| `openai` | OpenAI Chat Completions, OpenAI API key | Required, a model supporting JSON object output | Not used; fixed OpenAI endpoint |
| `gemini` | Native Google Gemini API, Gemini API key | Required in local launcher | Not used |
| `openai-compatible` | Chat Completions-compatible endpoint and its own key | Required, supports JSON object output | Required API base URL |

Compatible example:

```dotenv
LLM_PROVIDER=openai-compatible
LLM_MODEL=YOUR_MODEL_ID
LLM_API_KEY=YOUR_ENDPOINT_API_KEY
LLM_BASE_URL=https://your-provider.example/v1/
```

For a Gemini compatibility endpoint the official base URL is `https://generativelanguage.googleapis.com/v1beta/openai/`; use a Google API key there. Choose a model enabled for your account. A custom endpoint receives the selected API key and fictional source content, so use only a destination you trust. HTTPS is required except for a loopback HTTP model server.

Restart the launcher after editing provider settings. The same local knowledge and graph persist. Keys are never guessed by prefix and never silently retried against another provider. Only the extraction workflow supports this provider selection; optional OCR, embeddings, categorization, and other AI features in the normal application retain their existing implementation. Those mutation features are disabled in submission mode.

## Try the workflow

1. Choose English or Japanese, then **Load fictional example** and **Save source**.
2. Open **Archive**, find the newest source, and choose **Extract with AI**.
3. Review actual concepts, relation directions, and source evidence. Include/exclude candidates, then **Approve selected suggestions**. Candidate text is read-only in submission mode.
4. Open **Knowledge Map**, wait for **Automatic sync: Up to date as of the last check**.
5. Select actual start and destination concepts, **Both directions**, and at most five hops, then **Find a path**. For the verified four-concept workflow, Observation Lens to Hypothesis Card is three hops; two hops cannot reach it. Model output can vary.
6. Switch UI language; original knowledge stays in its source language.
7. Stop with Ctrl+C, restart with the same command, and explore again to check persistence.

Source registration is deliberately limited to bundled fictional notes. Uploads, arbitrary URLs/documents and unrelated mutation features remain disabled. This local single-user mode has a dedicated local identity, not a fabricated Supabase session or a bypass of hosted RLS. All local data belong to that one identity.

## Data and architecture

```text
Browser → Next.js main UI/API → Local data service → PGlite (persistent PostgreSQL)
                    │                                    │ approval + outbox
                    ├→ Selected LLM API                  ▼
                    └→ Graph service ← C2 worker → Embedded Relate (persistent)
```

PGlite owns `data/local-submission/postgres/`. Relate owns `data/local-submission/graph/`. The same production C2 migration `0010_graph_projection_outbox.sql`, capture/ack logic, graph worker, and Relate query engine are reused. The local source schema is a separate limited schema for the submitted workflow; it is not the full hosted Supabase platform. Local approval is one PostgreSQL transaction and cannot be replayed after success.

The launcher keeps one DB connection owner and one Relate writer. A private random token protects internal loopback APIs; it is never put in client-side code or the settings file. Services bind to 127.0.0.1. This is not a public anonymous hosting mode. Keep the app on loopback.

Optional settings in `.env.judge.local`:

```dotenv
LOCAL_APP_PORT=3000
LOCAL_GRAPH_PORT=7488
LOCAL_API_PORT=7489
LOCAL_DATA_DIR=data/local-submission
```

Ports must differ. Do not share the same local data directory between launchers. To begin a separate rehearsal without deleting existing data, stop the launcher, set LOCAL_DATA_DIR to a new directory, and restart. Do not point it at hosted C2 stores or the bundled C1 file.

After an unclean exit a launcher.lock may remain. Verify no launcher or child service is using that directory before removing that exact lock file. Preserve the database/graph directories. Do not delete runtime data to work around an API quota error. Never commit or distribute the settings or runtime data.

## Verification boundaries

Native PGlite + actual C2 SQL + actual Relate are integration-tested, including persistence/restart, three-hop path, two-hop bound, atomic approval and replay rejection. Provider HTTP tests cover Anthropic, OpenAI and compatible request/response contracts, wrong configuration and safe error handling. These contract tests do not prove that an account/model/key is accepted by an external provider. Actual live-provider results are recorded in the implementation report; no Claude or OpenAI live call is claimed without a corresponding key.

Model output is nondeterministic and must pass the application's extraction schema. Unsupported models, refusals, incomplete JSON, authentication errors and quota limits can fail extraction. There is no fallback to fabricated knowledge. The original Supabase project and its data are not migrated or modified by local mode.

Official references: [PGlite persistence](https://pglite.dev/docs/filesystems), [Claude Messages API](https://platform.claude.com/docs/en/api/messages), [OpenAI JSON outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat), [Gemini compatibility](https://ai.google.dev/gemini-api/docs/openai).

English is the default interface language for first-time visitors, including errors and the standalone demo. An explicitly saved English/Japanese preference is restored; the selector remains available. The demo video is planned with English UI and English explanation throughout.
