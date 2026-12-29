# Cloudflare Free verification — 2026-12-28

Claim-by-claim verification of the i-CARE GODFirst Edition production stack
(ATphobia22/i-CARE-GODFirst-USA, `main` at `fa2c6adc` before this pass,
2026-12-29 ~00:20Z) against Cloudflare free-tier best practices, plus the
safe fixes landed in this pass. Production is Cloudflare Free only: Pages
(static site) + one Worker (`tri-state-grants-api`, v2.4.0) + D1
(`GRANTS_DB` / `tri-state-grant-matrix`). No paid features were enabled, no
secrets or variables were set, and Actions deployment stays off.

Guardrails unchanged: listed/connected/human-verified is source identity
evidence only — never proof of facilities, coverage, or eligibility
(`eligibility_verified: false`); missing data is UNAVAILABLE, never
invented; faith is the charter, never a service gate.

## Verified / corrected claims

| Claim | Verdict | Evidence |
| --- | --- | --- |
| `main` green | Verified | 8/8 checks on `fa2c6adc`: Pages, Workers Builds `tri-state-grants-api`, Node, Python, Chromium, CodeQL (JS + Python), persist-generated |
| Worker live v2.4.0 | Verified | `/healthz`, `/readyz` (`warnings: []`), `/version` (`eligibility_verified: false`) |
| National APIs live | Verified | `/api/usa/states` total 52; research ledger OK; community health: 5 networks, beacons/facilities/crisis/service-gaps 0 items (honest empty, not invented) |
| Community review queue | Verified fail-closed | `GET /api/community/review-queue` → 503; reviewer secrets are NOT configured, so submissions stay disabled until Anthony completes activation (below). This is correct behavior, not an outage |
| API client wiring | Verified | `site/api-client.js` + `site/data/backend.json` + `backend-client.js`; client validates https, rejects credentials/search/hash/non-root path and `*.pages.dev`/`*.github.io` bases, and pins request paths to the configured origin |
| CSP hard-codes Worker URL | Verified, necessary | `connect-src` in `site/_headers` and 4 HTML files names the Worker origin; that is CSP policy, not fetch code, and must stay explicit for the browser to allow the calls |
| Node test count "51" | **Corrected** | Stale. Current: 54 frontend + 131 cloudflare = **185 Node tests**. Python: 152 in site-smoke scope, 183 repo-wide. Quote these, not 51 |
| Dependabot PRs #18/#19/#20/#22 | Verified merged | 0 open PRs |
| `usa-source-refresh` failing (runs 52347547084, 52347557175, 52401122617) | **Root cause found + fixed in this pass** | See below |
| care.html counts 944 / 808 | **Clarified in this pass** | 944 was the 2026-12-25 Grant Matrix snapshot; current matrix is **1,306** (2026-12-26 state-funding depth, +362 net). 808 is the lighthouse source-ledger layer, distinct from the 2,112-row state-package index and the 1,306-record matrix. History kept dated and honest; nothing rewritten |

## usa-source-refresh root cause and fix

Last successful run (52347186369, 2026-12-28 17:25Z) ran 3 connectors OK
(grants.gov 6h interval, OpenFEMA 24h, Census TIGERweb 168h) and 1 error:
USAspending HTTP 422 (missing required `filters.award_type_codes`; fixed
separately in `237e542f`). USAspending has never succeeded, so it has no
`last_checked` and is **always due**, while the healthy connectors are
not-due inside their intervals. `run_refresh.py` exited 1 whenever
`errors and not ran` — exactly this steady state — and the red step blocked
the manifest-rebuild and snapshot-commit steps, so state/report were never
committed and the failure perpetuated itself every 6 hours.

Fixes in `scripts/connectors/run_refresh.py` (no workflow-file change
needed):

1. **Resilient exit code** — a completed run that loaded the registry and
   wrote an honest report exits 0 even when individual connectors error.
   Errors stay fully visible: `refresh-report.json` gains
   `health: "degraded"` plus per-source `ERROR` status, and
   `connector-state.json` keeps `last_error`. Non-zero is reserved for
   total inability: registry missing/unreadable/empty → exit 2.
2. **Manifest loading scoped** — `load_entries` no longer walks
   non-manifest registry files (`source-ledger.json`, `state-funding*.json`,
   `index.json`, `agents/`) as connector manifests, which inflated the
   report with phantom/duplicate entries; one unreadable manifest now
   becomes a reported `load_warnings` entry instead of killing the run.

Unit tests added in `scripts/connectors/tests/test_connectors.py`
(`TestRefreshResilience`): exit-code logic, degraded-health reporting with
a not-due healthy connector, non-manifest skipping + bad-JSON warning, and
empty-registry total-inability. Pushing `scripts/connectors/**` triggers
`usa-source-refresh` on `main` — that run is the real gate.

## Cloudflare free best practices — applied / already present

- **One deployer per surface.** Worker deploys via Cloudflare Workers
  Builds (Git integration, production branch `main`, root `cloudflare`,
  deploy `npm run deploy`); site deploys via Pages Git integration.
  GitHub Actions is **verify-only**: `CLOUDFLARE_DEPLOY_VIA_ACTIONS` stays
  unset (the Actions deploy job in `cloudflare.yml` remains skipped), so
  two deployers can never race or double-deploy. Do not enable it without
  first disconnecting Workers Builds.
- **Build quotas (free).** Workers Builds and Pages builds are
  quota-limited on the free plan; keep build commands lean
  (`npm install --no-audit --no-fund`), avoid pushing churn commits, and
  never put `[skip ci]` on snapshot commits — Pages honors it and would
  skip deploying new connector snapshots (the 2026-12-24 stale-freeze
  root cause, documented in the workflow header).
- **Parse gates before deploy.** Node/Python/Chromium/CodeQL checks plus
  persist-generated run on `main`; Wrangler config is validated by the
  Workers Builds deploy itself. A red check means fix the code, not
  bypass the gate.
- **Observability.** `wrangler.toml` already enables observability with
  `redact_query_string`, and `upload_source_maps` is on — keep both;
  query strings can carry user input and must stay redacted in logs.
- **Rate limiting.** Three ratelimit bindings already configured in
  Wrangler; community submission/review routes fail closed (503) until
  reviewer configuration is complete.
- **D1.** Binding `GRANTS_DB` → `tri-state-grant-matrix`, migrations
  `0001`–`0009` checked in and applied in order; never edit an applied
  migration — add a new numbered one. Free-tier D1 storage/row limits
  are ample for the current community-workflow data (0 items in
  beacons/facilities/crisis/service-gaps); bulk reference data stays in
  static JSON on Pages, not D1.
- **Compatibility.** `compatibility_date = 2026-12-28` pinned in Wrangler;
  bump deliberately with tests, never implicitly.
- **Headers / CORS / caching.** `site/_headers` already carries a strong
  CSP (explicit Worker `connect-src`), and the service worker is served
  `no-cache` so updates are never stuck behind a stale SW. Static assets
  may cache; HTML/SW/backend config must revalidate.
- **Cron budget.** Worker cron `15 */6 * * *` (4 runs/day) plus the
  6-hourly GitHub Actions source refresh stay far inside free quotas;
  no polling loops, live data only on user-initiated fetch.
- **api-client hostname pinning — accepted tradeoff.** `site/api-client.js`
  validates https + origin-pins request paths but does not hard-pin the
  Worker hostname. Pinning would break a future custom domain for the API
  and require a code change per domain move; the CSP `connect-src` already
  constrains which origin the browser may call. Documented here as
  accepted; revisit if the API moves to a custom domain permanently.
- **Secrets are Anthony-only.** No secret values exist in the repo, in
  this document, or in chat. Names only, below.

## Anthony activation steps (only Anthony does these)

Community submissions stay disabled until every step below is complete.
Never paste secret values into chat, issues, or commits.

1. In GitHub → repo → Settings → Secrets and variables → Actions, add
   these **8 repository secrets** (names only; values are yours to create):
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
   - `COMMUNITY_REVIEWER_ONE_TOKEN`
   - `COMMUNITY_REVIEWER_ONE_ID`
   - `COMMUNITY_REVIEWER_ONE_JURISDICTIONS`
   - `COMMUNITY_REVIEWER_TWO_TOKEN`
   - `COMMUNITY_REVIEWER_TWO_ID`
   - `COMMUNITY_REVIEWER_TWO_JURISDICTIONS`

   Reviewer tokens: independent random values, at least 32 characters
   each; reviewer IDs distinct; jurisdiction scopes explicit
   least-privilege comma-separated USPS codes. (Optional later:
   `COMMUNITY_REVIEW_ADMIN_TOKEN` / `COMMUNITY_REVIEW_ADMIN_ID` /
   `COMMUNITY_REVIEW_ADMIN_JURISDICTIONS` for a distinct admin, and
   `FED_SAM_GOV_API_KEY` to connect the SAM.gov connector.
   `SYNC_ADMIN_TOKEN` is a Worker secret, not a GitHub secret, and is not
   used by Actions.)
2. Create the Cloudflare API token with **only** these scopes:
   Account → Account Settings: **Read**; Account → Workers Scripts:
   **Edit**; Account → D1: **Edit**. No other permissions, no paid-plan
   features.
3. Only after both reviewers are fully configured and tested, set the
   repository **variable** `COMMUNITY_SUBMISSIONS_ENABLED=true`.
   Leave `CLOUDFLARE_DEPLOY_VIA_ACTIONS` unset — Workers Builds remains
   the single Worker deployer.
4. Run the **Verify and deploy Cloudflare Free** workflow
   (Actions → workflow_dispatch) and confirm: `/healthz` and `/readyz`
   green with `warnings: []`, and `GET /api/community/review-queue`
   no longer returns 503 for an authorized reviewer.

Until then the correct, honest state is: review queue 503 fail-closed,
submissions disabled, everything else live on the free tier.
