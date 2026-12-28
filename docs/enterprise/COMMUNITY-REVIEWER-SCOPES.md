# Community reviewer authorization and geographic scope

The Cloudflare community workflow uses two independent reviewer identities. Reviewer credentials are server-side Worker secrets; they are never accepted from public submission payloads or browser-origin review requests.

## Required Worker bindings

Set these values in the production Worker environment:

- `COMMUNITY_SUBMISSIONS_ENABLED=true`
- `COMMUNITY_REVIEWER_ONE_TOKEN`: unique random secret, at least 32 characters
- `COMMUNITY_REVIEWER_ONE_ID`: stable reviewer identity
- `COMMUNITY_REVIEWER_ONE_JURISDICTIONS`: comma-separated USPS state/territory codes authorized for reviewer one
- `COMMUNITY_REVIEWER_TWO_TOKEN`: a different random secret, at least 32 characters
- `COMMUNITY_REVIEWER_TWO_ID`: a different stable reviewer identity
- `COMMUNITY_REVIEWER_TWO_JURISDICTIONS`: comma-separated USPS state/territory codes authorized for reviewer two

The allowed jurisdiction codes are the 50 states, DC, PR, AS, GU, MP and VI. Values are normalized to uppercase. Empty scopes, invalid codes, duplicate codes, shared tokens, duplicate reviewer identities, or scopes that are not configured cause the reviewer workflow to fail closed with HTTP 503.

An optional administrator may be configured with `COMMUNITY_REVIEW_ADMIN_TOKEN`, `COMMUNITY_REVIEW_ADMIN_ID`, and `COMMUNITY_REVIEW_ADMIN_JURISDICTIONS`. Administrator credentials may inspect and reject in-scope submissions, but can never substitute for either of the two independent reviewer approvals.

## Enforcement

- The review queue is filtered in SQL by the authenticated reviewer's jurisdiction allowlist.
- A review write loads the target item's stored `jurisdiction_code` and rejects an out-of-scope reviewer with HTTP 403 before writing a review or audit event.
- The submitter cannot review their own submission.
- Duplicate reviewer decisions are rejected by the database uniqueness constraint.
- A Beacon is not published until two distinct reviewer identities with the reviewer role approve it.
- A rejection prevents publication.
- Approved Beacon publication remains in the D1 system of record. The public provider adapter reads the approved, unexpired D1 item directly and joins it to the published Census ZIP/ZCTA centroid shard. No external backend or synchronization outbox is used.
- Public read APIs expose approved, unexpired records only.

Jurisdiction scope controls who may review a workflow record. It does not certify applicant eligibility, provider availability, service capacity, or legal authority. Those determinations remain with the responsible agency or service provider.

## System-of-record boundary\n\nD1 is the single production database for submission, reviewer decision, publication status and audit evidence. The static Pages snapshots are the public source for national provider/geography reference data. The former external PostgreSQL/FastAPI outbox was removed by D1 migration 0009.\n\n## Operational verification

After setting the Worker secrets, run the Cloudflare workflow tests and verify the live review queue with a reviewer token from each scope. Confirm that an in-scope queue returns only matching jurisdiction codes and that an out-of-scope review attempt returns 403. Do not print tokens or include them in logs, test artifacts, issues, or repository files.
