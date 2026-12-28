# Community Beacon and review operations — Cloudflare Free

## Runtime and system of record

The production community workflow runs entirely on the existing Cloudflare Worker and its bound D1 database:

- Worker: `tri-state-grants-api`
- D1 binding: `GRANTS_DB`
- Source of truth: `community_workflow_items`, `community_workflow_reviews`, and `community_workflow_audit` in D1.
- Public provider projection: `cloudflare/src/community-beacon-integration.mjs` reads approved, unexpired D1 Beacon records and joins them to the published Census ZIP/ZCTA centroid snapshot.
- Public query: `GET /api/community/providers?zip=NNNNN&radius=25`.
- Public moderation directory: `GET /api/community/beacons`.

There is no PostgreSQL/FastAPI dependency, no external national database, no external Beacon synchronization endpoint, and no outbox replication. The two-reviewer decision and the published Beacon are committed to the same D1 system of record. The public provider adapter reads that record directly. Migration `0009_remove_external_beacon_outbox.sql` retires the former external-database outbox.

National public geography, provider source snapshots, grant indexes and semantic-search shards remain versioned static artifacts under `site/data/` and are served by Cloudflare Pages. They are not copied wholesale into D1. D1 holds bounded mutable workflow and audit state only.

## Required Worker configuration

Configure these values in the Cloudflare dashboard for the production Worker. Keep the reviewer tokens as encrypted Worker secrets; configure identifiers and jurisdiction scopes as Worker variables.

| Name | Type | Requirement |
|---|---|---|
| `COMMUNITY_SUBMISSIONS_ENABLED` | Variable | Set to `true` only after both reviewer identities, tokens and jurisdiction scopes are configured and tested. |
| `COMMUNITY_REVIEWER_ONE_TOKEN` | Secret | Unique random secret, at least 32 characters. |
| `COMMUNITY_REVIEWER_ONE_ID` | Variable | Stable reviewer identity, 2–80 safe characters. |
| `COMMUNITY_REVIEWER_ONE_JURISDICTIONS` | Variable | Explicit comma-separated USPS state/territory codes for reviewer one. |
| `COMMUNITY_REVIEWER_TWO_TOKEN` | Secret | Independently generated secret, at least 32 characters; must differ from reviewer one. |
| `COMMUNITY_REVIEWER_TWO_ID` | Variable | Stable identity different from reviewer one. |
| `COMMUNITY_REVIEWER_TWO_JURISDICTIONS` | Variable | Explicit comma-separated USPS state/territory codes for reviewer two. |
| `COMMUNITY_REVIEW_ADMIN_TOKEN` | Secret | Optional; may administer or reject but cannot supply an approval. |
| `COMMUNITY_REVIEW_ADMIN_ID` | Variable | Required and distinct if an administrator token is configured. |
| `COMMUNITY_REVIEW_ADMIN_JURISDICTIONS` | Variable | Explicit administrator scope, required if administrator token is configured. |
| `CRISIS_WATCH_INGEST_TOKEN` | Secret | Optional server-to-server token, at least 32 characters, for an approved Crisis Watch ingestion source. |
| `CRISIS_WATCH_ALLOWED_HOSTS` | Variable | Optional comma-separated exact hostname allowlist; defaults to the source hosts in code. |

Reviewer tokens must be independently generated. Reviewer IDs must be distinct. Each reviewer must have an explicit, least-privilege jurisdiction allowlist. Do not assign nationwide scope as a shortcut. An administrator cannot substitute for either independent reviewer approval. The submitter cannot review their own submission. Missing or conflicting configuration fails closed.

Do not place secrets in `wrangler.jsonc`, Git, issues, logs, browser code or chat. Use the Cloudflare Worker settings for encrypted secrets and variables.

## Publication lifecycle

1. A resident or authorized organization submits a PII-free service Beacon through `POST /api/community/submissions`.
2. The Worker validates the organization-level record, HTTPS source, service taxonomy, jurisdiction, optional ZIP and privacy restrictions.
3. D1 stores the submission as `PENDING_REVIEW` and writes a hash-attributed audit event in the same database batch.
4. Two distinct authenticated reviewers independently inspect the evidence. Each reviewer must be authorized for the item's jurisdiction.
5. A duplicate decision by the same reviewer is rejected. A rejection blocks publication.
6. Only two approvals from distinct reviewer identities set the item to `APPROVED`, with a 90-day expiry and an audit event.
7. The public provider adapter reads the approved D1 item directly. No replication or external database delivery is involved.
8. The provider projection is joined to the published Census ZIP/ZCTA centroid shard. A centroid is a routing reference, not the facility's verified coordinate.
9. Availability remains `UNKNOWN`; eligibility remains `NOT_ASSESSED`. The platform does not claim intake, capacity, hours, coverage or eligibility without current evidence.

A Beacon may be approved without a ZIP when its service geography is not yet known. It can appear in the approved directory but is excluded from ZIP-based nearby-provider matching and map placement. Public-facility opt-in requires a ZIP and physical address, affirmative opt-in and representative authority attestation. The platform never derives a ZIP or coordinate from an organization name.

## Related workflows

- Public service Beacon submissions: `POST /api/community/submissions`
- Public facility opt-in: `POST /api/community/facility-opt-in`
- Structured service-gap surveys: `POST /api/community/service-gap-surveys`
- Crisis Watch server ingestion: `POST /api/community/crisis-watch/ingest`
- Reviewer queue: `GET /api/community/review-queue` with a server-side Bearer token and no browser Origin header.
- Review decision: `POST /api/community/reviews` with a server-side Bearer token and evidence URL.
- Approved Beacons: `GET /api/community/beacons`
- Approved facility opt-ins: `GET /api/community/facilities`
- Approved Crisis Watch records: `GET /api/community/crisis-watch`
- Aggregate service gaps: `GET /api/community/service-gaps`
- Provider directory and Beacon overlay: `GET /api/community/providers?zip=NNNNN&radius=25`

## Deployment and verification

From `cloudflare/`:

```sh
npm install
npm run check
npm test
npx wrangler d1 migrations apply GRANTS_DB --local
npx wrangler deploy --dry-run
```

The Cloudflare Free deployment workflow applies the complete ordered D1 migration chain, generates the deterministic catalog seed, runs tests and a Wrangler dry-run, then deploys only through the selected Cloudflare deployment lane. The Worker uses one six-hour Cron Trigger; do not add a separate trigger per state or workflow.

After deployment, verify:

```sh
API=https://tri-state-grants-api.atphobia22.workers.dev
curl -fsS "$API/readyz"
curl -fsS "$API/version"
curl -fsS "$API/api/community/health"
curl -fsS "$API/api/community/beacons"
curl -fsS "$API/api/community/providers?zip=47620&radius=25"
```

Before enabling submissions, run the automated tests for submitter separation, jurisdiction scope, duplicate-review rejection, two-reviewer publication, administrator non-substitution, D1 direct provider projection and expiry handling. Keep submissions disabled until the actual production Worker has both reviewer configurations and the tests pass.

## Data protection and free-tier constraints

- Public submission accepts organization-level service data only. It rejects beneficiary/client/patient names, case notes, diagnoses, SSNs, immigration status, income documents, personal narratives and other sensitive case data.
- Do not store private grant applications, resident case records or attachments in this public D1 database.
- Cloudflare Free D1 has daily read/write quotas and a 500 MB per-database maximum. Keep results bounded and indexed; public bulk snapshots stay on Pages.
- Worker Free has a 100,000-request/day quota and a 10 ms CPU budget per invocation. Keep request handlers bounded; use GitHub Actions for bulk snapshot construction.
- Rate-limit bindings fail closed when unavailable. Do not bypass a missing limiter.
- The public map uses ZIP/ZCTA centroid coordinates unless a facility coordinate has been independently established. Label the precision explicitly.
