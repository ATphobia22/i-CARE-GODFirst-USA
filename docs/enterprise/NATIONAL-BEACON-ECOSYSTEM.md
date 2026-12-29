# National Beacon Ecosystem — implementation contract

Updated: 2026-12-28

This package extends the existing Cloudflare Pages + Workers + D1 architecture. It does not introduce a second host, a new database service, or an assumed external referral partner.

## Trust semantics

A source-authority record proves only that a public endpoint is an identified source. It does not prove that a specific provider is accepting clients, has capacity, meets an individual's needs, or has agreed to receive referrals.

The Indiana discovery package intentionally distinguishes:

- `SOURCE_LISTED`: an official source or government portal is recorded.
- `DISCOVERY_ONLY`: a provider candidate has been identified but has not completed verification.
- `SOURCE_AUTHORITY_RECORDED`: the source endpoint has been classified; this is not provider verification.
- `NOT_VERIFIED`: no independent provider review is represented.
- `NOT_PARTNERED`: there is no executed integration or referral agreement.
- `LOCAL_CONFIRMATION_REQUIRED`: residents must confirm service availability with the local provider.

All resources in the initial Indiana package have `partner_state: NOT_PARTNERED`. No CarePortal, Findhelp, Unite Us, nonprofit, church, clinic, or government agency is represented as an active i-CARE integration by virtue of appearing in this directory. Published Beacon and provider records also default to `partner_state: NOT_PARTNERED`. The provider API emits `PARTNERED` only when a record carries an explicit verification flag, agreement identifier, verification timestamp, and authorized verifier. Website reachability and source identity alone never create partnership status.

## Files

| Path | Purpose |
|---|---|
| `site/data/community/national-beacon-sources.json` (validated by `schemas/hsds/national-beacon-sources.schema.json`) | Source-authority registry for national and Indiana navigation sources. |
| `site/data/community/indiana-beacon-package.json` | Indiana discovery package, including explicit non-partnership and verification states. |
| `site/data/community/national-state-resource-index.json` | State HFA navigation, federal master directories, territory navigation, program lifecycle, and integration authorization gates. |
| `site/data/community/icare-hsds-profile.schema.json` | Published HSDS 3.3.1-compatible organization/service/location profile with provenance requirements. |
| `schemas/hsds/national-state-resource-index.schema.json` | National state-index validation schema. |
| `schemas/hsds/national-beacon-sources.schema.json` | Strict source-authority registry schema with non-partnership and refresh-policy fields. |
| `schemas/state-beacon-package.schema.json` | Per-jurisdiction Beacon shard schema; every listing is explicitly unpartnered. |
| `schemas/community-providers.schema.json` and `schemas/community-providers.v1.schema.json` | Static provider snapshot and API response contracts, including partnership-evidence gates. |
| `site/data/community/icare-hsds-profile.schema.json` | Strict HSDS-compatible organization, service, and location interchange profile. |
| `cloudflare/src/beacon-ecosystem.mjs` | Worker routes, validation, state transitions, consent controls, and partner authorization. |
| `cloudflare/migrations/0011_national_beacon_ecosystem.sql` | D1 verification, audit, referral, and append-only event tables. |
| `cloudflare/migrations/0012_national_resource_source_sync.sql` | Source sync authorization states, schedule metadata, and append-only sync audit events. |
| `cloudflare/src/organization-gateway.mjs` | Native organization onboarding, private submission status, two-reviewer/publisher workflow, public discovery, and 90-day reconfirmation. |
| `cloudflare/migrations/0013_lighthouse_organization_gateway.sql` | Public organization submission, immutable review evidence, and append-only lifecycle events. |
| `site/churches.html` | Public Church & Ministry Gateway registration, reviewed directory, and private status lookup. |
| `cloudflare/tests/beacon-ecosystem.test.mjs` | Regression coverage for source trust, HSDS, consent, state transitions, and fail-closed behavior. |

The HSDS profile is published as a static Pages artifact at `/data/community/icare-hsds-profile.schema.json` and is for public service metadata only. It is not a case-management or resident-referral payload schema. Private resident case data must never be exported as HSDS directory content.

## Public API

| Method and route | Contract |
|---|---|
| `GET /api/organizations` and `GET /api/organizations?state=IN` | Returns only unexpired organization profiles that passed independent review, with evidence references and explicit non-partnership / unknown-availability semantics. |
| `POST /api/organizations/submissions` | Public, rate-limited organization registration; accepts organization-level public facts only and returns a one-time private status token. |
| `GET /api/organizations/submissions/{uuid}` | Returns a submission status only when the private one-time access token is supplied. |
| `GET /api/organizations/review-queue` | Returns pending submissions only to an authorized reviewer or publisher within the credential's jurisdiction scope. |
| `POST /api/organizations/submissions/{uuid}/events` | Reviewer/publisher-only evidence decisions; two distinct reviewers and a separate publisher are mandatory. |
| `GET /api/beacons/health` | Reports static registry and D1/partner configuration state. |
| `GET /api/beacons/sources` | Returns the source-authority registry and review timestamp. |
| `GET /api/beacons/states` and `GET /api/beacons/states?code=IN` | Returns the national state/territory navigation index or a single jurisdiction record. |
| `GET /api/beacons/integrations` | Returns adapter authorization and integration posture. |
| `GET /api/beacons/program-status` | Returns active/ended program lifecycle metadata. |
| `GET /api/beacons/sync-status` | Returns safe D1 source-sync metadata; returns 503 until migration 0012 is applied. Organization onboarding additionally requires migration 0013 and the `LIGHTHOUSE_ORG_SUBMISSION_LIMITER` binding. |
| `GET /api/beacons/resources?state=XX` | Returns jurisdiction-scoped navigation for all 50 states and DC/territories. Indiana includes the richer pilot package and human-published resources; other jurisdictions expose official master-directory links and the existing ZIP-based provider lookup contract. |
| `POST /api/beacons/referrals` | Creates a consented, privacy-minimized referral record and returns a one-time withdrawal token. Requires D1 and the referral rate-limit binding. |
| `POST /api/beacons/referrals/{uuid}/withdraw` | Lets the resident withdraw the referral using the one-time token; only its SHA-256 hash is stored. |
| `POST /api/beacons/referrals/{uuid}/events` | Accepts partner lifecycle events only when an explicitly configured partner owns the referral. |
| `POST /api/beacons/verifications` | Opens a verification case; requires the verification-admin credential. |
| `POST /api/beacons/verifications/{uuid}/events` | Advances a verification case using configured, jurisdiction-scoped reviewers and a separate publisher. |

All routes also accept the `/v1` prefix. Public read endpoints do not require authentication. Private writes are `no-store`.

### National state resource lookup

`GET /api/beacons/resources?state=AL` and the equivalent route for every supported state/territory return official, state-scoped directory navigation. A national navigation record is not a provider record, a verified service location, a current intake status, or an i-CARE partnership. Indiana retains the richer discovery package.

Each jurisdiction response includes `local_provider_lookup`, which points to the existing `GET /api/community/providers` endpoint. You may either call that endpoint directly or add `zip=#####` to `/api/beacons/resources?state=XX` to delegate to the same provider engine. The engine searches the published national provider snapshot by Census ZIP-area geography and the applicable nearby state shards. The provider API preserves source provenance and geographic caveats; it does not infer exact postal boundaries, service eligibility, current intake, or capacity. Unexpired human service-status observations may be displayed for the specific provider/service only.

National state master-directory resources use `SOURCE_LISTED`, `SOURCE_AUTHORITY_RECORDED`, `NOT_PARTNERED`, and `OFFICIAL_MASTER_DIRECTORY_LINK_ONLY`. They are navigation records and cannot be submitted as provider referral targets. The existing Indiana referral metadata endpoint remains limited to its explicit resource package; it does not transmit resident data to any provider.


### Referral creation

Example request:

```json
{
  "resource_id": "in-211",
  "jurisdiction_code": "IN",
  "need_category": "housing",
  "consent": {
    "granted": true,
    "scope": "REFERRAL_METADATA",
    "granted_at": "2026-12-28T12:00:00.000Z"
  }
}
```

The endpoint records only the resource, jurisdiction, need category, consent scope, token hash, and timestamps. It returns a random one-time withdrawal token; only its SHA-256 hash is stored. The resident can withdraw consent by sending that token as a Bearer credential to the withdrawal route. It does not accept or store resident names, email addresses, phone numbers, home addresses, medical information, case notes, or free-text narratives.

Until a resource has an explicitly authorized partner configuration, the response is `handoff_mode: RESIDENT_DIRECT_CONTACT` and `partner_transmission: NOT_TRANSMITTED`. The resident contacts the listed organization through its official public channel. Recording a referral intent is not proof of service receipt.

### Verification lifecycle

```text
SUBMITTED
  -> SOURCE_VERIFIED             reviewer one + HTTPS evidence
  -> PROVIDER_CONFIRMED          distinct reviewer two + HTTPS evidence
  -> INDEPENDENT_REVIEW_COMPLETE separate publisher approval + two prior reviewers
  -> PUBLISHED                   separate publication action by that publisher
```

The current Worker contract enforces two distinct reviewer identities for source and provider review, followed by a separate publisher identity for independent approval and publication. The submitter cannot review their own case. Reviewer and publisher jurisdiction allowlists are checked against the case. Publication expires after 90 days and must be re-reviewed before it can be represented as current.

Other case outcomes include `NEEDS_CONFIRMATION`, `UNDER_REVIEW`, `REJECTED`, and `RETIRED` in the D1 state contract. The initial API only permits the explicit forward verification path; corrective decisions remain governed by the existing moderated workflow and human administration.

### Partner event lifecycle

Allowed referral transitions:

```text
PREPARED -> SUBMITTED -> RECEIVED -> ACCEPTED -> SERVICE_PENDING
                                      |                 |
                                      |                 +-> SERVICE_PROVIDED -> CLOSED
                                      +-> DECLINED
                                      +-> REDIRECTED -> SUBMITTED
                                      +-> UNDELIVERABLE -> SUBMITTED
SERVICE_PENDING -> UNRESOLVED -> SUBMITTED or CLOSED
Any eligible nonterminal state -> WITHDRAWN or EXPIRED -> CLOSED
```

Partner events require the exact configured partner token, partner identity, an active partner allowlist entry, and a matching `partner_id` on the referral. The event must be a valid state transition. D1 events are append-only. The initial data package has no active partner entries, so partner event writes remain disabled by default. Source sync state records distinguish link-only, manual-review, and authorization-gated API/HSDS modes; `AWAITING_AUTHORIZATION` is not an active connection or permission to fetch protected data. The Worker cron also expires referral intents after their validity window and moves expired published verifications to `NEEDS_CONFIRMATION`, recording append-only events.

## Worker configuration

The referral write route requires the `BEACON_REFERRAL_LIMITER` rate-limit binding, configured in `cloudflare/wrangler.jsonc`. The binding permits five referral-intent writes per client key per minute.

Verification administration is deliberately disabled until the operator configures all of the following Worker secrets:

- `BEACON_VERIFICATION_ADMIN_TOKEN`
- `BEACON_VERIFICATION_ADMIN_ID`
- `BEACON_VERIFICATION_REVIEWER_ONE_TOKEN`
- `BEACON_VERIFICATION_REVIEWER_ONE_ID`
- `BEACON_VERIFICATION_REVIEWER_ONE_JURISDICTIONS`
- `BEACON_VERIFICATION_REVIEWER_TWO_TOKEN`
- `BEACON_VERIFICATION_REVIEWER_TWO_ID`
- `BEACON_VERIFICATION_REVIEWER_TWO_JURISDICTIONS`
- `BEACON_VERIFICATION_PUBLISHER_TOKEN`
- `BEACON_VERIFICATION_PUBLISHER_ID`
- `BEACON_VERIFICATION_PUBLISHER_JURISDICTIONS`

Each token must be independently generated, sufficiently long, and distinct. Reviewer IDs and publisher ID must be distinct. Jurisdiction values are comma-separated two-letter state codes; `*` grants national scope and should be avoided unless formally authorized. Do not put credentials in Git, frontend code, issues, or chat.

Partner event processing additionally requires:

- `BEACON_PARTNER_ID`
- `BEACON_PARTNER_TOKEN`
- `BEACON_ACTIVE_PARTNER_IDS`

These variables alone do not activate a partner. The published resource record must also be reviewed and explicitly set to `partner_state: ACTIVE` after an executed agreement, security review, data-sharing terms, and partner acceptance test. Never activate a partner simply to test the route.

## D1 migration and verification

The migrations are `0011_national_beacon_ecosystem.sql` and `0012_national_resource_source_sync.sql`. Migration 0012 records source synchronization authorization and audit state; it does not activate provider integrations or authorize external API access. Apply locally first:

```sh
cd cloudflare
npm ci
npx wrangler d1 migrations apply GRANTS_DB --local
npm run check
npm test
npm run deploy:dry-run
```

Remote migration is an operator-controlled production action. Review the SQL, confirm the target D1 database, back up required records, and apply the migration through the selected Cloudflare deployment procedure. The repository's CI migration-chain assertion now requires migration 0012.

Do not enable a second deployment lane. Keep Cloudflare Workers Builds or the documented GitHub Actions lane as the single Worker deployer.

## Safety boundaries

- A public directory listing is not a provider partnership.
- A successful HTTP response is not proof of program availability.
- No eligibility determination is made by the Worker.
- No AI system approves or publishes a Beacon.
- Referral metadata is not a resident case record.
- A resident's consent is specific to referral metadata; it does not authorize transfer of identity or case details.
- Emergency/crisis access remains direct and does not require i-CARE registration or approval.
- The public dashboard must not expose aggregate counts, totals, or KPI tiles.
