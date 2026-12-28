> **Runtime status (2026-12-28): archival/reference code only.** The production platform is Cloudflare Free (Pages + Worker + D1). This PostgreSQL/PostGIS/FastAPI backend is not deployed, is not called by the production Worker, and has no production deployment workflow. Do not provision a paid database or host for it. National public geography/provider data is published as static Pages artifacts; mutable community moderation and Beacon publication are stored directly in D1. Backend tests may remain as isolated reference/regression coverage.

# Nine-county PostgreSQL + FastAPI backend

Status: committed and tested as code; NOT publicly deployed until a server, database and approved HTTPS domain are provisioned.

Production code:
- backend/schema.sql — programs, nine county FIPS, official records, append-only source checks, federal opportunities, evidence candidates and run receipts
- backend/bootstrap.py — deterministic seed from official source-controlled catalog, 101 pathways and nine counties, no inferred eligibility
- backend/api.py — bounded public read-only API and operator-only evidence staging with an admin token
- backend/worker.py — official Grants.gov search2 discovery and source checks, every six hours when a server runs
- backend/model_registry.py — optional Hugging Face model revisions/license metadata (no model weights)
- backend/export_audit.py — public-only JSONL/Parquet exports (no applicant data)
- backend/vector.sql — optional pgvector 4096-dimensional embedding storage, not active by default
- backend/tests — live PostgreSQL and mocked upstream regression checks.

## Run with Docker Compose

1. Copy backend/.env.example to .env in repository root.
2. Replace POSTGRES_PASSWORD and SYNC_ADMIN_TOKEN placeholders with independent, strong secrets. Never commit .env.
3. Run docker compose up --build -d db api worker.
4. Open http://127.0.0.1:8000/readyz; expect status ready, 9 legacy counties, at least 101 programs, 56 jurisdictions, national Census geography/provider thresholds, a completed latest import, and a reported PostGIS version. The interactive OpenAPI UI is /docs.
5. View recent source results: docker compose logs --tail 100 worker.
6. Back up to a private location: docker compose exec -T db pg_dump -U grantmatrix -d grantmatrix -Fc > grantmatrix.backup. Test a restore before real deployment.
7. For public hosting, configure API_DOMAIN DNS/firewall and enable the optional Caddy profile, then independently verify the HTTPS API before setting site/data/backend.json api_base_url. The public website remains static until this is done.

Ports and availability: Database port is not exposed to the public internet. API port 8000 binds to localhost by default. The worker has outbound access for official sources, but cannot bypass blocked government sites. The Caddy public profile requires operator-owned DNS and a secure server. The database is persistent only while the Docker volume remains and backups actually work. Never remove the database volume before backing up.

Public browsing and the current iPhone-facing website do not require a login, a model, a GPU, or a paid subscription. Applicant drafts remain browser-local and should not be sent to this public database.

## Audits and operation

The separate GitHub Actions workflows for grant links and county archives run daily and commit public dated audit snapshots even when the backend is offline. A separately deployed backend makes private PostgreSQL history possible; worker default interval is 21600 seconds. Source status does not automatically modify grant applicant rules, cost-sharing, awards or deadlines.

For optional AI model/repository review see docs/ai-tooling-evaluation.md. Pinned repo SHA and declared license can be verified, but neither checks model quality nor installs weights; inference endpoints need separate hosting/evaluation. Current API tests are in .github/workflows/backend.yml and use temporary PostgreSQL 17, not a durable production instance.


## National service-delivery backend

PostgreSQL now installs a versioned national service-delivery schema with PostGIS 3.5 or later. Run the idempotent import after schema setup:

```bash
python -m backend.bootstrap
python -m backend.national_import
```

The importer loads 56 jurisdictions, all available Census county-equivalent, incorporated-place/CDP, and county-subdivision GEOID records, the published national ZIP/ZCTA centroid crosswalk, and the compressed national provider snapshot. The `GET /v1/national/geographies?parent_geoid=18` endpoint returns state children (counties and places); `parent_geoid=18129` returns the county's subdivisions. Each record retains its Census Gazetteer source URL and vintage. Place/county-subdivision centroids are routing references only; no polygon containment is asserted until boundary geometry is loaded. The six-hour backend worker now invokes the idempotent national import on every cycle, so a newly deployed image reconciles the latest committed provider/Census snapshot without deleting moderated Beacon publications or their service taxonomy. The national provider snapshot builder runs weekly; its new data becomes active in a running backend after the backend image is updated. ZIP/ZCTA centroids approximate USPS ZIP geography; they are not exact delivery polygons. Provider records retain source provenance and geocode precision. Availability remains UNKNOWN and eligibility remains NOT_ASSESSED unless a dated human-reviewed status observation exists.

Public endpoints:
- `GET /v1/national/coverage`
- `GET /v1/national/jurisdictions`
- `GET /v1/national/providers?zip=47620&geoid=18129&radius=25&service=primary-care` — the same query accepts a two-digit state GEOID or five-digit county GEOID and applies that scope in PostgreSQL. Seven-digit place and ten-digit county-subdivision GEOIDs resolve to their Census records but provider filtering returns HTTP 409 until authoritative boundary polygons are imported; centroids are never treated as containment geometry.

The legacy nine-county routes remain available. PostGIS point geometry and GiST indexes are active; county and jurisdiction polygon columns remain nullable until authoritative boundary geometries are imported.

## Backend image release and production deployment

The `.github/workflows/backend-image.yml` workflow builds and publishes a commit-addressed GHCR image whenever backend code or national provider/Census snapshot inputs change. Each image is tagged with the source commit SHA and `latest`. The weekly community-provider snapshot job commits the new source-controlled data; that commit triggers a new image build so the baked-in national provider snapshot can be reconciled by the worker on deployment.

To enable automatic production rollout, configure a hosting service with:
- The GHCR image `ghcr.io/atphobia22/i-care-godfirst-usa-backend`.
- A durable PostgreSQL 17 database with PostGIS 3.5+; do not use an ephemeral filesystem database.
- Persistent `DATABASE_URL` or the documented `PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, and `PGPORT` settings.
- A private `BACKEND_DEPLOY_HOOK` GitHub Actions secret containing the hosting provider's deployment hook URL. The hook must redeploy the image passed in the POST payload and must not expose database credentials.
- `COMMUNITY_BEACON_SYNC_TOKEN` and any other operational secrets in the hosting provider's secret manager, never in image build arguments or repository files.

Without `BACKEND_DEPLOY_HOOK`, the workflow publishes the image but intentionally does not claim to deploy a production service. The deployment workflow records that boundary in its Actions summary. After a configured rollout, verify the exact commit-tagged image is active, call `/healthz` and `/readyz`, inspect `/v1/national/coverage`, and confirm the returned latest import status, PostGIS version, jurisdiction/geography/provider counts and source freshness before switching the frontend API base URL.

The six-hour worker cycle reruns the idempotent national import and source monitoring. The provider snapshot builder runs weekly; the resulting commit triggers the image build above. Census Gazetteer inputs remain pinned to their recorded source vintage until an explicit reviewed data update is committed. `/readyz` fails closed if the PostGIS extension, legacy catalog, national dataset coverage, or completed national import is missing. This readiness endpoint verifies database/data readiness; it does not certify that an external hosting provider has routed production traffic to this image.



## Scoped agency API access

The national agency read API uses a separate least-privilege client registry. Agency credentials are random bearer secrets; PostgreSQL stores only their SHA-256 digest. Each client has explicit jurisdiction and endpoint permission allowlists. Disabled clients, unknown credentials, missing permissions and out-of-scope GEOIDs fail closed.

Apply migrations and provision a client from a secure operator shell. Never put the plaintext bearer token in source control, logs, tickets, or a command-line argument:

```bash
export AGENCY_CLIENT_ID="posey-county-community-services"
export AGENCY_NAME="Posey County Community Services"
export AGENCY_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')"
export AGENCY_JURISDICTIONS="IN"
export AGENCY_PERMISSIONS="providers:read,geographies:read"
python -m backend.provision_agency_client
```

The command prints the client ID and scope only. Deliver the token once through the agency's approved secret-delivery channel; the database retains only its digest. Rotate by provisioning a new token for the client ID; disable a client by setting `is_active=FALSE` in `agency_api_clients`.

Authenticated endpoints:
- `GET /v1/agency/geographies?parent_geoid=18129` — Census state/county hierarchy, restricted to the client's state allowlist.
- `GET /v1/agency/providers?zip=47620&geoid=18129&service=primary-care` — same PostGIS query, response contract and geographic semantics as the public provider endpoint, with an authenticated agency scope envelope.

The ZIP's Census state and the selected GEOID's state must both be in the client allowlist. County, place and subdivision GEOIDs are resolved to their parent state before authorization. Missing/invalid credentials return 401; disabled clients, missing permissions and out-of-scope geographies return 403. The API does not let a client-supplied query parameter widen the database authorization scope.

The agency interface is read-only. It does not grant access to resident case data, private submissions, applicant documents, funding eligibility determinations or third-party 211 contributor records. Agency-specific data-sharing permissions and service terms remain separate onboarding requirements.
