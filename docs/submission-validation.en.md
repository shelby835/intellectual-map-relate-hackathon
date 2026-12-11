# Submission validation and boundaries

## Main application with hosted Supabase

The source-to-path flow has been exercised in a separate Supabase test project, not the original data project. The user operated the authenticated main UI; the agent checked approved records, source links, outbox revision, native Relate responses, and C2 synchronization. Four concepts and three relationships from a fictional memo produced a three-hop path. A two-hop bound did not reach the destination.

The graph service has been stopped/restarted and successfully returned the same persisted three-hop path at source/applied revision 15. TLS CA and hostname verification were enabled for database access. The application path API retains its authenticated ownership/approval re-check.

## No-login C2 submission mode

On 2026-12-11, the dedicated fictional account was provisioned through the official Supabase admin API. In the built main UI, no reviewer sign-in was needed: one bundled source was saved, actual Gemini returned four concepts and three relations, approval triggered C2 automatic synchronization, and Relate returned a three-hop path using Both directions. A two-hop bound returned no path. English/Japanese switching retained results. Restarting the graph service preserved the path and revision 15. Normal mode still redirects unauthenticated dashboard requests to login and disables `/submission`.

The mode rejects arbitrary source documents, unsupported mutations, and foreign origins. Its runtime secrets were absent from the generated browser chunks. It is intended for local single-reviewer use; the source archive includes no hosted credentials or runtime store. See [setup](submission-mode.en.md) and [the detailed Japanese report](submission-mode-validation.ja.md).

## English/Japanese interface

The actual application components are tested in Edge with deterministic HTTP fixtures. The tests cover login, source registration, extraction review/approval, path search, synchronization states, map help/filters, source details and confirmation dialogs, learning-list actions, Profile default/custom titles, lookbook selection/order persistence, cabinet motifs and source links, connection approval, 404/errors/retry, mobile layout, persistence across navigation/reload, and storage-disabled switching.

These browser tests do not send email, call Gemini, or write hosted data. Separately, the built Next.js app's login and bilingual HTTP 404 page have been checked without sending email. A full application-wide crash is not deliberately induced in the hosted environment.

## Automated checks

- Main app: 34 tests, including UI-string coverage, placeholder preservation, and error localization.
- Graph service: C1/C2 tests exercise the actual Relate SDK, with PGlite as an isolated PostgreSQL-compatible test backend for synchronization SQL.
- Type checking and production build pass.
- Focused graph lint passes; whole-screen i18n lint has no errors and retains nine existing warnings, such as unused variables and img usage. The baseline general-purpose lint command lacks a project-wide config.

## Reproduction procedure

The submission package is verified from a fresh source-only folder with no original node_modules, Next build output, private env files, auth sessions, database certificates, or C2 runtime store. Package installation uses the committed lockfiles. Tests, build, native synthetic-store reopen, fresh import, and browser interactions are checked separately. Exact run results and archive manifest are delivered with the local preparation report.

The no-key synthetic demo validates the C1 entry point and inspectable graph file. It does not establish that a new user's hosted Supabase and Gemini accounts are already configured. Those are set up following `docs/c2-setup.en.md` with the user's own credentials.

## Remaining verification limits

The following are not claimed: Linux/Docker execution, production deployment, large-scale latency/capacity guarantees, real PostgreSQL multi-connection race/deadlock coverage, hosted outage recovery, multi-user graph-service routing, GraphRAG, or a Relate speed advantage. The small indexed SQLite comparison was faster than this candidate implementation.

AI extraction is nondeterministic. A rehearsal uses the actual returned candidates rather than replacing results with an expected graph. All public demo data are fictional. Private source data and runtime graph stores are excluded from distribution.

## Dependency check during submission preparation

A fresh install exposed issues in the development/test dependency tree. The test runner was updated from Vitest 3.2.4 to 4.1.12; compatible transitive fixes were resolved for cross-spawn and minimatch. The direct production dependency versions were not changed. A temporary official npm 11 invocation resolved a dependency-resolver error in the installed npm 10; it did not change the system npm installation. The resulting lockfile is verified using ordinary npm ci.

The registry audit after resolution reports zero known vulnerabilities. This is a point-in-time dependency check, not a security guarantee or production audit.

Advisory references:

- https://github.com/advisories/GHSA-5xrq-8626-4rwp
- https://github.com/advisories/GHSA-w3gc-668g-rf8f
- https://github.com/advisories/GHSA-85c8-ppgw-ccpr

## Local main app and provider adapters

Local mode uses persistent PGlite and actual C2 SQL + Relate, with no hosted setup. The service test suite now has 30 passing tests including local persistence/restart, transactional approval and replay rejection. Native Gemini source-to-path has been exercised through the built main UI. Anthropic/Claude, OpenAI, Gemini and Chat Completions-compatible extraction are selectable explicitly through server-only configuration; HTTP contract tests and actual paid-provider calls are distinct. Claude/OpenAI real-account verification remains unavailable without their own keys. See the local implementation report for current live-provider results.
