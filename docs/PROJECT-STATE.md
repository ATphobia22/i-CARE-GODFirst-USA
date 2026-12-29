# Project State — i-CARE GODFirst Edition (restart document)

Updated 2026-12-28. Cloudflare Free verification + usa-source-refresh resilience fix: docs/enterprise/CLOUDFLARE-VERIFIED-2026-12-28.md (verified/corrected claims, one-deployer rule, Anthony-only reviewer activation; submissions stay disabled until then). Canonical repo ATphobia22/i-CARE-GODFirst-USA, site
https://tri-state-grant-matrix.pages.dev/ (dashboard is homepage), Worker
tri-state-grants-api (v2.3.0 live; v2.4.0 national APIs staged in this change).

Truth baseline: 52/52 jurisdiction packages complete (corrected source baseline was
11 complete / 9 partial-stub / 32 missing; ledger rows never equaled packages),
2,112 sources, 1,661 human-verified (identity/category only), 1,306 matrix records.
Every state, community, and family is home; faith is charter, never a service gate.
Listed/connected is never verified facilities, coverage, or eligibility; missing
is UNAVAILABLE, never invented.

Restart: read docs/FULL-APP-README.md (setup/migrations/seed/tests/Docker/
verify-live), BUILD_REPORT.md (evidence), docs/enterprise/NATIONAL-APIS.md.
Durable research ledger: data/registry/source-ledger.json (canonical source IDs,
state coverage, duplicate-prevention, candidates, append-only audit events);
served copy site/data/registry/source-ledger.json; API GET /api/usa/research/ledger.
Auto-refresh: .github/workflows/usa-source-refresh.yml (6-hourly; never [skip ci]).
Workflow files land via GitHub web editor, not the Muse GitHub App.

## Census county expansion (2026-12-26)
All 52 county packages expanded to `icare.state_package.counties.v2`
(3,222 counties/county-equivalents, full Census 2024 Gazetteer fields;
county seat UNAVAILABLE). Current platform counts: 2,112 sources,
1,661 human-verified. Builder `scripts/national/expand_county_packages.py`.

## State funding depth (2026-12-26)
367 state funding programs, all 52 jurisdictions (294 human_verified /
73 listed), `site/data/state-funding/` + mirror
`data/registry/state-funding.json`; Grant Matrix `state_program`
layer +362 net (944 → 1,306; 13 URL collisions cross-referenced, 5
already in matrix). Ledger `funding_programs` + audit 064/065.
Detail: `docs/enterprise/STATE-FUNDING-DEPTH-2026-12-26.md`.


## Canonical repository audit checkpoint (2026-12-26)

The authoritative write target is **ATphobia22/i-CARE-GODFirst-USA** on
`main`. Do not make project changes in the archived source repository
`ATphobia22/I-CARE-GODFirst`; its preserved copy is under
`source-archive/I-CARE-GODFirst/` and is provenance/reference only.

Read `docs/enterprise/REPOSITORY-AUDIT-2026-12-26.md` before further work.
It records the 52/52 jurisdiction package inventory, 2,112 community/source
entries, 367 state funding programs, 1,306 Grant Matrix records, 19 Lighthouse
records, connector refresh skips, the currently failing stale frontend smoke
harness, staged-vs-live Worker status, and the P0-P2 continuation plan.
Source-ledger audit event `audit.2026-12-26.066` points to this checkpoint.

## Lighthouse Experience (2026-12-28)
Welcome-first public dashboard: no public counters/KPI tiles, universal
"How can we help you today?" search on the shared query state, community
vs agency experiences (`site/agency.html`), GODFirst Lighthouse Design
Language (`docs/enterprise/LIGHTHOUSE-DESIGN-LANGUAGE.md`), HSDS mapping
(`docs/enterprise/HSDS-MAPPING.md`). Steward help endpoint
`POST /api/steward/help` (free Workers AI llama, DeepSeek rejected paid)
+ document validation landed; see RESEARCH-DEEPSEEK-FILERISE-FEED doc.
Reviewer secrets remain blocked on Cloudflare reconnect — not faked.
