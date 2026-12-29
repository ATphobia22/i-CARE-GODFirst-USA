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
| Operational database | D1 binding GRANTS_DB | Mutable catalog support, source-audit evidence, resident submissions, independent reviewer decisions, Crisis Watch and approved Beacon records | D1 is the single mutable system of record. Keep reads indexed and bounded; do not copy the national public provider/geography snapshots into D1. |
| National public data | site/data/ and site/data/community/ | State packages, county/jurisdiction geography, grant indexes, source registries, provider snapshots and map data | Publish deterministic artifacts from GitHub Actions; Worker reads only required published artifacts. |

The static frontend and API are intentionally separate Cloudflare services. The D1 database is the only production transactional database: community submissions, reviewer decisions, audit events and approved Beacon publication are persisted and queried in D1 directly. There is no production PostgreSQL/FastAPI sync target or Beacon outbox. National public geography, provider and grant datasets remain immutable/versioned Pages snapshots. Do not migrate the Pages frontend into the Worker or enable Worker-first handling for every path merely to combine deployments. Pages static delivery is the cheaper path for high-volume read-only UI traffic.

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
| Workers Cron | Five Cron Triggers per account | This Worker uses two schedules: a 15-minute national NWS alert refresh and a six-hour rotating federal/source-catalog refresh. Consolidate further work rather than adding a trigger per connector. |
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
2. GitHub Actions: set repository variable CLOUDFLARE_DEPLOY_VIA_ACTIONS=true and add repository secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. Scope the token to the target account and minimum Workers + D1 permissions. The workflow audits dependencies, runs unit tests and a Wrangler dry-run, applies the complete D1 migration chain (including the interoperability benchmark and discovery registries), applies D1 migrations, generates/applies the deterministic seed, deploys with Wrangler CLI and verifies live endpoints.

Do not enable both lanes: duplicate deployments waste free build minutes and can race D1 migrations. Never put API tokens in files, chat or commit messages. Configure them only in GitHub repository secrets.

The GitHub Actions deployment job is opt-in and remains skipped unless
`CLOUDFLARE_DEPLOY_VIA_ACTIONS=true`. The repository alone cannot prove
whether Workers Builds auto-deploy is connected in the Cloudflare account.
Before changing the switch, inspect Workers & Pages → tri-state-grants-api
→ Settings → Builds and deployments. If Workers Builds is active, leave the
Actions switch false. If GitHub Actions is selected, pause Workers Builds
first. A verification-only Actions run is not evidence of a new production
deployment..
## 8. National interoperability connector secrets
The following provider keys are free to request and must be added as GitHub Actions repository secrets; the secret-sync workflow copies only supplied values to the existing Worker. Never commit them to the repository.
- CENSUS_API_KEY: required for ACS 5-year API queries.
- DATA_GOV_API_KEY: required for Data.gov Catalog v4 searches.
- NOAA_CDO_TOKEN: required for NOAA Climate Data Online.
- SAM_API_KEY: required for SAM.gov Opportunities v2.
- USGS_API_KEY: optional; modern Water Data supports anonymous reads, while the key provides a separate rate-limit identity.
- SYNC_ADMIN_TOKEN: required for administrative registration, verification, benchmark ingestion/review, and manual source-sync write routes. Scheduled internal refreshes do not depend on this token.
The NWS national active-alert feed and EPA FRS do not require a provider API key. A missing provider key disables only that keyed connector; it does not disable public no-key connectors or imply the provider has no data.
