# One Living Lighthouse — Experience and Service Architecture

## North-star

i-CARE GODFirst USA is one connected network of practical help, trusted public information, community service, and human accountability. God First is the founding identity. Love, Mercy, and Amazing Grace are expressed as observable operating principles:

- **Love:** every person is welcomed with dignity, clear information, accessibility, and a useful next step.
- **Mercy:** people are not blamed, shamed, or judged for their circumstances; crisis access is direct.
- **Amazing Grace:** a person's past or present circumstances do not remove their right to seek help or begin again.
- **Truth:** source provenance, uncertainty, current availability, eligibility, and partnership status are stated honestly.
- **Human responsibility:** AI can assist discovery and evidence organization; authorized humans remain responsible for review, decisions, publication, and agency actions.

Faith is never an eligibility gate. No resident may be required to pray, worship, attend religious instruction, disclose a belief, join a congregation, or participate in religious activity to receive assistance. Religious activity is voluntary and separate from assistance. Public agencies retain their own legal authority, neutrality obligations, and program rules.

## One experience, connected environments

| Experience | Existing or new entry point | Operating responsibility |
|---|---|---|
| Lighthouse Welcome | site/index.html | Plain-language discovery, location, urgency, resource search, and a clear next step. |
| Hope Desk | site/hope.html and site/community.html | Encouragement alongside practical help; no false promise that hope alone solves material needs. |
| Love in Action | site/community.html and site/churches.html | Community resource submissions, public facility opt-in, unmet-need reporting, and organization service offers. |
| Mercy Pathways | site/care.html and crisis routes | Crisis Watch, service-gap reflection, direct 911/988/211 routes, and human help without registration barriers. |
| Amazing Grace Journeys | site/hope.html, site/apply.html, and Grant Matrix | Guidance, application preparation, and a path forward without shame or religious conditions. |
| Church & Ministry Gateway | site/churches.html | Organization onboarding, public service profile, private status tracking, evidence review, and publication. |
| Beacon Connect | site/lighthouses.html and site/community.html | Source-listed organizations, community submissions, public facilities, and honest status labels. |
| Caregiver Sanctuary | site/caregivers.html | Local-only caregiver planning worksheet and trusted external support routes. No personal data is submitted. |
| Lighthouse Academy | site/academy.html and site/help.html | Open learning paths for residents, caregivers, organizations, reviewers, and agencies. |
| Agency Partner Workspace | site/agency.html | Jurisdiction-scoped organization review, evidence decisions, and agency guidance. |
| Lighthouse Media | site/care.html | Positive news, music, stories of community service, and accessible encouragement. |
| Community Planting | site/care.html and site/churches.html | Qualitative gap reflection, local listening, voluntary organization registration, and verified public service offers. |

These entry points share the existing Cloudflare Pages + Workers + D1 architecture, design system, geography model, source registry, and national Beacon records. They are not separate applications or duplicate registries.

## Implemented in this change

1. Native organization registration and a public reviewed-organization directory merged into the shared dashboard Beacon query and list.
2. Private status lookup using a one-time high-entropy token whose hash alone is stored.
3. Evidence-based review with two distinct reviewers and a separate publisher.
4. Jurisdiction-scoped review queue and an Agency Workspace reviewer console.
5. Append-only review/event audit records and 90-day publication expiry.
6. Public Care experience without aggregate source totals or metric-heavy coverage tiles.
7. Caregiver Sanctuary with a local-only, non-submitted worksheet.
8. Lighthouse Academy learning paths and practical verification exercises.
9. Dashboard navigation, PWA shortcuts, sitemap, and offline shell cache for new entry points.
10. Regression tests for review policy, no-count public UX, and private reviewer console behavior.
11. A source-attributed church and faith-community discovery registry with 42 national/regional source records and state-specific legal-entity corroboration for 50 states, DC, and Puerto Rico.
12. A shared, keyboard-accessible collapsible Lighthouse navigation menu across public modules; dashboard navigation and settings are collapsible, with responsive layouts and service-worker caching.
13. A state- and tradition-filtered discovery browser on the Church & Ministry Gateway. It keeps source-only leads separate from reviewed Beacons and does not imply source completeness, permission for bulk ingestion, or service availability.

## Church and faith-community discovery — scope and trust boundary

The source registry is `site/data/national/sources/church-discovery.json`. It records publisher, source URL, tradition coverage, geographic scope, access mode, known limitations, confidence, and refresh guidance. Every state/jurisdiction record has a source list and a legal-entity corroboration link. The DC BOSS portal and Puerto Rico Department of State registry are included as official jurisdictional references.

No authoritative unified national church register was found. State corporation registries do not enumerate every congregation and do not prove active worship, public worship location, or service delivery. Search-only denominational locators remain links for manual discovery unless the publisher grants explicit written permission for automation and republication. IRS records are incomplete for churches; absence from IRS exemption/filing data is not evidence that a congregation does not exist. OpenStreetMap is a discovery lead with attribution and ODbL obligations, not a verified directory.

The discovery browser may display links and source caveats. It must never create a public Beacon, service claim, partnership, or exact map pin from a search result alone. The organization must opt in, attest to public information, provide evidence, pass the existing independent review and separate-publisher workflow, and publish a source-backed public location before the existing Beacon consumers can treat it as a reviewed record.

## Stories of Hope and Wall of Light — safety gate

A public story wall must not be an unmoderated feed. Stories can contain health, family, financial, child-safety, trauma, or identifying information. The feature remains unlaunched until all of the following are implemented and independently accepted:

- Explicit, granular, revocable publication consent, separate from receiving help.
- Anonymous-by-default submission and removal of contact details, exact addresses, case IDs, medical details, and identifying third-party information.
- A strict ban on stories involving minors unless an approved safeguarding process and guardian permissions are independently established.
- A private moderation queue, two-person review for sensitive content, a separate publisher, audit history, and expiry/reconfirmation.
- User reporting, takedown, appeal, and rapid removal procedures.
- Human crisis escalation rules; no AI-only safety decision or automatic publication.
- No public comments, direct messaging, or user-to-user contact in the initial release.
- No story content used for model training, marketing, fundraising, or partner outreach without separate explicit consent.

The current release does not collect or publish personal stories. Existing positive-news and media content remains editorially controlled.

## Volunteer and public-event expansion

The organization profile supports the VOLUNTEER service category. Individual volunteer sign-up and event registration are not yet a live transaction. They require a separate opt-in workflow with role-based access, age/safeguarding checks where appropriate, accessibility details, cancellation, and data-retention controls. Until those controls are implemented, organizations should publish only their official volunteer/event links and contact channels.

## External church-management adapters

Vendor integrations are optional and organization-controlled. The vendor research snapshot is documented in LIGHTHOUSE-ORGANIZATION-GATEWAY.md. The Gateway does not import membership rolls, giving records, pastoral notes, prayer requests, private messages, attendance histories, minors' records, or resident case data. Only expressly authorized public profiles, service catalogs, public events, and public volunteer opportunities may be considered for adapter scope.

The supplied church-register.com is an experience reference only. Its product/API identity and integration authorization have not been established. No vendor is labeled as an i-CARE partner unless a signed agreement, security review, approved data scope, and partner acceptance test exist.

## Operational gates before production acceptance

- Apply migration 0013 to the intended D1 database after backup and environment confirmation.
- Provision three distinct reviewer/publisher identities and jurisdiction allowlists through encrypted Worker secrets.
- Verify CORS origin, API base URL, rate limiter, D1 binding, and scheduled trigger in the target Cloudflare environment.
- Run all Node, Python, migration, browser, accessibility, and security tests against the exact release commit.
- Verify registration, status lookup, reviewer queue, two-person verification, publisher approval, public publication, source provenance, and 90-day expiry in a non-production D1 database.
- Verify public pages remain useful offline and clearly label live API functions unavailable when disconnected.
- Conduct independent privacy, security, accessibility, and agency acceptance.
- Obtain operator authorization before applying production migrations or deploying the release.

A merged code change is not proof of production migration, live provider data, vendor partnership, or agency certification.
