# Hosted no-login test-project mode (C2)

For judging, use [local submission mode](local-submission.en.md): no Supabase project setup is needed. The guide below is the advanced hosted option retained for existing operators.

This mode runs the main application with an isolated fictional-data account in a dedicated Supabase test project. Normal login remains available when the mode is disabled. It is separate from the keyless, read-only C1 graph demo.

## One-time preparation

1. Install dependencies first: run `npm ci --ignore-scripts` in both `app` and `services/graph`. Use Node.js 22.20 or later.
2. Follow sections 1–3 of [C2 setup](c2-setup.en.md) for the ten migrations and the two base private configuration files, using your own dedicated test project, verified database TLS, and Gemini key. For this mode, skip the normal application startup, email login, signed-in user UUID, and `c2:check` steps. Keep email/password authentication enabled in Supabase; no email login is required. The preparation script supplies the dedicated owner UUID and separate service token/store automatically. The base graph file must contain `GRAPH_DATABASE_URL`.
3. Save the test project's Secret key or legacy service_role key as `SUPABASE_SERVICE_ROLE_KEY` in private `app/.env.local`. Do not share it, commit it, or put it in a NEXT_PUBLIC variable.
4. From the repository root, run:

```powershell
node ops/relate/prepare-submission-demo.mjs --project YOUR_TEST_PROJECT_REF
```

The script checks that the application and database target the specified project. It creates a confirmed fictional account through the official Supabase admin API, without sending email, and verifies ordinary password authentication. A repeated run reuses the marked account; it does not reset existing users.

It creates ignored private files `app/.env.submission.local` and `services/graph/.env.submission.local`. These contain runtime credentials; neither contains the admin key. Remove the setup key from `app/.env.local` after successful preparation. Do not include private configuration in the submission archive.

Before setup/start, use fresh PowerShell terminals without inherited `GRAPH_*`, `SUBMISSION_*`, `NEXT_PUBLIC_*`, or `GEMINI_API_KEY` environment variables. Node's `--env-file` does not override existing shell variables. Do not substitute production credentials. If this is a fresh ZIP extraction, configure your own base files; the author's private files are intentionally absent.

## Start locally

In separate PowerShell windows:

```powershell
cd services/graph
npm ci --ignore-scripts
npm run start:submission
```

```powershell
cd app
npm ci --ignore-scripts
npm run build
npm run start:submission
```

Stop any existing app on port 3000 first. Open **http://127.0.0.1:3000/submission**. No reviewer login is needed. The app server authenticates the dedicated ordinary user internally; RLS and ownership checks still apply. The submission graph service uses port 7477 and the separate persistent store `data/submission-demo/graph`.

## Try the complete flow

1. Select English or Japanese, then choose **Load fictional example** on Home.
2. Save the source. Only the bundled fictional source is accepted; URLs, uploads, voice input, and arbitrary documents are disabled.
3. Open Archive, select the saved source, and run actual AI extraction.
4. Inspect concepts, relationships, and evidence. Select candidates and approve. Candidate text is read-only in this mode.
5. Open Knowledge Map, wait for Automatic sync to become current, and search between concepts returned by the actual extraction. The model's output is not guaranteed to reproduce a fixed chain. In the verified run, its first relation points from Organizing Notebook to Observation Lens; choose **Both directions** to explore Observation Lens → Hypothesis Card across all three relationships. Try a two-hop bound to demonstrate that the destination is outside that limit.
6. Restart the graph service with the same configuration to check persistence.

The normal Gemini request, approval API, PostgreSQL outbox, C2 worker, and Relate exploration API are used. No extraction response or path result is fabricated.

## Scope and rollback

This is a local, single-reviewer mode. The start command binds the app to loopback. It is not a public anonymous multi-user service. There is one in-flight extraction and a maximum of ten extraction attempts per UTC day per process; restarting resets this process-local budget. Other mutation APIs are blocked. All reviewers share this isolated account and its accumulated fictional data.

To return to ordinary use, stop the submission app and service, then start the normal app and original C2 service using their normal configuration. `SUBMISSION_DEMO_ENABLED` defaults to false. Keep the submission graph store separate; do not reuse it for another owner. Account and source cleanup is an explicit administrative action and is not automatic.

## Verification status

Unit tests cover normal-auth preservation, configuration failure, owner metadata checks, fictional input restrictions, approval text integrity, and mutation/origin restrictions. Live source ingestion, Gemini extraction, approval, C2 synchronization, and UI exploration require successful one-time account preparation. Do not interpret unit tests as proof of this live flow.

Official API references: [admin createUser](https://supabase.com/docs/reference/javascript/auth-admin-createuser), [ordinary password sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithpassword).

Live validation on 2026-12-11 completed with one fictional source, four concepts, three relationships, automatic C2 revision 15, and a three-hop path in both-directions mode. Restart persistence and ordinary login-mode isolation also passed. See [the validation report (Japanese)](submission-mode-validation.ja.md).
