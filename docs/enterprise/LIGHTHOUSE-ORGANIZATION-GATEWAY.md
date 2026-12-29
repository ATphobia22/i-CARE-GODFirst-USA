# Lighthouse Organization Gateway

## Purpose

The Church & Ministry Gateway is the native i-CARE GODFirst USA onboarding and public-discovery workflow for churches, congregations, ministries, nonprofits, public agencies, tribal organizations, and community groups. It extends the existing national Beacon ecosystem; it does not create a competing directory.

The public experience is grounded in God First, Love, Mercy, and Amazing Grace. Faith is the platform's founding identity and a source of its service ethic. Faith is never an eligibility gate: no resident may be required to pray, worship, attend religious instruction, disclose a belief, join a congregation, or participate in religious activity to receive assistance. Religious activity must remain voluntary and separate from assistance.

## Active implementation

- Authorized review console: `site/agency.html` (Agency Workspace).
- Public registration page: \`site/churches.html\`.
- Public registration API: \`POST /api/organizations/submissions\`.
- Private status lookup: \`GET /api/organizations/submissions/{uuid}\`, using the one-time access token as a Bearer credential.
- Authorized review queue: `GET /api/organizations/review-queue`, scoped to the authenticated reviewer or publisher jurisdiction.
- Evidence-backed review: \`POST /api/organizations/submissions/{uuid}/events\`.
- Public directory: \`GET /api/organizations\` or \`GET /api/organizations?state=IN\`.
- Worker module: \`cloudflare/src/organization-gateway.mjs\`.
- D1 migration: \`cloudflare/migrations/0013_lighthouse_organization_gateway.sql\`.
- Rate limiter: \`LIGHTHOUSE_ORG_SUBMISSION_LIMITER\`, three submissions per client key per minute.
- Scheduled expiry: published entries move to \`NEEDS_CONFIRMATION\` after their 90-day review window and disappear from public results.

## Organization registration contract

The registration accepts organization-level public facts only:

- Organization name and type.
- Official HTTPS website.
- Optional public organization email and phone.
- Public service location, city, jurisdiction, and postal code.
- Controlled service categories, service area, and short public description.
- Explicit public-listing consent, accuracy attestation, and a no-beneficiary-data acknowledgement.

The API rejects unknown fields, non-HTTPS websites, malformed public contact values, invalid jurisdiction codes, unsupported service categories, duplicate categories, and missing attestations. It does not request or persist staff names, resident identities, beneficiary contact information, case notes, diagnoses, immigration details, or private narratives. Public email and phone are organization contact channels, not private applicant identity fields.

The API returns a random registration reference and a one-time 256-bit access token. Only a SHA-256 hash of the token is stored. The registrant must save the token; it cannot be recovered from the database. Rate limiting is mandatory, and the API fails closed if the D1 database or limiter is unavailable.

## Review and publication state machine

\`SUBMITTED → SOURCE_VERIFIED → PROVIDER_CONFIRMED → INDEPENDENT_REVIEW_COMPLETE → PUBLISHED

At any review stage, an authorized reviewer or publisher may request updated confirmation. A separate publisher may reject a submission after the two-reviewer sequence, or retire a previously published organization. Requesting confirmation, rejection, or retirement removes the record from public discovery.\`

- A first authorized reviewer verifies the organization's identity using primary-source evidence.
- A second, distinct authorized reviewer confirms the provider and the public offer.
- A separately credentialed publisher approves independent review and performs publication.
- Each decision requires an HTTPS evidence URL and a concise evidence summary.
- Reviewer and publisher credentials must be distinct and scoped to the jurisdiction.
- Reviews and event records are append-only.
- Published records carry a 90-day expiry. The scheduled Worker moves expired records to \`NEEDS_CONFIRMATION\`; they are not returned by the public directory.
- The API returns evidence URLs and review summaries in the public record, without exposing reviewer credentials or identities.

No AI system can approve or publish an organization. A listing is not a partnership, endorsement, service-capacity claim, opening-hours assertion, eligibility determination, or promise that intake is open.

## Deployment and credential contract

The existing Cloudflare Worker reuses the established Beacon verification identities and requires all three distinct actors to be configured before the review queue opens:

- `BEACON_VERIFICATION_REVIEWER_ONE_TOKEN`
- `BEACON_VERIFICATION_REVIEWER_ONE_ID`
- `BEACON_VERIFICATION_REVIEWER_ONE_JURISDICTIONS`
- `BEACON_VERIFICATION_REVIEWER_TWO_TOKEN`
- `BEACON_VERIFICATION_REVIEWER_TWO_ID`
- `BEACON_VERIFICATION_REVIEWER_TWO_JURISDICTIONS`
- `BEACON_VERIFICATION_PUBLISHER_TOKEN`
- `BEACON_VERIFICATION_PUBLISHER_ID`
- `BEACON_VERIFICATION_PUBLISHER_JURISDICTIONS`

Each token must contain at least 32 characters; all tokens and actor IDs must be distinct. Jurisdiction scopes are comma-separated two-letter jurisdiction codes; a wildcard scope is reserved for an explicitly authorized national role. Set these values as encrypted Cloudflare Worker secrets, never in source files, Pages HTML, browser storage, or logs. The Agency Workspace accepts a reviewer credential only in a password field for the current page session and clears it on page exit.

The active Worker also requires the existing GRANTS_DB D1 binding, the new LIGHTHOUSE_ORG_SUBMISSION_LIMITER rate-limit binding, and the actual Pages origin in PUBLIC_ORIGIN. The scheduled Worker trigger runs the 90-day expiry task. Missing D1, limiter, or reviewer credentials fail closed; the UI must report the service as unavailable rather than simulate success.

Production setup requires an operator to confirm the target Cloudflare environment, apply migration 0013 after backup, set the secrets and origin, validate the scheduled trigger, and run the non-production acceptance flow before production publication.

## Public directory semantics

Public results are restricted to \`PUBLISHED\` records whose review window has not expired. Each record explicitly carries:

- \`verification_state: INDEPENDENTLY_REVIEWED\`
- \`partner_state: NOT_PARTNERED\`
- \`service_availability: NOT_ASSERTED\`
- \`eligibility: NOT_ASSESSED\`

The organization may be a church, ministry, secular nonprofit, agency, tribal organization, or community group. Discovery is neutral across organization type. Service categories are claims supplied by the organization and reviewed as public information; they do not independently establish current service availability.

## External church-management interoperability

External church-management platforms are optional adapters, not prerequisites for the Lighthouse network. An adapter may be enabled only after:

1. The vendor's actual legal identity and official domain are independently verified.
2. Official API documentation or a vendor-authorized export is obtained.
3. Terms, privacy, data-processing, retention, and security requirements are reviewed.
4. The organization explicitly authorizes the connection and selects the permitted data scope.
5. A least-privilege field mapping is tested against a sandbox or approved export.
6. The organization can revoke the connection and request deletion/export as applicable.

Initial interoperability scope should be organization profile, public service catalog, public locations, public events, and opt-in volunteer opportunities. Do not import membership rolls, giving records, pastoral notes, prayer requests, private messaging, minors' data, attendance histories, or resident case information into the national Beacon directory. No vendor is assumed to be a partner. \`church-register.com\` was supplied as an experience reference; no working API, ownership, or integration authorization has been established.

## Vendor interoperability evidence

The adapter boundary is intentionally vendor-neutral. Official documentation confirms that integration mechanisms and data sensitivity differ by provider:

- [Planning Center API authentication](https://api.planningcenteronline.com/docs/overview/authentication) documents OAuth 2.0 and product-specific scopes including Calendar, Groups, Services, People, and Giving. A multi-church integration should use OAuth rather than a single church user's personal access token. The Gateway should request only calendar/public-event scopes when needed; People and Giving scopes are excluded from the public Beacon adapter.
- [Breeze API reference](https://app.breezechms.com/api) documents API-key-based access and endpoints for People and Events. The adapter must not ingest People records, household/member details, or profile data. Public events may be imported only when the organization explicitly authorizes the specific calendar/event scope and the source terms permit it.
- [Pushpay Church Community Builder API overview](https://docs.pushpay.io/chms-v2/docs/getting-started) documents three-legged OAuth 2.0 and church administrator authorization. Its documented API separates permissions such as individuals and groups; the Gateway must not request or ingest individual/member records for public discovery.

These are verified examples of vendor documentation, not active i-CARE integrations or endorsements. Each participating church must authorize its own connection. A connector is not enabled until its exact API scope, data fields, token storage, revocation, deletion, retention, and sandbox acceptance tests have been reviewed.

## Integration with the existing platform

The Gateway uses the existing Cloudflare Worker and D1 database, the existing national source and Beacon model, the existing reviewer/publisher credential policy, and the existing static Pages publication model. It does not introduce another host, database, authentication vendor, or resident case-management system.

Published organization records now merge into the shared dashboard Beacon list, filters, and geographic query. Records without source-published coordinates are deliberately excluded from exact map pins; they may appear only in a clearly labelled state-level summary. Remaining integration work is deeper county/place service-area attestation, opt-in organization profile updates, and authorized vendor adapters only when a vendor and participating organization approve them.

## Operational acceptance

Before production publication:

- Apply migration 0013 locally and run the complete Worker test suite.
- Run Worker syntax checks and a Cloudflare deploy dry run.
- Confirm registration is rate-limited and fails closed when D1 or the limiter is absent.
- Confirm malformed fields, personal contact-person fields, non-HTTPS URLs, and missing attestations are rejected.
- Confirm two distinct reviewers and a distinct publisher are required.
- Confirm source evidence is preserved and audit tables reject update/delete.
- Confirm public directory returns only unexpired published entries and exposes no access tokens.
- Confirm all organization types have equal discovery treatment and assistance remains belief-neutral.
- Confirm the live API, Pages site, migration chain, and scheduled expiry behavior after deployment.
- Obtain independent security, privacy, accessibility, and agency acceptance before calling the workflow production-certified.

Remote D1 migration and production deployment remain operator-controlled actions; the repository change alone does not imply that production has been migrated or deployed.
