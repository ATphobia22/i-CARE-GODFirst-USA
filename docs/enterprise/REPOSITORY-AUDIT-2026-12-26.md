# Repository audit and restart checkpoint — 2026-12-26

## Canonical repository and scope

**Authoritative repository:** `ATphobia22/i-CARE-GODFirst-USA`  
**Branch:** `main`  
**Audited HEAD:** `8f2a8d62cb099524a3eb7117f6fd4523bc179937`  
**Audit date:** 2026-12-26  
**Inventory:** 1,626 tracked tree paths; recursive Git tree was complete (not truncated).

This is the repository for all i-CARE GODFirst USA work. The similarly named
`ATphobia22/I-CARE-GODFirst` is the older source application, not the
authoritative national platform. This repository contains a copy under
`source-archive/I-CARE-GODFirst/`; archived files are provenance/reference
material and are not active runtime code unless explicitly wired into the
national application. Do not make future project changes in the old repository.

This is a targeted engineering/data/workflow audit of the current repository,
not a claim that every external source, business, API response, or deployment
was independently re-verified over the public internet. The web reader could
not directly retrieve the live Cloudflare URLs during this audit; live-status
claims below are identified as repository/workflow evidence rather than a
fresh HTTP probe.

## Executive assessment

The national repository is materially more complete than the earlier
eight-state progress report implied. It already contains 52 jurisdiction
packages, a national source registry, a state funding registry, a 1,306-record
Grant Matrix, national geography shards, a Lighthouse assessment dataset,
Love/Grace/Mercy tagging, source connector infrastructure, Cloudflare Pages
and Worker deployment configuration, and a persistent audit ledger.

It is **not yet production-complete across every promised workflow**. The
highest-confidence current blocker is the red site-smoke workflow: its
JavaScript harness still assumes the older eight-tab/nine-county interface
and fails against the current national dashboard. The source-refresh workflow
passes but its latest run skipped 762 connector entries; a green workflow
therefore does not mean that all registered sources were refreshed. The
national Worker v2.4 API module is documented as staged while the documented
live Worker remains v2.3.0.

## Verified repository inventory

| Area | Current repository evidence |
|---|---|
| Jurisdiction packages | 52/52 complete: 50 states + District of Columbia + Puerto Rico |
| County geography | 3,222 county/county-equivalent records |
| Places | 32,333 |
| Townships/subdivisions | 36,421 |
| Community/resource/beacon sources | 2,112: 1,661 human_verified, 162 connected, 267 listed, 22 unavailable |
| State funding programs | 367 across 52 jurisdictions: 294 human_verified, 73 listed |
| State funding deadlines | 28 dated; 339 unavailable |
| Funding instruments | 50 revolving-loan programs; do not label these grants |
| Grant Matrix | 1,306 records: 728 state pathways, 34 federal pathways, 81 federal opportunities, 101 curated programs, 362 state-program records |
| State funding records | 367 researched; 5 already represented in the Matrix; 362 net-new Matrix records |
| Connector registry | 763 source entries: 111 state-registered, 617 state-unavailable, 4 federal-registered, 30 federal-unavailable, plus 1 supplemental |
| Connector readiness | 731 manual_review, 27 unavailable, 4 ready_no_auth, 1 not_connected |
| Lighthouse dataset | 19 records: 12 historical scorecards and 7 unscored candidate/location records |
| Coverage scorecard | 52 jurisdictions; mean 95.2; 47 Covered and 5 Thin under the 14-category source-presence formula |

**Counting rule:** “52 jurisdictions” means 50 states plus DC and Puerto Rico. It
must not be described as “50 states + DC + Puerto Rico.” Counts from different layers are not
interchangeable: 2,112 community/resource entries, 763 connector-registry
entries, 367 state funding programs, and 1,306 Grant Matrix records describe
different datasets and must not be added together.

**Verification rule:** `human_verified`, `connected`, and `listed` refer to
source identity/category evidence. They do not establish service capacity,
current hours, facilities, geographic coverage, funding availability,
applicant eligibility, deadlines, or awards. The platform's explicit
`UNAVAILABLE` treatment is correct and should be preserved.

## Workflow and test evidence

| Workflow | Latest inspected evidence | Result |
|---|---|---|
| USA source refresh | Run 52014873302, main commit `1ae65ecc080f2c25630e2fd2e87fba82e798f54d`, completed 2026-12-26 | Success, but 762 connectors skipped and 0 connector errors. Skipped entries include manual_review connectors, which are intentionally not scraped. |
| Verify grant portal controls | Run 52014675242, main commit `1ae65ecc080f2c25630e2fd2e87fba82e798f54d` | Failure: 12 of 13 tests failed. The first root failure is `createApp` asserting eight `.tab` controls in `site/index.html`, but the current national dashboard contains zero matching controls. Downstream failures inherit this setup failure and old nine-county assumptions. |
| Verify and deploy Cloudflare Worker | Run 51912684651, commit `b6a729b7d21585ed922820c5576edd5b0f7dc4b9` | Success for that earlier Worker deployment. It does not prove the later v2.4 national API module is live. |
| Verify PostgreSQL grant API | Run 51891860099, commit `909d5a23e4c0b27848b067991a6529e24e50f3ab` | Success for backend bootstrap/tests/Docker build at that commit. The FastAPI/PostgreSQL backend is documented as a self-host/reference path, not the public national API runtime. |
| Audit official grant source links | Run 51986983584 | Success. |
| Monitor county public meeting records | Run 51989470025 | Success. |

### CI blocker: stale frontend harness

`tests/test_frontend.mjs` constructs an in-memory DOM from the current
`site/index.html`, then expects exactly eight legacy tab buttons and
legacy nine-county behaviors. The current national dashboard has a different
navigation/layout and the current national data lives in state-package and
Grant Matrix shards. The test fails at setup (`0 !== 8`), causing most
subsequent subtests to fail before they meaningfully exercise current controls.

**Do not fix this by deleting the tests, lowering assertions, or making the
workflow non-blocking.** Replace the harness with tests for the actual
national dashboard, catalog, Grant Matrix, Lighthouse page, care page,
source/registry views, and offline behavior. Exercise real page scripts and
their user-visible actions. Keep a browser-level smoke test in addition to
unit/contract tests.

### Connector refresh: green does not mean fully refreshed

The latest successful source-refresh run reported 762 skipped entries and
zero errors. The connector runner explicitly skips `manual_review` sources
instead of scraping them. The connector registry has 763 entries but only
four `ready_no_auth` entries. The Grant Matrix index currently reports
`connector_opportunities: 0`.

This is an honest and safe default, but it is not full automated national
source refresh. Track each source's supported adapter, authentication
requirement, refresh cadence, last successful fetch, error state, and human
review requirement. Do not convert a successful workflow exit into a claim
that every source was checked.

## Lighthouse, Love · Grace · Mercy, and Crisis Watch

### Business Lighthouse Test

`site/data/lighthouse/assessments.json` contains 12 historical scored
business assessments and 7 unscored candidate/location records. All 12
historical scored records have `source_url_status: UNAVAILABLE`. The
dataset correctly marks itself `historical_incomplete`; preserve the supplied
scores exactly and do not invent new numerical scores. Nationwide candidate
discovery, primary-source identity verification, current public-offer review,
and independent assessment remain open work.

Business candidates must remain separate from service-provider beacons and
from government grant/source entries. A business's Lighthouse Test is an
editorial assessment of its public offer, not an owner/employee character
judgment, consumer review, legal finding, or government rating.

### Love · Grace · Mercy

The national site already has `site/data/care/love-grace-mercy-tags.json`,
`timeline.json`, and `positive-beacons.json`, with a category-to-pillar
tagging scheme. The older application's beacon/directory seeds and backend
artifacts are retained under `source-archive/I-CARE-GODFirst/`.

The active national application still needs operational, persistent workflows
for resident submissions, independent verification, public-facility opt-in,
multi-reviewer approval, and survey-approved service-gap classification.
The archived backend/migrations are not proof those workflows are wired into
the national Cloudflare runtime.

### Crisis Watch

Crisis Watch scripts, workflow, editorial workflow documentation, and
FastAPI review migrations are present under
`source-archive/I-CARE-GODFirst/`. They are archived source material, not
an active national Crisis Watch ingestion/review workflow in the root
application. The national runtime still needs its own approved news ingestion,
deduplication/provenance, human editorial review, positive-counterweight
review, forgiveness safeguards, and published story API. No numerical
scoring rubric should be fabricated.

## Data-quality observations requiring remediation

1. **Jurisdiction wording:** replace “50 states + DC + Puerto Rico (52 U.S. jurisdictions)” with “52 U.S.
   jurisdictions (50 states + DC + Puerto Rico)” in public copy and metadata.
2. **SPOC source classification example:** the Indiana `us-in-grants-spoc`
   entry in `data/states/IN/sources.json` is categorized as `grants_spoc`
   but has `official: false` and points to a general Indiana state-agency
   grants page. Its notes distinguish that page from a confirmed SPOC
   contact. Reclassify it as a state grant portal or add the actual official
   SPOC source only after the source is verified.
3. **Deadline completeness:** 339 of 367 state funding records have no dated
   deadline. Keep those as UNAVAILABLE and add a current official cadence or
   application-window evidence only when verified.
4. **Coverage semantics:** the 95.2 mean and Covered/Thin bands are based on
   presence across 14 source categories. They are not a measurement of
   actual service reach, provider capacity, or resident outcomes. Keep that
   distinction visible anywhere the score is presented.
5. **Documentation drift:** `docs/enterprise/RUNBOOK.md` contains older
   Worker-version and `[skip ci]` warnings that conflict with newer
   `BUILD_REPORT.md` and workflow evidence. Reconcile the runbook to the
   current source of truth before operational use.
6. **Legacy-source separation:** references to the old application should
   point to `source-archive/I-CARE-GODFirst/` for provenance only. Do not
   treat its archived routes or migrations as deployed national features.

## Prioritized completion plan

### P0 — Restore trustworthy CI and deployment evidence

1. Replace the stale `tests/test_frontend.mjs` assumptions with tests for
   current national pages and interactions. Run Node tests and Python
   tests; keep all assertions meaningful.
2. Add contract tests that compare package/index/manifest counts and hashes
   across `data/states/`, `site/data/state-packages/`, and the national
   index. Fail on missing jurisdictions, duplicate source IDs, duplicate
   canonical URLs where not explicitly cross-referenced, malformed GEOIDs,
   or mismatched per-state totals.
3. Deploy the v2.4 national Worker only after its tests pass; verify
   `/version`, `/readyz`, every documented `/api/usa/*` route, and
   Lighthouse assessments against the live Worker. Record deployed commit
   and response evidence.

### P1 — Finish operational source and community workflows

4. Reduce connector skips by implementing only source-authorized adapters;
   add a per-source status report and prove at least one end-to-end refresh
   for every adapter type. Keep manual-review-only sources out of automated
   scraping.
5. Reconcile the source registries and fix misclassified/ambiguous source
   records, starting with the Indiana SPOC example. Preserve provenance and
   append audit events for every change.
6. Complete national resident-submission, multi-review verification,
   public-facility opt-in, and approved service-gap survey workflows in the
   active national application—not only in the archive.
7. Build the national Crisis Watch ingestion and editorial review workflow
   with human approval and no invented numeric scores.

### P2 — Expand and verify Lighthouse opportunity discovery

8. Discover business candidates state-by-state using multiple independent
   search routes and primary sources. Deduplicate by canonical identity,
   location, and official website before registration. Keep candidates
   unscored until editorial review.
9. Verify the 12 historical business identities and public offers against
   primary sources; preserve their historical scores without recalculation.
10. Connect Love/Grace/Mercy service-beacon records to the active verification
    workflow and distinguish them from business Lighthouse assessments.

### P2 — Operational documentation and handoff

11. Correct “50 states + DC + Puerto Rico” wording and reconcile README, BUILD_REPORT,
    PROJECT-STATE, NATIONAL-APIS, RUNBOOK, and deployment status.
12. Continue append-only research/audit ledger events. Before every new
    discovery batch, check canonical IDs, normalized names, official domains,
    canonical URLs, jurisdiction, and geospatial proximity. Record rejected
    duplicates and source limitations, not just accepted records.

## Restart / anti-duplication contract

Before continuing in a new session or with another model:

1. Confirm the repository is exactly
   `ATphobia22/i-CARE-GODFirst-USA`, branch `main`.
2. Read this audit, `docs/PROJECT-STATE.md`, `BUILD_REPORT.md`,
   `data/registry/source-ledger.json`, and the current
   `site/data/state-packages/index.json`.
3. Inspect the latest workflow runs and current main SHA; never rely only on
   this dated checkpoint.
4. Search the ledger and relevant state shard before adding a source,
   funding program, business candidate, or beacon. Preserve canonical IDs
   and append an audit event.
5. Shared code/docs changes go directly to `main`. State-specific research
   and data additions use that state's dedicated branch, then merge only
   after validation. Never use the old repository as the write target.
6. Never claim a source, beacon, business, opportunity, API, or workflow is
   verified/deployed unless the relevant evidence exists and the current
   run/deployment confirms it.

**Audit disposition:** national data foundation is extensive and live-site
deployment is documented; CI frontend validation is currently failing,
connector refresh is mostly non-executing by design, v2.4 national APIs are
staged rather than confirmed live, and Lighthouse/LGM/Crisis Watch operational
workflows remain incomplete. This checkpoint is a restart aid, not a
completion certificate.
