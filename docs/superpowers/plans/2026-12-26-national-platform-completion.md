# i-CARE GODFirst USA Production Completion Plan

> Execution: incremental implementation on a repair branch, followed by reviewed pull requests into main. Every code task requires a regression test, a successful relevant GitHub Actions run, and a commit. External credentials and device-only checks remain explicit acceptance dependencies.

## Goal
Turn the national i-CARE GODFirst repository into a reproducible, secure, evidence-backed production service without overstating source verification, eligibility, deployment, or human approval.

## Architecture and constraints
Preserve the existing static-first PWA and national data packages while making their build reproducible. Keep the Cloudflare Worker/D1 public API and FastAPI/PostgreSQL backend as separately tested interfaces until a national database migration is verified.

- A listing is not proof of eligibility, funds, facilities, coverage, or current availability.
- Missing evidence remains UNAVAILABLE; never infer or invent values.
- Human approval remains mandatory for consequential verification and publication.
- Do not submit grant applications or represent an AI draft as submitted.
- All 52 current jurisdiction packages must remain internally consistent.
- Security checks must report vulnerabilities rather than suppressing audits.
- Production deployments require credentials, health verification, and rollback evidence.

## P0 — CI, builds, security, and deployment
- [ ] P0.1 Fix the catalog test fixture and retain separate dashboard contract tests.
- [ ] P0.2 Run Node and Python suites as independent CI jobs; use pytest for pytest-style tests.
- [ ] P0.3 Rebuild all 52 state-package mirrors from committed repository data with a deterministic manifest and clean-checkout validation.
- [ ] P0.4 Add actionable dependency and static-analysis security gates; resolve rather than suppress findings.
- [ ] P0.5 Validate Cloudflare bundle, APIs, live deployment SHA, and rollback evidence.
- [ ] P0.6 Validate national data/API contracts, including freshness, provenance, and source-status semantics.

## P1 — National source and funding evidence
- [ ] Reopen and disposition all 73 listed state-funding records with official evidence and current cycle status.
- [ ] Reopen and disposition all 83 outstanding listed beacon sources; retain documented reasons when authoritative pages are unavailable.
- [ ] Discover and independently assess nationwide business-lighthouse candidates; keep candidates separate from verified facilities.
- [ ] Complete federal connectors and reconcile SAM.gov, Grants.gov, FEMA, USDA, and EPA snapshots with deduplication and freshness controls.
- [ ] Operationalize public-facility opt-in, independent review, correction, and revocation workflows.

## P2 — National data platform and backend
- [ ] Make national source, state, county, funding, and geography imports reproducible and schema-validated.
- [ ] Define versioned contracts between the static PWA, Worker/D1 API, and FastAPI backend.
- [ ] Expand PostgreSQL schema and migrations from regional assumptions to national geography and source/funding records.
- [ ] Add PostGIS geometry, spatial indexes, Census imports, and cross-source reconciliation.
- [ ] Deploy the backend only after authentication, secrets, backup/restore, health, and migration gates pass.
- [ ] Add telemetry integration and optional semantic retrieval only after SQL-derived allowlists and evidence filters are enforced.

## P3 — GODFirst governance and enforcement
- [ ] Convert every governance guardrail into server-side policy enforcement and regression tests.
- [ ] Enforce role-based human approval for verification, publication, and consequential changes.
- [ ] Prevent automated eligibility decisions and application submission.
- [ ] Make audit history append-only, attributable, and tamper-evident.
- [ ] Add adversarial tests for prompt injection, unauthorized tools, stale sources, and status promotion.
- [ ] Connect cross-project G1P-013 through G1P-018 enforcement to the hardware boundary only through a versioned, tested integration contract.

## P4 — Accessibility, performance, localization, and offline
- [ ] Complete WCAG 2.2 AA automated and manual review, keyboard testing, and screen-reader verification.
- [ ] Verify real-device behavior at mobile breakpoints and document actual device evidence.
- [ ] Reduce initial national shard loading using bounded parallel/lazy loads and cache budgets.
- [ ] Test offline and low-bandwidth journeys with explicit stale-data labels.
- [ ] Deliver human-reviewed Spanish localization without machine-generated legal/eligibility claims.
- [ ] Complete public accessibility feedback, correction, and regression workflows.

## P5 — Sustained national operations
- [ ] Establish release tags, change logs, deployment provenance, and rollback drills.
- [ ] Operate scheduled connector refresh, state stewardship, dead-link review, and exception queues.
- [ ] Verify encrypted database backups and restore drills; define retention and incident response.
- [ ] Add SLOs, structured logs, metrics, alerts, and runbooks for public APIs and refresh jobs.
- [ ] Establish independent review, source correction, opt-in/revocation, and periodic governance audits.
- [ ] Publish completion status only from test artifacts, live checks, and review records.

## Completion rule
A task is complete only when its implementation is committed, the relevant automated tests pass, required live or human verification evidence is recorded, and acceptance criteria are met. Documentation-only changes do not satisfy implementation tasks.
