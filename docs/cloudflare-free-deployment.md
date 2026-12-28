# Cloudflare Free deployment and recovery

**Production site:** https://tri-state-grant-matrix.pages.dev/
**Production Worker:** https://tri-state-grants-api.atphobia22.workers.dev/
**Repository:** https://github.com/ATphobia22/i-CARE-GODFirst-USA

## Production architecture

This project is deployed on Cloudflare Free only:

- Cloudflare Pages serves `site/` as the static application and national data distribution layer.
- Cloudflare Worker `tri-state-grants-api` serves the public API, moderation endpoints and bounded scheduled work.
- Cloudflare D1 database `tri-state-grant-matrix`, binding `GRANTS_DB`, stores mutable catalog, audit, connector and moderated community workflow records.
- GitHub Actions builds and validates static data packages, national source registries, Census GEOID hierarchy shards and semantic-search index shards before publication.
- The national public API reads published Pages snapshots. It does not require a separate FastAPI service or PostgreSQL host.

The D1 database UUID is already configured in `cloudflare/wrangler.jsonc`. Do not create a second database or replace the configured ID as part of a routine deployment.

## One deployment lane only

Use exactly one Worker deployment route:

1. **Cloudflare Workers Builds**: Git integration, production branch `main`, root directory `cloudflare`, build command `npm install --no-audit --no-fund`, deploy command `npm run deploy`.
2. **GitHub Actions**: set repository variable `CLOUDFLARE_DEPLOY_VIA_ACTIONS=true` and add the scoped `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets. Pause or disconnect Workers Builds auto-deploy before enabling this route.

Never enable both. Duplicate deployment lanes can race D1 migrations and waste the Free build allowance. The repository workflow keeps its deploy job disabled unless explicitly opted in.

The Cloudflare API token must have only the permissions needed to deploy the Worker and manage its bound D1 database. Do not put API tokens in source files, logs, issues, commits or chat.

## D1 schema and seed

From the repository root:

```sh
cd cloudflare
npm install
npm run check
npm test
npx wrangler d1 migrations apply GRANTS_DB --local
npm run seed
npx wrangler deploy --dry-run
```

For the selected authenticated deployment lane, the release pipeline applies remote migrations in order, generates the deterministic seed and applies it idempotently. Migration `0009_remove_external_beacon_outbox.sql` removes the former cross-database Beacon outbox: approved Beacon records now remain in D1 and the public provider adapter reads them directly from D1.

Do not run destructive D1 commands such as `wrangler d1 delete`, database recreation or manual table drops against production. Migrations are forward-only.

## Community reviewer configuration

The moderated workflow is fail-closed. Before enabling resident submissions, configure the following in the Cloudflare Worker production environment:

- Secrets: `COMMUNITY_REVIEWER_ONE_TOKEN`, `COMMUNITY_REVIEWER_TWO_TOKEN`.
- Variables: `COMMUNITY_REVIEWER_ONE_ID`, `COMMUNITY_REVIEWER_TWO_ID`, `COMMUNITY_REVIEWER_ONE_JURISDICTIONS`, `COMMUNITY_REVIEWER_TWO_JURISDICTIONS`, and `COMMUNITY_SUBMISSIONS_ENABLED=true`.

Tokens must be independent random values of at least 32 characters. Reviewer identities must be distinct. Jurisdiction scopes must be explicit least-privilege comma-separated USPS codes. An administrator cannot replace either reviewer approval. Keep `COMMUNITY_SUBMISSIONS_ENABLED` unset or `false` until both reviewer identities and scopes are provisioned and the review tests pass. See [Community Beacon operations](community-beacon-operations.md).

## National static data and search

The full public national reference datasets are not stored in D1. They are built into versioned Pages artifacts:

- Census geography: state, county, place and county-subdivision GEOID shards.
- National provider discovery: compressed provider snapshot, manifest, ZIP/ZCTA centroid index and per-state provider shards.
- Grant matrix and official-source registry: federal plus state/territory packages.
- Steward evidence: timestamped source checks and per-jurisdiction audit shards.
- Search: per-state sparse TF-IDF shards, with a supported optional all-MiniLM-L6-v2 embedding build path. The published model name is recorded in each index; TF-IDF must not be described as neural embeddings.

This static-first architecture keeps high-volume public reads on Pages and preserves D1 capacity for mutable operational records. The D1 Free ceiling is 500 MB per database and 100,000 rows written/day; Workers Free has a 100,000 request/day quota and a 10 ms CPU budget per invocation. Exceeding a daily quota causes requests to fail until reset, so the data pipeline must publish bounded artifacts rather than bulk-import the entire nation into D1.

## Verification

```sh
API=https://tri-state-grants-api.atphobia22.workers.dev
SITE=https://tri-state-grant-matrix.pages.dev
curl -fsS "$API/healthz"
curl -fsS "$API/readyz"
curl -fsS "$API/version"
curl -fsS "$API/api/usa/states"
curl -fsS "$API/api/usa/research/ledger"
curl -fsS "$API/api/community/health"
curl -fsS "$API/api/community/beacons"
curl -fsS "$API/api/community/providers?zip=47620&radius=25"
curl -fsSI "$SITE/"
curl -fsSI "$SITE/data/search/index.json"
```

Acceptance checks:

- Worker health and readiness return success.
- Version reports the deployed source version.
- State packages include the published national jurisdiction set.
- National ledger and state data report provenance and explicit unavailable fields.
- Community endpoints respond with D1-backed records.
- Approved Beacon records appear in the provider overlay only after two independent approvals, remain jurisdiction-scoped and expire after 90 days.
- Eligibility remains `false` / `NOT_ASSESSED` unless a separate human-authorized decision is evidenced.
- Static map and search data load from Pages without invoking Worker code for every asset.

A successful GitHub build does not prove a Cloudflare deployment. After release, check the live Worker endpoints and Pages asset URLs. A skipped deploy job is verify-only, not a production deployment.

## Recovery and operational limits

- Use Cloudflare Worker deployment history to roll back to a known-good Worker version.
- Use Pages deployment history to restore the last known-good static artifact.
- Preserve D1 and its migration history. Never delete/recreate it to repair a schema problem.
- Keep static dataset manifests with source vintage, import time, record counts and SHA-256 digests.
- If D1 reads/writes approach daily quotas, reduce unbounded queries, add indexes, paginate and move bulk read-only data back to Pages snapshots.
- Keep one Worker Cron Trigger. Bulk external-source retrieval, national import and semantic-index generation belong in GitHub Actions, not a 10 ms Worker request.
- Keep all paid Cloudflare products, paid inference, Vectorize and paid databases disabled. Do not introduce Render, VPS, external Postgres or other paid hosting.

## Open-source techniques and references

- Wrangler / Workers runtime: https://github.com/cloudflare/workers-sdk
- D1 SQLite schema and migrations: https://developers.cloudflare.com/d1/
- SQLite FTS5 for bounded relational full-text search: https://www.sqlite.org/fts5.html
- PMTiles static vector tiles: https://github.com/protomaps/PMTiles
- Tippecanoe vector tile generation: https://github.com/felt/tippecanoe
- MapLibre GL JS: https://github.com/maplibre/maplibre-gl-js
- MiniSearch browser-side full-text ranking: https://github.com/lucaong/minisearch
- Sentence Transformers MiniLM model: https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2

Use PMTiles only after producing and validating authoritative Census/TIGER boundary geometry. ZIP centroids are not polygons. Use MiniLM vectors only when the index build installs the actual model and writes the model name/dimension into the shard. No fabricated coordinates, polygons, embeddings, provider coverage or eligibility facts.
