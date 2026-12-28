# National Service-Delivery Architecture

## Product contract

The resident journey is:

ZIP code → geographic resolution → nearby organizations → service pathways → official contact/referral → verified service status.

The platform is a routing and referral layer. It does not determine eligibility, reserve a shelter bed, promise an appointment, or represent a provider as open unless an authoritative source or direct provider confirmation supports that exact claim.

## Current implementation boundary

The published provider snapshot contains public organizations and locations from IMLS, HRSA, HUD PHA, CareerOneStop, Indiana Community Action, NASCSP directory links, and the ACF CSBG state/territory contact table. The API returns source provenance, geography, public contact channels, service-routing taxonomy, and an explicit availability state.

The ACF contact table is versioned in `data/community/acf-csbg-state-territory-contacts.json` (56 jurisdiction records, retrieved 2026-12-26). The public ACF page returned HTTP 202 to the scheduled GitHub runner, so this artifact is refreshed through a reviewed extraction rather than falsely represented as an automated live feed. Its source retrieval date is not a contact-confirmation date. The national snapshot builder validates its schema, provenance, jurisdiction uniqueness and UNKNOWN availability before publication.

The service tags on IMLS, HRSA, workforce, and housing records currently include category-based routing suggestions. They are not a facility-specific service menu unless a source field explicitly supports that claim. The API marks these as `CATEGORY_BASED_ROUTING` and `confirmed: false`. State CSBG records are statewide escalation contacts, not local direct-service providers.

## 1. ZIP and jurisdiction resolution

1. Preserve ZIP codes as five-character strings, including leading zeros.
2. The preferred postal-geography source is the quarterly HUD–USPS ZIP-to-county/tract crosswalk. HUD derives it from USPS vacancy/address data and publishes residential, business, other and total address ratios. Access to the download/API requires a HUD USER account and API token. This token is not configured in the repository, so the current production pipeline does not claim to ingest that source yet.
3. Current production fallback: Census 2026 ZCTA centroids joined to the Census 2020 ZCTA-to-county relationship file. This is explicitly approximate: a ZCTA is a statistical geography, not a USPS delivery boundary. The pipeline retains all county candidates and land-overlap ratios, with the largest-overlap county shown only as a display default. Do not treat this as residential-address weighting, an exact USPS ZIP boundary, or a legal service-jurisdiction determination.
4. Preserve every candidate county when a ZIP crosses county boundaries. The current Census fallback publishes each county's land-overlap share and uses the largest overlap only as the primary display county. It does not claim residential-address weighting or a resident's legal service jurisdiction.
5. Resolve the state, DC, Puerto Rico, or territory from authoritative crosswalk fields. If no defensible geography is available, return an explicit unresolved state and direct official referral links instead of guessing.
6. Ask for county/municipality only when a provider's service boundary cannot be resolved from the ZIP. Do not require a street address for ordinary discovery.

Reference methods:
- HUD–USPS ZIP crosswalk: https://www.huduser.gov/portal/datasets/usps_crosswalk.html
- HUD crosswalk API: https://www.huduser.gov/portal/dataset/uspszip-api.html
- Census ZCTA definitions: https://www.census.gov/programs-surveys/geography/guidance/geo-areas/zctas.html
- Census Geocoder: https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html

## 2. Provider and service model

Normalize source feeds into these related concepts rather than treating an organization row as a service:

- **Organization:** stable organization identity and official source provenance.
- **Service location:** physical intake location, public phone, official URL, hours, accessibility and language metadata.
- **Service offering:** a named service at a specific location, with its own source, evidence, eligibility owner and referral channel.
- **Service area:** explicit county, municipality, CoC, state/territory, tribal jurisdiction or source-defined polygon. A provider's mailing address is not its catchment.
- **Referral channel:** phone, official intake URL, email, coordinated-entry access point, appointment line, or authorized warm-transfer endpoint.
- **Status observation:** time-stamped evidence about whether a particular service is accepting new referrals, its waitlist/appointment status, and the time the evidence expires.
- **Source observation:** source URL, dataset/version, retrieved time, publisher update date if known, parser version, record ID, and transformation history.

Use stable provider and service IDs across source refreshes. Preserve raw source fields for audit. Deduplicate organizations separately from physical locations; a single agency may have several offices and each may provide different services.

## 3. Service and referral status contract

The public API must not collapse these separate questions:

| Dimension | Allowed states | Evidence required |
|---|---|---|
| Source listing | `SOURCE_LISTED`, `SOURCE_STALE`, `SOURCE_REMOVED` | Source row, version and retrieval date |
| Contact | `PUBLISHED_NOT_CONFIRMED`, `CONTACT_CONFIRMED`, `NO_CONTACT_PUBLISHED` | Source-published phone/email/URL or direct confirmation record |
| Service | `CATEGORY_BASED_ROUTING`, `SERVICE_CONFIRMED`, `SERVICE_NOT_OFFERED`, `UNKNOWN` | Explicit service field or provider confirmation for that location |
| Intake | `OPEN`, `WAITLIST`, `PAUSED`, `CLOSED`, `UNKNOWN` | Current provider feed or dated human confirmation |
| Appointment/capacity | `AVAILABLE`, `LIMITED`, `FULL`, `UNKNOWN` | Provider-controlled live source or direct confirmation |
| Eligibility | `NOT_ASSESSED`, `PROVIDER_DECISION_REQUIRED`, `OFFICIAL_RESULT_RECORDED` | Administering agency or provider only; never inferred by i-CARE |

Every positive availability state needs `verified_at`, `valid_until`, `verification_method`, `verification_source`, and reviewer/partner identity. A status expires automatically to `UNKNOWN` when its validity window ends. A working website, active federal award, active facility record, or phone that rings does not prove the service is accepting people.

Current implementation deliberately returns availability `UNKNOWN` and eligibility `NOT_ASSESSED` unless future authorized status observations are integrated. Do not change this default to make the directory appear more complete.

## 4. Search ranking and referral flow

Rank in this order:
1. Exact source-defined service-area match.
2. County/municipality or CoC boundary match.
3. Exact ZIP location match.
4. Straight-line proximity from an explicitly approximate centroid.

Do not use nearest-office distance as a substitute for service-area eligibility. State CSBG contacts are returned as statewide fallback referrals when a ZIP resolves to that state/territory. They should be visually identified as escalation contacts, not as local service offices.

Each result should provide:
- Why it matched the ZIP and whether distance is approximate.
- Which service pathways are confirmed versus category-based suggestions.
- Official phone, email, or intake link from the source.
- A short call script or next-step instruction (ask about service area, intake hours, current openings, documents, language/accessibility and eligibility).
- Current availability state and last verification date, with an explicit warning when unknown.
- A way to report incorrect contact/service-area data without entering beneficiary details.

Warm transfers and referral completion tracking require explicit user consent. Until a partner integration exists, link or click-to-call the provider; do not claim that an application, referral, or appointment was submitted.

## 5. Priority authoritative service sources

| Need | Primary source / integration | What it can establish | What it cannot establish by itself |
|---|---|---|---|
| Community Action / CSBG | ACF state and territory grantee contacts: https://acf.gov/ocs/data/map/csbg-map-state-and-territory-grantee-contact-information | Responsible state/territory CSBG network office and published contact | Which local agency has open client intake today |
| Local community referrals | 211 National Data Platform: https://apiportal.211.org/ | Taxonomy-based services, organizations, locations and contacts through an authorized data agreement | National completeness; live capacity unless the local contributor reports it |
| LIHEAP | ACF state/territory contacts: https://acf.gov/ocs/data/map/liheap-map-state-and-territory-contact-listing and tribal contacts: https://acf.gov/ocs/data/map/liheap-map-tribal-contact-listing | Responsible program administrators and official referral routes | Current local funds, season, appointments or crisis intake |
| Homelessness | HUD CoC GIS: https://www.hudexchange.info/programs/coc/gis-tools and HUD regional contacts: https://www.hudexchange.info/programs/coc/hud-regional-teams | CoC geography, code and network contact | Shelter vacancies or confidential shelter locations; ask local coordinated entry |
| SNAP | USDA state directory: https://www.fns.usda.gov/snap/state-directory | Official state application, local-office and help-line routes | Individual eligibility or case status; Puerto Rico, American Samoa and CNMI use NAP rather than SNAP |
| WIC | USDA WIC contacts: https://www.fns.usda.gov/fns-contacts?f%5B0%5D=fns_contact_related_programs%3A32 | State/territory/tribal agency and clinic-locator route | Appointment availability without clinic confirmation |
| Medicaid/CHIP | CMS help directory: https://www.medicaid.gov/about-us/where-can-people-get-help-medicaid-chip | State/territory enrollment agency and official help route | Provider network participation or new-patient capacity; use the relevant plan's provider directory |
| Community health | HRSA downloads: https://data.hrsa.gov/data/download?titleFilter=Health%20Center and locator: https://findahealthcenter.hrsa.gov/ | National health-center sites and published site attributes; public data refresh daily | Current appointment slots, new-patient acceptance or all services at every site |
| Workforce | CareerOneStop AJC download: https://www.careeronestop.org/Developers/Data/comprehensive-and-affiliate-american-job-centers.aspx and APIs: https://www.careeronestop.org/Developers/WebAPI/AmericanJobCentersList/list-ajcs-by-location.aspx | AJC locations, contacts and source-listed center types | Current walk-in capacity or training enrollment; source download is the fallback if new API registrations are paused |
| Behavioral health | SAMHSA FindTreatment.gov: https://findtreatment.gov/ and API request: https://www.findtreatment.gov/api-request-form | Facility locations, reported treatment/service codes and public contact | Current openings, payment acceptance or intake capacity; verify with facility |
| Libraries/digital access | IMLS Public Libraries Survey: https://www.imls.gov/research-evaluation/surveys/public-libraries-survey-pls | Outlet locations and annual service/hours fields | Current computers, Wi-Fi, hours, accessibility or device availability; verify with branch |
| Housing authorities | HUD PHA contacts: https://www.hud.gov/contactus/public-housing-contacts/ | Public housing authority contact | Whether voucher/public housing waitlists are open |
| Disaster response | FEMA DRC map: https://gis.fema.gov/arcgis/rest/services/FEMA/DRC/MapServer and DRC locator: https://egateway.fema.gov/ESF6/DRCLocator | DRC location and reported operating status | Individual disaster eligibility or case status |
| Social Security | SSA field office data: https://www.ssa.gov/data/FO-RS-Address-Open-Close-Time-App-Devs.html | Office location, phone and public status dataset | Benefit eligibility or claim status |
| Tribal services | BIA directory: https://catalog.data.gov/dataset/tribal-leaders-directory and IHS locator: https://www.ihs.gov/findhealthcare/ | Tribal government/health-system contacts and official facility routes | Tribal membership, program catchment, or eligibility; respect tribal data governance |

Source cadence is not interchangeable. HRSA publishes daily data; FEMA DRC operating layers are updated hourly; FEMA disaster declarations are updated more frequently but are not intake status; CareerOneStop reports semiannual survey updates; SAMHSA combines annual survey data with provider updates; IMLS PLS is annual. 211 data freshness varies by local contributor and contract. ACF CSBG contact-page retrieval date is not a service-status date. Store each publisher's stated cadence separately from i-CARE's polling schedule.

For 211, obtain an authorized production data agreement and document redistribution, caching, attribution, local contributor rights, refresh expectations and deletion rules. The public API portal describes v2 as preview; do not scrape or bulk-republish data outside its terms.


### National Community Action routing and faith/community beacon mapping

The national Community Action pathway now layers three distinct referral levels: the official ACF state/territory CSBG grantee contact, the National Association for State Community Services Programs (NASCSP) state-directory link, and the National Community Action Partnership (NCAP) state-association contact listing. The NCAP PDF is ingested as statewide network referral metadata only; it is not treated as a local Community Action Agency or a direct-service site. The NCAP Find Your CAA locator and NASCSP national provider map remain the official next steps for residents to identify their local member agency. Local agency records are only promoted into ZIP-distance matching when an authoritative state/agency source supplies a verifiable service area or address.

The faith/community beacon index aggregates existing state-package and positive-beacon records. It does not scrape church membership rolls, infer religion, or infer services. Church and faith-community markers are shown at state-centroid level until an official street address is available and verified. The map popup states that the marker is a state-level index, not a physical church pin. All faith and community sources use the same evidence and ranking rules; assistance never depends on religious participation.

References: https://communityactionpartnership.com/find-a-cap/ ; https://communityactionpartnership.com/wp-content/uploads/2026/11/State-Associations-Listing_112426.pdf ; https://nascsp.org/about/state-contacts/ ; https://www.nvoad.org/our-members/ .

### Authorized 211 resource integration

The 211 National Data Platform documents Search, Query and Export APIs over contributed resource records. Its resource model is aligned with Open Referral concepts and can expose services, organizations, locations and contacts. API access is permissioned: data access keys are provisioned with authorization from participating 211 organizations. The NDP describes its V2 APIs as preview; therefore this platform must not assume universal API access, scrape restricted contributor data, or redistribute records without written authorization. Production onboarding requires (a) participating 211 organization approval, (b) API key and allowed data scope, (c) contributor-specific terms and attribution, (d) refresh/deletion obligations, (e) service-area and language/accessibility fields, and (f) direct status verification expectations. Until those gates are met, the public 211.org locator remains the safe national referral path and the platform labels its records as source-only.

References: https://apiportal.211.org/ ; https://register.211.org/Home/LogIntoApiPortal ; https://register.211.org/Home/IntegrationsOverview .

### SAMHSA behavioral-health source access

SAMHSA publishes national treatment-facility directories as XLSX/PDF, based on annual N-SUMHSS survey collection. The 2025 directories were published March 6, 2026 from 2024 collection data; the directory publisher explicitly advises users to verify details because services may change. FindTreatment.gov's API developer guide is for approved users and API access is requested through its registration process. The public directory/locator is the immediate referral path; do not treat annual survey rows as current openings, intake status or a live appointment feed. If API access is approved, ingest only permitted fields, preserve facility service codes, use current location coordinates, and keep availability UNKNOWN until a dated facility-level status is confirmed.

References: https://www.samhsa.gov/data/report/2025-national-directory-mental-health-treatment-facilit ; https://www.samhsa.gov/data/report/2025-national-directory-drug-and-alcohol-use-treatment ; https://www.findtreatment.gov/faqs ; https://findtreatment.gov/assets/FindTreatment-Developer-Guide.pdf .


## Faith and community Beacon safeguards

The GODFirst mission is expressed through service with love, grace, mercy, dignity and respect. Faith-based participation is welcome, but spiritual participation is never a condition of receiving assistance.

- **Voluntary faith participation:** prayer, worship, pastoral care, scripture, and other explicitly religious activities must be separately identified and voluntary. A resident may decline without losing access to a public service or referral.
- **No religious test:** do not rank, exclude, delay, or condition assistance based on religion, belief, nonbelief, religious practice, church membership, or willingness to participate in worship.
- **Public-funding separation:** organizations receiving direct federal assistance must follow the applicable agency rules for religious activities and beneficiary protections. Do not attribute federally funded service delivery to worship, proselytizing, or religious instruction.
- **Map integrity:** an exact Beacon pin requires a public street address and source-published coordinates. A PO Box or coordinates without a physical street address never becomes a facility pin. Other records remain state-centroid summaries and are labeled as such.
- **Status integrity:** an organization listing or source verification is not proof that a specific service is offered, that intake is open, or that a resident qualifies. Availability remains `UNKNOWN`; eligibility remains `NOT_ASSESSED` until the responsible provider or administering agency confirms it.
- **Public submission:** the Beacon issue form collects only public organization/location/service facts. Never request beneficiary names, diagnoses, immigration details, financial documents, or private case narratives.

Primary legal references include [45 CFR Part 87](https://www.ecfr.gov/current/title-45/part-87), [6 CFR Part 19](https://www.ecfr.gov/current/title-6/part-19), and [28 CFR Part 38](https://www.ecfr.gov/current/title-28/part-38). Applicable rules vary by administering agency and funding stream; the platform should link the controlling notice and agency guidance rather than apply one regulation indiscriminately.

### Nationwide Community Action Agency ingestion

The weekly provider refresh queries the National Community Action Partnership's public [Find a CAP locator](https://communityactionpartnership.com/find-a-cap/) through its public WordPress REST roster and read-only store-search endpoint. The roster's published total is checked against deduplicated locator record IDs. A deterministic overlapping geographic grid spans the lower 48 states, Alaska, Hawaii, Puerto Rico, the U.S. Virgin Islands, Guam, the Northern Mariana Islands and American Samoa. The source currently exposes a bounded nearby-results endpoint, not a bulk export; the pipeline therefore records its observed coverage ratio and publishes `OBSERVED` only at 95% or better, otherwise `PARTIAL`. It refuses to publish when less than half of the source roster is discoverable.

NCAP directory coordinates are retained as source coordinates. A locator entry is evidence that NCAP lists an organization or office; it does not establish that the office serves the searched ZIP, that a particular program is offered, or that intake is open. The platform publishes the official source record link and any listed public contact fields, while leaving availability `UNKNOWN` and eligibility `NOT_ASSESSED`. State CSBG contacts and statewide Community Action associations remain the fallback routing path when a nearby local record is absent.

### Versioned service-search contract

The public Cloudflare Worker and the FastAPI/PostGIS backend share the `icare.community_providers.v1` response contract. The machine-readable schema is `schemas/community-providers.v1.schema.json`. Both APIs return the resolved Census ZCTA geography, source freshness, dataset counts, ranked provider matches, official referral links, explicit service-offering evidence, and the same `UNKNOWN` availability / `NOT_ASSESSED` eligibility defaults. The `services` array remains the canonical code list; `service_delivery.offerings` supplies evidence-labelled presentation records. A provider's category does not constitute confirmation of an individual service.

## 6. Grants research is a separate layer

Use GAO's federal grants overview (https://www.gao.gov/federal-grants-state-and-local-governments), SAM.gov Assistance Listings (https://sam.gov/assistance-listings), Grants.gov (https://www.grants.gov/applicants/grant-applications/how-to-apply-for-grants), Simpler.Grants.gov (https://simpler.grants.gov/search), USAspending (https://www.usaspending.gov/keyword_search), HHS TAGGS (https://taggs.hhs.gov/), and the relevant agency grant policies to identify programs, awardees, funding and state pass-through structures.

These sources help explain who funds a service and which organization may administer a program. They do not prove a local provider exists, serves a ZIP, has a current intake, or has available capacity. Trace federal award → state/territory recipient → pass-through entity → eligible local organization → service location → intake channel. Keep program listings, grant opportunities, awards, subawards, provider records and service-status observations as distinct entities.

StudentAid.gov grants and USA.gov benefits are beneficiary-facing official guidance and should route to the official FAFSA/benefit application or agency. Grantsights and federalgrants.com can be discovery leads only; verify each claim at the administering agency. Paid-search/ad tracking URLs are not data sources.

## 7. National and territorial coverage policy

The ACF CSBG contact importer includes the 50 states, DC and the five inhabited U.S. territories represented by its source: American Samoa, Guam, Northern Mariana Islands, Puerto Rico and U.S. Virgin Islands. The importer maps a ZIP to its state/territory code and returns the matching statewide contact as a fallback referral.

Do not claim that every federal dataset covers every territory. Record source coverage per jurisdiction and per service network. If a source omits a territory, return the official territorial administrator or a clearly labelled manual referral rather than a mainland provider. Federally recognized tribal governments and tribally operated services need separate, government-to-government source agreements and service-area rules; a tribal headquarters is not a catchment boundary.


## 8. Authenticated service-status verification operations

The API accepts verified observations only through `POST /api/community/providers/status-review`. This is a server-to-server endpoint; browser origins are rejected. It requires the Cloudflare secret `COMMUNITY_STATUS_REVIEW_TOKEN` (minimum 32 characters) and the D1 migration `0004_community_service_status.sql`.

Apply the migration from the `cloudflare` directory with:

```sh
npx wrangler d1 migrations apply tri-state-grant-matrix --remote --config wrangler.jsonc
```

Set the review token through the Cloudflare secret manager; do not commit it:

```sh
openssl rand -hex 32 | npx wrangler secret put COMMUNITY_STATUS_REVIEW_TOKEN --config wrangler.jsonc
```

The endpoint accepts only registered service-taxonomy codes and HTTPS evidence URLs. It rejects browser-originated writes, limits payload size, requires a 32-character-or-longer server secret, and restricts observations to a maximum 30-day validity window. The current API returns `NOT_CONFIGURED` or `UNAVAILABLE` until the D1 migration and secret are active; in either case it does not invent an availability status.

The status-review writer requires a 32-character-or-longer server token plus server-side `COMMUNITY_STATUS_REVIEWER_ID` and `COMMUNITY_STATUS_REVIEW_ROLE` values (`service_verifier` or `admin`). The reviewer identity is never accepted from the request body. Status insert and audit-event insert run in one D1 batch. Migration 0005 adds immutable update/delete triggers for status observations, import records and audit events; each event stores the actor, role, canonical payload and SHA-256 digest. A status observation is time-bounded to 30 days and remains distinct from a public availability guarantee.

A review record requires provider ID, service code, intake status (`OPEN`, `WAITLIST`, `PAUSED`, `CLOSED`), capacity status, verification method (`DIRECT_PROVIDER_CONTACT`, `PROVIDER_API`, `OFFICIAL_SOURCE`), HTTPS evidence URL, reviewer role ID, verified timestamp and expiry. Expiry is limited to 30 days. Each observation is append-only; public search uses the newest unexpired observation for that provider/service. Expired observations automatically disappear from the public verified view and the service returns to `UNKNOWN`.

Example request (send from a protected server; never from the public browser):

```sh
curl --fail-with-body -X POST "https://tri-state-grants-api.atphobia22.workers.dev/api/community/providers/status-review" \
  -H "Authorization: Bearer $COMMUNITY_STATUS_REVIEW_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @service-status-review.json
```

Do not put beneficiary names, case notes, diagnoses, income, immigration status, prayer requests or other personal information in the review record. Reviewer IDs identify a controlled staff/partner role, not a public person's name. An authenticated status review confirms only the named service at the named provider; it does not verify other offerings or determine eligibility.

## 9. Privacy, safety and reliability

- No beneficiary identity, health details, income, immigration status, faith, case notes or application documents in the public search API.
- Keep ZIP searches stateless; avoid retaining raw ZIP search history unless there is a documented purpose, notice and retention schedule.
- Do not infer health, housing or faith status from a ZIP or from clicked services.
- Do not expose confidential shelter, domestic-violence or protected-location coordinates.
- Validate every third-party response and HTTPS destination. Render provider-supplied text as text, not HTML.
- Cache source snapshots with versioned manifests and stale-data labels. A failed refresh must leave the last known-good snapshot published.
- Add rate limits and idempotency to any future partner status-write API.
- Test screen-reader, keyboard, language, low-bandwidth and mobile flows; always provide a phone/human alternative.

## 10. Production acceptance gates

A service pathway is not production-ready until:
1. It has an authoritative source, documented terms, a stable source ID and a reproducible importer.
2. ZIP-to-jurisdiction resolution is tested for leading zeros, multi-county ZIPs, DC, PR and territory ZIPs.
3. Service area is explicit or labelled unknown; provider location is not treated as service area.
4. The user receives a working official phone or intake URL, or a truthful unavailable status and escalation route.
5. The service-level offering is distinguished from category-based routing suggestions.
6. Intake availability is time-stamped, evidence-backed and expires to UNKNOWN.
7. Referral completion is not claimed unless a partner confirms it.
8. Eligibility remains with the administering agency/provider.
9. Privacy, accessibility, nondiscrimination and faith-separation reviews pass.
10. The refresh, regression, dependency, security and deployment gates are green.
