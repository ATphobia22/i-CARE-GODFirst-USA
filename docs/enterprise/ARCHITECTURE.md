# Production architecture — i-CARE GODFirst USA

**Architecture policy:** Cloudflare Free only. No Render, paid VPS, external PostgreSQL host, managed paid database, Workers Paid, paid AI inference, or required paid map service.

**Production surfaces**
- Site: https://tri-state-grant-matrix.pages.dev/
- Worker API: https://tri-state-grants-api.atphobia22.workers.dev/
- Source: https://github.com/ATphobia22/i-CARE-GODFirst-USA

## 1. Runtime topology

| Component | Runtime | Authoritative responsibility |
|---|---|---|
| Static web application | Cloudflare Pages, `site/` | Browser UI, PWA assets, map layers, help, accessibility and public static data |
| National data artifacts | Cloudflare Pages, `site/data/` | Versioned Census GEOID hierarchies, state/county/place/subdivision shards, provider snapshots, grant/source registries, stewardship evidence and search indexes |
| API | Cloudflare Worker `tri-state-grants-api`, `cloudflare/` | Bounded read APIs, D1-backed operational routes, rate-limited community submissions, independent moderation, readiness/version and scheduled maintenance |
| Mutable operational database | Cloudflare D1, binding `GRANTS_DB` | Community submissions, reviewer decisions, audit hashes, source evidence, curated catalog serving records and bounded workflow state |
| Data engineering | GitHub Actions + repository scripts | Source retrieval, validation, parsing, Census joins, deterministic data packaging, compression, manifest hashing, semantic-index generation and publication |
| Search | Per-jurisdiction static sparse TF-IDF shards | Client-side cosine retrieval; optional real MiniLM embeddings build path, with model/dimension recorded in generated artifacts |
| Maps | Browser-rendered map with published static geometry/snapshots | Census and OSM-derived layers with explicit vintage, provenance and attribution; no fabricated boundary polygons |

The Pages application and Worker API are separate on purpose. Static asset delivery is free and unlimited on Pages; dynamic Worker requests consume the Free request and CPU budgets. The browser should fetch only the relevant state/provider/search shard instead of forcing every national data read through Worker code.

## 2. One record of truth

The platform has two data classes, each with one authority:

1. **Published public reference data:** source-controlled, reviewed, dated and hashed artifacts in the Git repository. Git commits and the generated manifests establish the published snapshot version. Pages distributes those exact artifacts.
2. **Mutable operational records:** D1 is the sole production system of record for resident submissions, reviewer decisions, publication state, workflow audit events, connector evidence and mutable catalog operations.

There is no second production database and no synchronization bridge between D1 and PostgreSQL. The former Beacon outbox was removed. A two-reviewer approval updates the D1 workflow item and audit evidence; the public provider adapter reads the approved D1 record directly.

No private applicant drafts, beneficiary names, case notes, diagnoses, identity documents, SSNs, immigration status, income documents or personal narratives belong in public search or public D1 workflows.

## 3. National geography and data plane

- Store Census GEOIDs as text so leading zeroes are preserved.
- Every geography record carries its Census vintage, source, observed/derived status and parent GEOID.
- State → county → place/subdivision navigation uses explicit parent-child GEOID relationships and shared query state.
- Census Gazetteer centroids are routing references only. They are not county/place/subdivision boundary geometry.
- Census-designated places and statistical county divisions must retain their legal/statistical classification; a geography record does not establish applicant eligibility.
- Provider snapshots use ZIP/ZCTA routing and explicit coordinate precision. A ZIP/ZCTA centroid is not a verified facility coordinate or proof of service coverage.
- Bulk datasets are compressed, partitioned and lazy-loaded from Pages. D1 does not receive national geography/provider bulk imports.

## 4. Search and indexing

`scripts/agents/build_search_index.py` builds 53 per-jurisdiction shards. The published index currently contains 781 URL-backed official-source records. `site/source-search.html` loads the relevant static shard(s) from Pages and performs sparse TF-IDF cosine relevance ranking in the browser. TF-IDF is lexical/statistical retrieval, not neural semantic understanding; the interface labels it as source relevance search.

The optional `--embeddings` path uses the actual Apache-2.0 `sentence-transformers/all-MiniLM-L6-v2` model and emits dense 384-dimensional vectors. It is not enabled in the published search path because the browser does not yet have a matching query encoder. The search client rejects a neural shard instead of comparing incompatible vector spaces. No empty, random or fabricated embedding values are permitted. Dedupe suggestions remain a human-review queue and never merge or suppress source records automatically.

## 5. Community and Beacon workflow

- Resident submission and facility opt-in validate structured organization-level records and reject sensitive personal/case data.
- Reviewer credentials are encrypted Worker secrets; reviewer identities and explicit jurisdiction scopes are Worker variables.
- Two different reviewers must approve. The submitter cannot review their own item. An administrator cannot substitute for an approval. Rejection blocks publication.
- D1 stores the submission, independent review evidence and audit event. Approved Beacons expire after 90 days.
- The public provider adapter joins approved D1 Beacons to the published ZIP/ZCTA centroid snapshot. The projection labels coordinate precision and leaves availability `UNKNOWN` and eligibility `NOT_ASSESSED`.
- Public-facility opt-in requires explicit opt-in, authority attestation, physical address and ZIP.
- Crisis Watch uses source-authorized ingestion and a human editorial review; no numerical risk score or inferred sentiment is published.

## 6. Free-tier operating envelope

| Service | Free constraint | Design response |
|---|---:|---|
| Workers | 100,000 requests/day, 10 ms CPU/request, 128 MB memory, 50 subrequests | Bounded request handlers, caching, no national full-snapshot processing at request time |
| D1 | 100,000 rows written/day, 5 million rows read/day, 500 MB/database, 5 GB/account storage | Mutable records only, indexes, bounded pagination, deterministic small seeds |
| Pages | Static asset requests free/unlimited; 500 builds/month; one concurrent build | National read-only data stays as static assets and compressed shards |
| Cron Triggers | Five per account | One Worker schedule; state-level refresh rotation remains in GitHub Actions |
| GitHub Actions | Public repository automation and build/test pipeline | Batch source retrieval and CPU-heavy parsing/indexing outside the Worker request budget |

These are hard limits, not throughput targets. The pipeline must fail visibly when a quota or artifact validation fails. Do not enable a paid plan to hide an unbounded query or oversized dataset.

Official plan references:
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/pages/platform/limits/
- https://developers.cloudflare.com/pages/functions/pricing/

## 7. Open-source techniques adopted or evaluated

| Need | Open-source project / specification | Application |
|---|---|---|
| Worker runtime and migrations | https://github.com/cloudflare/workers-sdk | Wrangler CLI, D1 migrations and local Worker tests |
| SQLite full-text indexing | https://www.sqlite.org/fts5.html | Bounded D1 lexical search where relational filtering is required |
| Browser-side search | https://github.com/lucaong/minisearch | Lightweight offline prefix/fuzzy field ranking for compact browser indexes |
| Neural semantic vectors | https://github.com/UKPLab/sentence-transformers | Optional real MiniLM embeddings built in GitHub Actions, not inside Workers |
| Vector tile archive | https://github.com/protomaps/PMTiles | Static map distribution after authoritative boundary geometry is built |
| Vector tile generation | https://github.com/felt/tippecanoe | Deterministic geometry-to-PMTiles build from validated GeoJSON |
| Map renderer | https://github.com/maplibre/maplibre-gl-js | Open-source browser map rendering |
| GeoJSON validation | https://github.com/ajv-validator/ajv | JSON Schema validation for source and geography packages |

PMTiles is a future static-data optimization, not a claim that national boundary polygons already exist. Geometry must be imported from a pinned Census/TIGER vintage, checked for topology and provenance, and only then tiled. Never derive polygons from centroids.

## 8. Deployment and rollback

- Deploy the Worker through exactly one lane: Cloudflare Workers Builds or the opt-in GitHub Actions workflow.
- The GitHub Actions deployment job remains skipped unless `CLOUDFLARE_DEPLOY_VIA_ACTIONS=true` and its Cloudflare credentials are configured.
- Apply ordered D1 migrations before deploying code that depends on them.
- Publish static site/data artifacts through the existing Pages Git integration.
- After release, verify `/healthz`, `/readyz`, `/version`, national state/ledger routes and community provider routes.
- Roll back Worker versions in Cloudflare Deployments and Pages artifacts in Pages deployment history. Keep D1 and migration history intact; migrations are forward-only.
- A successful source build is not proof of live deployment. The production endpoints must be checked independently.

## 9. Production invariants

- One shared geography/query state feeds map, list, table, totals, breadcrumbs and Beacon Bar.
- A missing source fact is `UNAVAILABLE`, never guessed or represented as zero.
- A listing or category match is not proof of physical facility, current capacity, service area, program eligibility or funding availability.
- Human authority remains final for publication, eligibility, crisis editorial review and material source corrections.
- Faith is the mission charter, never an access test. All are welcome.
