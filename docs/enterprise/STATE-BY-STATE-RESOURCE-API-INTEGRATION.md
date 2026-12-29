# National State-by-State Resource Directory and API Integration Blueprint

Updated: 2026-12-28

## Purpose and deployment boundary

This package extends the existing Cloudflare Pages + Workers + D1 deployment. It does not introduce another host, a second database, a new queue service, or a paid runtime. Static directory content is versioned in the repository and served through Pages/Worker JSON imports. D1 stores mutable verification and source-sync metadata only.

The national index contains all 50 state agency baselines for housing finance agencies and links each state to authoritative federal master directories for benefits, energy assistance, crisis response, disaster coordination, and health care. Faith-based and secular organizations are discoverable on the same basis. Residents are never required by i-CARE to worship, pray, attend religious instruction, or disclose a religious identity to use public-benefit navigation or request assistance; provider-specific participation requirements must be stated plainly before a referral. The existing national static provider snapshot also publishes source-derived public library, HRSA health-center, HUD public-housing-authority, American Job Center, local workforce-board, ACF CSBG state/territory, NCAP state-association and local Community Action records, plus an Indiana Community Action locator. These are source-dataset matches, not independently confirmed service offers: current availability remains UNKNOWN and eligibility remains NOT_ASSESSED. This is not yet a complete 50-state directory for every benefit, crisis, disaster, food-bank, shelter, legal-aid, or faith-based category.

The public dashboard must continue to avoid aggregate counts and KPI tiles. The API exposes coverage semantics as `ALL_50_STATES`, not a numeric KPI.

## Current implementation

### Static data and schemas

| Artifact | Responsibility |
|---|---|
| `site/data/community/national-state-resource-index.json` | 50 state HFA links, federal master directories, territory navigation, integration gates, program lifecycle status |
| `site/data/community/national-beacon-sources.json` | National and state source-authority registry; no source is treated as a partner |
| `schemas/hsds/national-beacon-sources.schema.json` | Strict validation contract for source authority, provenance, freshness, and non-partnership semantics |
| `site/data/community/indiana-beacon-package.json` | Indiana pilot discovery package |\n| `site/data/community/providers-manifest.json` and `providers-by-state/*.json.gz` | Published national provider snapshot manifest and jurisdiction shards; source lineage and geography caveats travel with each record |
| `scripts/national/build_faith_beacon_index.py` and `site/data/care/beacons-by-state/` | Deterministic jurisdiction-scoped Beacon packages, including explicit empty packages for every territory; empty means no current source listing, never no services |
| `site/data/community/icare-hsds-profile.schema.json` | Existing HSDS-compatible organization/service/location profile |
| `schemas/hsds/national-state-resource-index.schema.json` | Validation contract for the national state index |
| `cloudflare/migrations/0011_national_beacon_ecosystem.sql` | Human verification and consented referral workflow |
| `cloudflare/migrations/0012_national_resource_source_sync.sql` | Source authorization/sync state and append-only sync audit |
| `cloudflare/src/beacon-ecosystem.mjs` | Worker routes and workflow enforcement |

### Worker routes

| Route | Contract |
|---|---|
| `GET /api/beacons/sources` | Source authority registry |
| `GET /api/beacons/states` | National state index and territory navigation |
| `GET /api/beacons/states?code=IN` | One state record, or a territory record for a territory code |
| `GET /api/beacons/integrations` | Adapter status and authorization gates |
| `GET /api/beacons/program-status` | Active/ended program lifecycle metadata |
| `GET /api/beacons/sync-status` | D1-backed safe sync metadata; returns 503 until migration 0012 is applied |
| `GET /api/beacons/resources?state=XX` | State/territory navigation for every supported jurisdiction; Indiana returns the richer pilot package |\n| `GET /api/beacons/resources?state=XX&zip=#####` | Delegates to the national ZIP-based provider search; same provider contract as `/api/community/providers` |
| `POST /api/beacons/verifications` | Admin-only creation of a verification case for an already-submitted candidate; not a public submission endpoint |
| `POST /api/beacons/verifications/{uuid}/events` | Append a verification decision with evidence |
| `POST /api/beacons/referrals` | Create a consented metadata-only referral intent; no partner transmission |
| `POST /api/beacons/referrals/{uuid}/withdraw` | Resident-controlled withdrawal using the one-time token |
| `POST /api/beacons/referrals/{uuid}/events` | Partner event only when the partner identity is configured and authorized |

## Canonical data model: HSDS

Use Open Referral HSDS 3.3.1 as the canonical interchange model and the published i-CARE profile at `/data/community/icare-hsds-profile.schema.json` for organizations, services, locations, contacts, accessibility, schedules, and taxonomy. Preserve upstream identifiers and source provenance; do not make local internal IDs the only durable identifier.

- Official specification: [Open Referral HSDS 3.3.1](https://docs.openreferral.org/en/v3.3.1/hsds/)
- API reference: [HSDS API Reference](https://docs.openreferral.org/en/v3.3.1/hsds/api_reference.html)
- Canonical specification repository: [OpenReferral/specification](https://github.com/openreferral/specification/tree/3.3.1)
- License: [CC BY-SA 4.0](https://docs.openreferral.org/en/v3.3.1/about/license.html)

The HSDS API reference describes required `/services` access, pagination, search, taxonomy filtering, organization filtering, `modified_after`, and minimal delta responses. The legacy standalone HSDA repository must not be treated as the current schema source.

### Required normalized record provenance

Every imported organization, service, and location must retain:

- `source_id`, `source_record_id`, `source_url`, and `source_updated_at`
- `retrieved_at`, `content_sha256`, and `schema_version`
- `jurisdiction_code`, geographic scope, and explicit county/municipality coverage where known
- `verification_state`, `verified_at`, `verification_expires_at`, and reviewer evidence reference
- `partner_state` (default `NOT_PARTNERED`)
- `service_availability` (default `NOT_ASSERTED`)
- `publication_state` (default `DISCOVERY_ONLY` until approval)
- `program_status` and `program_year` where applicable

Do not turn a source directory listing into a provider confirmation. Do not turn a verified organization identity into a guarantee that a specific service is accepting applications or has capacity.

## National source authority registry and adapter plan

The national index records these primary sources. Public directories are link-out sources unless the authority documents a usable API and access is approved.

| Source | Intended role | Current integration posture |
|---|---|---|
| [USA.gov State Social Services](https://www.usa.gov/state-social-services) | State benefit agency navigation | Public directory; scheduled human review |
| [ACF LIHEAP State/Territory directory](https://www.acf.hhs.gov/ocs/map/liheap-map-state-and-territory-contact-listing) | Official LIHEAP grantee and contact navigation | Public directory; do not infer application windows |
| [USDA SNAP State Directory](https://www.fns.usda.gov/snap/state-directory) | SNAP state application/navigation | Public directory |
| [USDA WIC State Agency directory](https://www.fns.usda.gov/wic/state-agency) | WIC state agency navigation | Public directory |
| [Medicaid/CHIP state contacts](https://www.medicaid.gov/about-us/where-can-people-get-help-medicaid-chip) | State enrollment and eligibility contacts | Public directory; state agencies determine eligibility |
| [ACF TANF](https://www.acf.hhs.gov/ofa/programs/temporary-assistance-families) | State TANF program navigation | Public directory |
| [NCSHA HFA directory](https://www.ncsha.org/housing-help/) | State housing finance agencies | Public directory; NCSHA does not administer aid |
| [988 centers by state/territory](https://988lifeline.org/learn/our-crisis-centers/crisis-centers-by-state-and-u-s-territory/) | Local crisis-center directory | Public directory; 988 remains the urgent national entry point |
| [National VOAD chapters](https://www.nvoad.org/state-territory-voad/) | Disaster coordination and chapter discovery | Public directory; connect through local COADs |
| [HRSA Find a Health Center](https://findahealthcenter.hrsa.gov/) | Federally funded health center locator | Official locator; no public REST API documented in the reviewed locator material |
| [211 National Data Platform](https://apiportal.211.org/) | Broad local human-services directory | V2 preview; third-party subscriptions require written authorization from the applicable 211 center and are limited to 211 centers/designated service partners; no i-CARE credential is assumed |
| [SAMHSA FindTreatment.gov](https://findtreatment.gov/) | Behavioral health and SUD treatment facility data | API access request must include external server IPs, intended use, request frequency and technical contacts; approval is not assumed |
| [CareerOneStop State Resources API](https://api.careeronestop.org/api-explorer/home/index/Stateresources_GetStateResources) | Employment, training, unemployment, veterans, reentry | Bearer API token required; no token is provisioned in the repository |
| [Feeding America food bank locator](https://www.feedingamerica.org/find-your-local-foodbank) | Food bank discovery | Public locator; local agency capacity not asserted |
| [Community Action Partnership locator](https://communityactionpartnership.com/find-a-cap/) | CAA discovery for energy, weatherization, and crisis support | Public locator |
| [HUD Find Shelter](https://www.hud.gov/findshelter) | Emergency shelter and CoC navigation | Public locator |

| [CarePortal](https://careportal.org/) | Child and family needs through authorized child-serving agencies and local church response networks | Agency/church network onboarding required; not an i-CARE partner |
| [Catholic Charities USA](https://www.catholiccharitiesusa.org/about-us/find-a-local-agency/) | Local agency locator for food, housing, disaster, and other services | Public locator; local agency confirms eligibility and capacity |
| [The Salvation Army](https://www.salvationarmyusa.org/location-finder/) | Local service and location finder | Public locator; local service confirmation required |
| [Society of St. Vincent de Paul USA](https://ssvpusa.org/) | Local conference and council navigation for material and emergency aid | National council does not provide direct local assistance |
| [Lutheran Services in America](https://lutheranservices.org/our-network/) | Member organization directory and state service mapping | Public network directory; individual member availability must be confirmed |
| [Convoy of Hope](https://convoyofhope.org/initiatives/disaster-relief/) | Disaster response and volunteer mobilization | Public program information; deployment is event- and geography-dependent |
| [Samaritan's Purse U.S. Disaster Relief](https://www.samaritanspurse.org/disaster/about-u-s-disaster-relief/) | Disaster recovery, volunteer and rebuild programs | Public program information; no standing local capacity inferred |
| [American Red Cross Disaster Relief](https://www.redcross.org/about-us/our-work/disaster-relief.html) | Shelter, feeding, and disaster assistance navigation | Public help and shelter navigation |
| [National Domestic Violence Hotline](https://www.thehotline.org/get-help/) | Confidential crisis support and local provider directory | Direct hotline is distinct from an ordinary referral queue |
| [ACL Eldercare Locator](https://eldercare.acl.gov/) | Area Agencies on Aging and caregiver support navigation | Official public locator |
| [National Immigration Legal Services Directory](https://www.immigrationadvocates.org/nonprofit/legaldirectory/) | State/county immigration legal services discovery | Public directory; representation and intake must be confirmed |
| [National Foundation for Credit Counseling](https://www.nfcc.org/) | Credit and debt counseling navigation | Public counselor locator; service terms vary by member |
| [Findhelp](https://www.findhelp.org/) | Consumer resource search and enterprise referral ecosystem | Link-out by default; enterprise closed-loop features require contract |
| [Unite Us](https://uniteus.com/) | Enterprise social-care coordination and outcomes | Disabled pending network agreement and partner onboarding |
| [MealConnect](https://mealconnect.org/) | Food rescue and food-bank matching | Link-out pending organization onboarding |
| [TechSoup](https://www.techsoup.org/) | Nonprofit software, cybersecurity, and capacity resources | Eligibility verification required; not a resident assistance program |

### Adapter contracts

#### HSDS feed adapter

1. Require an explicitly registered HTTPS feed base URL and source owner.
2. Read the source's supported HSDS API version and license.
3. Request a minimal `/services?modified_after=<last_success>` delta when supported.
4. Fetch full records only for changed service IDs and their linked organizations/locations.
5. Validate each object against the HSDS profile and the local provenance schema.
6. Reject unsupported schema versions, malformed URLs, unscoped geography, duplicate source IDs, and stale source timestamps.
7. Write a versioned static artifact to the repository/Pages release path after human review.
8. Update D1 cursor/checksum metadata only after the artifact is published.

Do not assume that a source implements every optional HSDS API parameter. Negotiate its supported endpoint and pagination behavior during onboarding.

#### 211 National Data Platform

- Use the official developer portal's Search API for user-driven search, Query API for related organizations/services/locations, and Export API only for approved bulk synchronization.
- The V2 API is documented as preview. The portal states that access is controlled by authorization keys and permissions from 211 data stewards.
- Keep the adapter in `AWAITING_AUTHORIZATION` until a 211 steward grants permission and provides the API contract/key. Do not scrape around the authorization boundary.
- Preserve the source's own update identifiers. Use an incremental export only where the granted API actually supports the relevant cursor/filter semantics.
- Do not publish the vendor/network's coverage claims as platform coverage guarantees.

#### SAMHSA FindTreatment.gov

- Obtain the official third-party access approval and register approved outbound Worker egress IP addresses before enabling the adapter.
- Store credentials only as Cloudflare Worker secrets, never in source files, D1, static JSON, logs, or browser code.
- Follow the approved API's rate and field-use terms. No live facility sync is claimed before approval.

#### CareerOneStop

- Use the documented `GET /v1/stateresources/{userId}/{state}/{audience}/{startRecord}/{limitRecord}` contract.
- Send the approved bearer token from a Worker secret.
- Restrict state values to the two-letter USPS codes and audience values to the documented API enum.
- Use bounded page sizes, retry with exponential backoff on transient 429/5xx responses, and persist only source cursor/checksum metadata in D1.
- Normalize returned resources into HSDS organization/service/location records only when the upstream response supports those fields; otherwise preserve an explicit source-specific extension.

#### HRSA and federal state directories

Use the official locator/directories as link-out navigation unless HRSA or the relevant federal agency publishes a documented API/feed and terms permitting redistribution. Never invent endpoints based on the locator's browser requests.

## 50-state directory semantics

The national index includes a state HFA link for each state. For SNAP, Medicaid/CHIP, TANF, WIC, LIHEAP, 988, VOAD, HRSA, and 211, each state points to the authoritative national directory or locator. That is intentionally more honest than duplicating a partial list of state-specific phone numbers and representing it as a complete national directory.

The following fields remain incomplete and must be populated only from authoritative state or network sources with explicit provenance:

- State-specific SNAP, Medicaid/CHIP, TANF, and WIC application contacts beyond the national official directories
- LIHEAP state program intake URLs, local intake agencies, program years, opening/closing dates, and current emergency rules
- State-by-state 988 center records, service areas, languages, accessibility, and escalation procedures (the Indiana pilot includes its listed centers)
- State VOAD chapter contacts, active status, and local COAD connections
- State and local food-bank, shelter, legal-aid, and faith-based provider records and service-area coverage
- Local operating hours, current intake, capacity, eligibility requirements, and waitlist status

The published national provider snapshot covers only its documented source families. It does not fill the benefit-program, crisis-center, VOAD, or local nonprofit gaps above by inference. The provider snapshot also includes separate shards for the Freely Associated States of Micronesia (FM), the Marshall Islands (MH), and Palau (PW). These are not U.S. states or territories; they are included as additional provider-search geographies only and are not misclassified in the U.S. jurisdiction index. Use `/api/community/providers?zip={ZIP}&state={STATE}` directly for FM, MH, and PW; `/api/beacons/resources?state=XX` intentionally remains limited to U.S. states, DC, and the five territories in the jurisdiction index.

All 50 state routes now expose their HFA and official benefits, LIHEAP, SNAP, WIC, Medicaid/CHIP, TANF, 988, VOAD, and HRSA master-directory links as appropriate. The six territory routes expose their applicable benefits, LIHEAP, and housing directory navigation. The state and territory index also retains the supplied state-specific LIHEAP URL/phone candidates in `liheap_program`. All supplied candidates are `USER_SUPPLIED_CANDIDATE`, `DISCOVERY_ONLY`, and `REVALIDATION_REQUIRED`; HTTP links are not promoted until TLS redirects are checked, and phone numbers are not treated as verified. The official ACF LIHEAP master directory remains the safe fallback. The Beacon package builder also writes jurisdiction-scoped files for all 50 states, DC, and the five territories represented by the canonical Beacon package set (AS, GU, MP, PR, VI); empty packages are explicit source-coverage gaps, not claims that a jurisdiction has no services. These are official link-out records, not locally harvested service providers. For local provider search, use `GET /api/beacons/resources?state=AL&zip=47620` (or the equivalent state/ZIP) to delegate directly to the existing `GET /api/community/providers?zip={ZIP}&state={STATE}` provider engine. The response is the same provider-search contract used by the Community Assistance Network; it loads published national provider shards by ZIP geography and nearby state shards. Results retain `UNKNOWN` availability and `NOT_ASSESSED` eligibility unless an unexpired human service-status verification is present. The Indiana pilot package remains richer and includes its existing FSSA, Indiana 211, IHCDA LIHEAP, township navigation, and discovery-only provider candidates. The package now also includes official Indiana WIC contact navigation, the Indiana 988 entry point and its three state-listed answering providers, Indiana VOAD chapter navigation, and the Indiana HFA reference. The Indiana WIC contact page publishes 1-800-522-0874; Indiana 988 confirms that 988 is reachable statewide 24/7 and identifies Crisis Center, Inc., A Better Way, Inc., and Mental Health America of Indiana as the state's 988 answering providers. Indiana DHS identifies Indiana VOAD as the state affiliate of National VOAD. These relationships are not partnerships with i-CARE GODFirst USA, and local provider capacity is not inferred. See [Indiana WIC](https://www.in.gov/health/wic/contact-us/), [Indiana 988](https://988indiana.org/faqs/), and [Indiana VOAD](https://www.in.gov/dhs/emergency-management-and-preparedness/eoc-operations/state-agenciesvoluntary-organizations).

## Program lifecycle controls

The current index classifies SNAP, WIC, Medicaid/CHIP, TANF, LIHEAP, Lifeline, and 988 as active navigation pathways. It explicitly marks these terminated federal programs as not publishable as active:

- Affordable Connectivity Program (ACP): ended June 1, 2024; point users to Lifeline or provider low-cost plans.
- Low Income Household Water Assistance Program (LIHWAP): federal funding closed; point users to local utilities, 211, and Community Action Agencies.
- Treasury Emergency Rental Assistance 2 (ERA2): final federal period ended September 30, 2025; point users to state HFAs, HUD housing counseling, 211, and locally funded aid.

Program lifecycle data must include status, effective/ended dates when authoritative, source ID, and replacement navigation. A sunsetted federal program must not reappear as an active program because a third-party page still lists it.

## D1 source-sync migration and operational controls

Migration `0012_national_resource_source_sync.sql` adds:

- `beacon_source_sync_state`: source mode, authorization state, timestamps, cursor/ETag/checksum, artifact path, and review due date.
- `beacon_source_sync_events`: append-only audit of source sync and publication events.
- Idempotent initial rows for the national master sources.

D1 intentionally does not store the full provider directory or resident case details. The source payload is validated and published as a versioned static artifact; D1 stores only operational metadata. Never store credentials in D1.

## Verification and publication workflow

1. **Discovered:** candidate record from a named source; hidden from trusted/public provider listings.
2. **Source authority recorded:** confirm the source owner and source record URL.
3. **Provider identity confirmed:** independently confirm organization identity through its official domain or authoritative registry.
4. **Service details verified:** confirm service, eligibility text, geography, intake method, accessibility, and update date.
5. **Independent review:** a second reviewer validates evidence; submitter cannot review their own record.
6. **Publisher approval:** a separate publisher approves public listing.
7. **Published:** record is human-verified and receives an expiry/reverification date.
8. **Needs confirmation / retired:** stale, inaccessible, or contradicted records are removed from trusted listings until reverified.

No AI model may decide eligibility, certify provider capacity, or approve a Beacon. AI may assist with extraction, translation, duplicate detection, and source comparison; a human reviewer must verify every publication decision.

## Referral safety contract

- Referral intent requires explicit, timestamped consent.
- The current endpoint stores only resource/service identifiers, jurisdiction, need category, consent scope, token hash, and timestamps. Public resident submissions continue through the existing moderated community-submission workflow; the Beacon verification case-creation endpoint is restricted to a configured administrator.
- It does not accept resident identity, contact details, health data, free-text narratives, or case notes.
- Default handoff is resident-directed contact; the Worker does not transmit data to a provider.
- Partner event ingestion remains disabled until a named partner is contractually authorized and its authenticated endpoint and data-sharing terms are approved.
- Residents can withdraw using the one-time token; only the token hash is stored.
- Crisis support is never queued as an ordinary referral. Direct users to 911 for immediate life-threatening emergencies and 988 for urgent mental-health crisis support.

## Refresh and reliability policy

- 988 and time-sensitive crisis directories: monthly review at minimum; stale records must show a confirmation-needed status.
- Benefits and LIHEAP: quarterly baseline review plus program-year and official agency change review.
- State HFAs, VOAD, food banks, CAAs, and legal networks: quarterly baseline review and on reported change.
- API sources: use source-supported delta sync and bounded rate limits only after authorization.
- Always retain last-known-good static artifacts if a source is unavailable. Never replace them with empty or partial responses.
- A failed sync must not delete valid published data.
- All updates must pass schema validation, deduplication, source-provenance checks, sunset-program filtering, accessibility checks, and human publication review.

## Deployment sequence

1. Review the static index and schema changes in the GitHub main branch.
2. Run `cd cloudflare && npm ci && npm run check && npm test && npm run deploy:dry-run` in the repository's configured environment.
3. Apply D1 migration 0012 to the existing `GRANTS_DB` after the migration review.
4. Confirm `GET /api/beacons/states`, `GET /api/beacons/integrations`, and `GET /api/beacons/program-status`.
5. Confirm `GET /api/beacons/sync-status` returns source rows after migration.
6. Keep all external API adapters disabled until the corresponding source owner grants authorization and credentials are stored as Worker secrets.
7. Do not deploy or advertise active partnerships until signed agreements, authenticated endpoints, operational response times, and data-sharing terms are independently confirmed.

## Evidence and source references

- [Open Referral HSDS API Reference](https://docs.openreferral.org/en/v3.3.1/hsds/api_reference.html)
- [Open Referral license](https://docs.openreferral.org/en/v3.3.1/about/license.html)
- [211 National Data Platform developer portal](https://apiportal.211.org/)
- [211 API portal access and authorization](https://register.211.org/Home/LogIntoApiPortal)
- [CareerOneStop State Resources API](https://api.careeronestop.org/api-explorer/home/index/Stateresources_GetStateResources)
- [NCSHA State HFA directory](https://www.ncsha.org/housing-help/)
- [988 crisis centers by state and territory](https://988lifeline.org/learn/our-crisis-centers/crisis-centers-by-state-and-u-s-territory/)
- [National VOAD state/territory directory](https://www.nvoad.org/state-territory-voad/)
- [USA.gov State Social Services](https://www.usa.gov/state-social-services)
- [Medicaid and CHIP state contacts](https://www.medicaid.gov/about-us/where-can-people-get-help-medicaid-chip)
- [HRSA Find a Health Center](https://findahealthcenter.hrsa.gov/)
- [ACF LIHEAP State/Territory Contact Listing](https://www.acf.hhs.gov/ocs/map/liheap-map-state-and-territory-contact-listing)
