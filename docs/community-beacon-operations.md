# Moderated Community Beacon Operations

## Security defaults

Community submissions are disabled unless the Worker variable `COMMUNITY_SUBMISSIONS_ENABLED` is exactly `true`. Do not enable it until all secrets and both independent reviewer identities are provisioned.

Set these Cloudflare Worker secrets/variables:

| Name | Type | Requirement |
|---|---|---|
| `COMMUNITY_SUBMISSIONS_ENABLED` | Variable | Leave unset or `false` until acceptance tests pass; set `true` only after provisioning |
| `COMMUNITY_REVIEWER_ONE_TOKEN` | Secret | Random secret with at least 32 characters |
| `COMMUNITY_REVIEWER_ONE_ID` | Variable | Stable reviewer identity, 2-80 safe characters |
| `COMMUNITY_REVIEWER_TWO_TOKEN` | Secret | Different random secret with at least 32 characters |
| `COMMUNITY_REVIEWER_TWO_ID` | Variable | Different stable identity from reviewer one |
| `COMMUNITY_REVIEW_ADMIN_TOKEN` | Secret | Optional; administrator may reject or administer but cannot supply an approval |
| `COMMUNITY_REVIEW_ADMIN_ID` | Variable | Required and distinct if administrator token is configured |
| `NATIONAL_PROVIDER_API_URL` | Variable | HTTPS base URL of the PostgreSQL/FastAPI national provider service |
| `COMMUNITY_BEACON_SYNC_TOKEN` | Secret | Shared random secret; provision the same value in Worker and FastAPI backend |

Reviewer tokens must not be equal. Reviewer IDs must not be equal. The optional administrator identity and token must be distinct from both reviewers. Missing or conflicting credentials cause submissions and review access to fail closed.

Never commit secrets, place them in `wrangler.jsonc`, or expose them to browser code.

## Publication lifecycle

1. Public Beacon submissions are PII-free and rate limited.
2. The submitter receives a reference identifier. Personal case information is rejected.
3. Two different reviewer identities must each submit an approval with HTTPS evidence.
4. Administrator credentials cannot substitute for either reviewer approval.
5. Any rejection blocks publication.
6. On the second approval, the Worker records the approval state and creates a D1 outbox event.
7. Only approved, unexpired Beacons are joined into `GET /api/community/providers?zip=NNNNN`.
8. The Worker delivers the outbox to `POST /v1/internal/community/beacons` immediately after review and retries pending deliveries on its scheduled trigger.
9. FastAPI resolves ZIP geography from the existing Census ZIP table; it does not accept caller-supplied coordinates.
10. PostgreSQL stores the publication, service taxonomy, reviewer evidence and expiration. Availability remains `UNKNOWN`; eligibility remains `NOT_ASSESSED`.
11. Beacon publication expires after 90 days. A new moderated submission is required for renewal.

A service Beacon may be submitted without a ZIP when the organization is national or its local geography is not yet confirmed. Such a Beacon can appear in the approved Beacon directory but receives no map pin, nearby-provider match, or PostgreSQL provider outbox event until a valid ZIP is supplied. Public-facility opt-in always requires a ZIP and physical address. The system never derives a ZIP or coordinate from an organization name.

The Worker API's D1 overlay is available as soon as its D1 migrations are applied. The PostgreSQL sync requires the FastAPI service URL and shared secret to be configured. If that connection is not configured, the D1 provider API remains authoritative for its approved Beacon overlay and the outbox stays pending.

## Migrations and verification

Cloudflare migrations are applied by `npm run d1:migrate` from `cloudflare/`. PostgreSQL migrations are applied by `backend.storage.setup()` during backend startup/bootstrap.

Run the Cloudflare checks with:

```sh
cd cloudflare
npm ci
npm run check
npm test
```

Run the PostgreSQL backend checks in the configured test environment:

```sh
python -m pytest backend/tests/test_backend.py
```

Before enabling public submissions, verify all of the following in a deployed environment:

- D1 migrations 0006, 0007 and 0008 are applied.
- PostgreSQL migrations 0001, 0002 and 0003 are applied.
- Two reviewer credentials and stable, distinct IDs are configured.
- The shared sync secret is configured in both services.
- The national provider API base URL is HTTPS and reachable from the Worker.
- Cloudflare and PostgreSQL integration suites pass.
- A two-reviewer approved Beacon appears in national ZIP provider search.
- An expired Beacon is absent from both provider search surfaces.
- No unapproved submission appears in public search.

Keep public submission disabled if any prerequisite is unverified.
