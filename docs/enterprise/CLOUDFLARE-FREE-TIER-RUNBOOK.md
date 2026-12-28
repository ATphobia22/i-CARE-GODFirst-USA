# Cloudflare Free-Tier Operations Runbook

**Reviewed:** December 28, 2026
**Repository:** https://github.com/ATphobia22/i-CARE-GODFirst-USA
**Production site:** https://tri-state-grant-matrix.pages.dev/
**Production API:** https://tri-state-grants-api.atphobia22.workers.dev/

This runbook describes the existing Pages + Workers + D1 architecture, its free-plan limits, deployment lanes, API/data contracts, release checks and rollback procedure. It does not assume paid Cloudflare features.

## 1. Runtime topology

| Layer | Current location | Responsibility | Cost-conscious design |
|---|---|---|---|
| Static application | Cloudflare Pages, repository directory site/ | Dashboard, grant matrix, community directory, map UI, CSS, JavaScript, GeoJSON and published snapshots | Static requests are free and unlimited on Pages. Keep static navigation and map files out of Worker execution. |
| API runtime | Cloudflare Worker tri-state-grants-api, source directory cloudflare/ | /api/community/*, /api/usa/*, /v1/*, readiness/version endpoints and scheduled imports | Only dynamic API requests invoke the Worker. Keep national data in published static snapshots and load bounded state shards. |
| Operational database | D1 binding GRANTS_DB | Grant catalog support, bounded audits, connector evidence and relational runtime records | Keep reads indexed and bounded; do not copy the complete public national provider snapshot into D1. |
| National public data | site/data/ and site/data/community/ | State packages, county/jurisdiction geography, grant indexes, source registries, provider snapshots and map data | Publish deterministic artifacts from GitHub Actions; Worker reads only required published artifacts. |

The static frontend and API are intentionally separate Cloudflare services. Do not migrate the Pages frontend into the Worker or enable Worker-first handling for every path merely to combine deployments. Pages static delivery is the cheaper path for high-volume read-only UI traffic.

## 2. Routes and data contracts

Public pages:
- Dashboard: https://tri-state-grant-matrix.pages.dev/
- United States Grant Matrix: https://tri-state-grant-matrix.pages.dev/us-grant-matrix.html
- Community Assistance Network: https://tri-state-grant-matrix.pages.dev/community.html
- Lighthouses: https://tri-state-grant-matrix.pages.dev/lighthouses.html

API routes:
- GET /readyz and GET /version: Worker and catalog readiness/version.
- GET /api/usa/states: all state, DC and Puerto Rico package summaries.
- GET /api/usa/counties?state_fips=18: Indiana county geography (FIPS 18).
- GET /api/community/health: community-network API health.
- GET /api/community/networks and GET /api/community/resources: five service networks and official referral entry points.
- GET /api/community/providers?zip=47620&radius=25: ZIP/ZCTA-based provider discovery.

Map artifacts are published with the site, including site/data/us-states.geojson, site/data/state-packages/index.json and state/community beacon indexes. The provider API uses a national provider manifest, ZIP/ZCTA centroids and compressed per-state shards. For a ZIP query, dataset_counts.providers is the national manifest total; providers_loaded is the number loaded for the ZIP state and neighboring shards. Those fields must not be conflated.

ZIP geography uses Census ZIP Code Tabulation Areas (ZCTAs), not a USPS delivery-point geocoder. Radius results use straight-line centroid distance, not driving distance. A source-dataset match confirms presence in a cited public dataset; it does not independently confirm an address, phone number, service area, open intake, capacity or eligibility. Provider availability must remain UNKNOWN and eligibility NOT_ASSESSED until there is current, evidence-backed verification. Human administrators make eligibility decisions.

## 3. Free-plan operating envelope

These are Cloudflare's currently published Free-plan ceilings, not operating targets.

| Service | Free allowance relevant here | Engineering implication |
|---|---:|---|
| Workers | 100,000 requests/day; 10 ms CPU per HTTP request; 128 MB memory; 50 subrequests per invocation | Bound API work; do not load all national provider shards per request; cache the manifest, centroid index and fetched shards in the Worker isolate. |
| Workers Cron | Five Cron Triggers per account | This Worker uses one six-hour schedule; consolidate scheduled refresh work rather than adding a trigger per connector. |
| D1 | 5 million rows read/day; 100,000 rows written/day; 500 MB maximum per database; 5 GB account storage; up to 10 databases | Index predicates, paginate reads, batch writes and keep bulk public reference data in compressed Pages artifacts. Daily row quotas are enforced; over-quota queries fail until reset. |
| Pages | Static asset requests are free and unlimited; up to 500 builds/month and one concurrent build on Free; 20-minute build timeout | Keep pages and map assets on Pages. Do not invoke Worker code for static assets. |
| Workers Builds, if selected for Worker deployment | 3,000 build minutes/month; one concurrent build; 20-minute build timeout | Avoid duplicate deploy lanes and unnecessary rebuilds. |

Official limits and pricing:
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/pages/platform/limits/
- https://developers.cloudflare.com/pages/functions/pricing/
- https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/

## 4. Build and deployment lanes

### Pages frontend

The production Pages artifact is the site/ directory from main. It is a static application and does not require an npm build or frontend bundler. The repository smoke workflow verifies HTML/JavaScript contracts, map/data references and Python national-data builders.

### Worker API

There are two valid Worker deployment routes. Enable only one:

1. Cloudflare Workers Builds: configure Git integration for production branch main, root directory cloudflare and deploy command npm run deploy. If this route is connected, keep the GitHub Actions deployment switch off.
2. GitHub Actions: set repository variable CLOUDFLARE_DEPLOY_VIA_ACTIONS=true and add repository secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. Scope the token to the target account and Workers deployment permissions. The workflow audits dependencies, runs unit tests and a Wrangler dry-run, applies D1 migrations, generates/applies the deterministic seed, deploys with the official cloudflare/wrangler-action@v4 and verifies live endpoints.

Do not enable both lanes: duplicate deployments waste free build minutes and can race D1 migrations. Never put API tokens in files, chat or commit messages. Configure them only in GitHub repository secrets.

The active Worker deployment lane is Cloudflare Workers Builds (Git integration), not the GitHub Actions deploy job. The repository check named “Workers Builds: tri-state-grants-api” completed successfully for main commit 901de6767cfdd3fef66dd365df64db35c481e147, and the Cloudflare Pages check completed successfully for the subsequent national-data publication. The GitHub Actions deploy job is intentionally skipped because its opt-in variable is false. Keep it false while Workers Builds is active; enabling both would duplicate deployments and could race D1 migrations. The GitHub Actions verification job remains active for dependency audit, tests and Wrangler dry-run. The Workers Builds and Pages check results are the evidence for the configured production deployment lanes.

### Configuration and observability

Treat cloudflare/wrangler.jsonc as the source of truth for Worker configuration. Keep the compatibility date current. Source maps are enabled, logs and sampled traces are configured, and query-string redaction is enabled so ZIP/filter query values are not retained in request URLs in observability data. Keep trace sampling modest to avoid unnecessary telemetry volume.

Worker-generated JSON responses set their own CORS, cache and security headers in code. Pages site/_headers applies to static assets; Cloudflare documents that _headers does not apply to responses generated by Worker code.

## 5. Post-deploy verification

Run this from a shell with curl and Python installed:

    API="https://tri-state-grants-api.atphobia22.workers.dev"
    SITE="https://tri-state-grant-matrix.pages.dev"
    curl -fsS "$API/readyz" | python -m json.tool
    curl -fsS "$API/version" | python -m json.tool
    curl -fsS "$API/api/community/health" | python -m json.tool
    curl -fsS "$API/api/usa/states" | python -c 'import json,sys; d=json.load(sys.stdin); print({"total":d.get("total"),"totals":d.get("totals")})'
    curl -fsS "$API/api/usa/counties?state_fips=18" | python -c 'import json,sys; d=json.load(sys.stdin); print({"state":d.get("state"),"total":d.get("total")})'
    curl -fsS "$API/api/community/providers?zip=47620&radius=25" | python -c 'import json,sys; d=json.load(sys.stdin); print({"dataset_counts":d.get("dataset_counts"),"geography":d.get("geography"),"matches":d.get("total")})'
    curl -fsSI "$SITE/community.html"
    curl -fsSI "$SITE/data/us-states.geojson"

Contract checks, not permanent hard-coded data totals:
- /readyz reports status ready and no warnings.
- /api/usa/states returns 52 state/DC/PR packages.
- Indiana county geography returns 92 county-equivalents.
- Community health reports five networks; provider availability and eligibility verification remain false until independently verified.
- Provider responses report separate national providers and query-local providers_loaded counts.
- ZIP searches explain that Census ZCTAs approximate USPS ZIP geography.

A green GitHub Actions build is necessary but not sufficient: repeat external checks after a production deployment. A skipped deploy job is not a failed build and is not proof of a new deployment; inspect the production API itself.

## 6. Release safety and rollback

- Deploy Worker code from the same commit that passed syntax, unit tests, dependency audit and Wrangler dry-run.
- Apply D1 migrations before deploying code that expects the new schema. Keep migrations forward-compatible; do not overwrite or delete user/audit data during normal deployment.
- Keep only one automatic Worker deployment route active.
- For a failed release, use Worker Deployments/Versions history in the Cloudflare dashboard to roll back to a retained successful version, then verify /readyz, /version and affected API routes.
- Restore a known-good static release through Pages deployment history if static content is at fault.
- Investigate D1 daily row quota failures before retrying. Add indexes, bound results, avoid full scans and keep dataset refreshes in scheduled snapshot builders rather than request-time loops.

## 7. Security and privacy invariants

- Public provider and grant endpoints remain read-only except explicitly protected correction/status-review routes.
- Do not collect beneficiary names, diagnoses, immigration status, identity documents, case narratives or other sensitive personal data in public search.
- No directory match is an award, eligibility decision or service guarantee.
- Restrict CORS to published site origins. Keep API credentials in GitHub/Cloudflare secrets.
- Do not log query strings or disable security headers to make an integration pass.
- Do not enable a paid Cloudflare feature to solve a workload that can be handled through bounded snapshots, static delivery, pagination, caching or indexing.