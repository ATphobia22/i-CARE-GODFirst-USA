# National Source Intelligence & Platform Innovation Plan

**Research date:** 2026-12-28  
**Repository integration target:** `main`  
**Purpose:** Identify authoritative government, public-information, and faith/community sources that can improve resident access, provider coordination, and agency stewardship.

## Executive findings

The reviewed sources support a stronger model than a static list of links: a **federated, evidence-led service network**. The platform should connect residents to authoritative application/referral destinations, let providers attest to their own service details, and give agencies aggregate operational visibility without turning the platform into an eligibility adjudicator or a substitute government case-management system.

The source classes have different authority and freshness:
- **Official service directories** (for example, Indiana 211 and Nazarene locator tools) are useful for discovery and referral, but should not be scraped or republished beyond their published terms and permissions.
- **Official agency indexes and performance reports** are useful for agency identity, contacts, missions, and published performance goals; they are not live benefit-eligibility APIs.
- **Federal Register and GovInfo** provide regulatory and official-publication signals. FederalRegister.gov itself describes its XML view as an informational prototype and points to GovInfo for the official electronic edition.
- **Historical reference pages** (the 2017–2021 State Department page) are discovery aids only; every link must be revalidated against a current owner/agency source before being promoted.

## Reviewed authoritative sources

| Source | What it provides | Platform use | Integration status / caveat |
|---|---|---|---|
| [Church of the Nazarene](https://nazarene.org/) | Denominational structure, regional and ministry links, including Nazarene Compassionate Ministries (NCM). | Add a faith/community source profile and referral links; use the USA/Canada region and NCM for ministry discovery. | Current official source; denominational affiliation is not a service-quality or eligibility certification. |
| [Nazarene Compassionate Ministries — approach](https://ncm.org/who-we-are) | Church-led, holistic, child-focused, community-based, and transformational approach; partner network and disaster-response context. | Model locally led, community-informed partnership and sustainable referral practices. | Current organizational description; not a national public-service directory. |
| [Nazarene Find a Church](https://findachurch.nazarene.org/) and [Find a Compassionate Ministry Center](https://findacmc.nazarene.org/) | Official church/district and compassionate-ministry-center locator workflows with proximity, list, and advanced search. | Offer official locator links and invite verified local organizations to submit/attest to their i-CARE profile. | Locator is JavaScript-driven; no public API/schema was established in this review. Do not scrape or infer an API. |
| [Nazarene Disaster Response](https://usacanadaregion.org/compassionate-ministries/nazarene-disaster-response) | Disaster preparedness, volunteer mobilization, local church response, long-term recovery and training. | Disaster-mode referrals, volunteer-interest handoff, recovery-resource links, and partner coordination. | Current regional source; actual volunteer rosters and incident assignments require partner authorization. |
| [U.S. Department of Justice](https://www.justice.gov/) | DOJ mission, components/organizational chart, public action links including victim assistance, and state/local/tribal grant context. | Map DOJ components to relevant community needs, victim-support pathways, civil-rights reporting, and grant source links. | DOJ homepage is current; program-specific eligibility and open funding must be verified on the responsible component's live notice. |
| [USAGov agency index](https://www.usa.gov/agency-index) | Federal agency names, websites, phone numbers, contacts, addresses, and office-finder links. | Canonical federal agency identity/contact registry and agency-to-program navigation. | Public web directory. The former Federal Agency Directory API is explicitly deprecated and inactive; no replacement bulk directory/API was verified. Preserve source URL and checked date. Retirement notice: https://github.com/usagov/Federal-Agency-Directory-API-Documentation |
| [Performance.gov agencies](https://www.performance.gov/agencies/) | Agency landing pages and links to missions, priority goals, strategic plans, and performance reports. | Agency accountability view: link platform outcomes to published agency goals and reporting cycles. | Official portal; not real-time operational case data. Priority goals update quarterly; strategic objectives/reporting annually. |
| [Federal Register agencies](https://www.federalregister.gov/agencies) and [developer resources](https://www.federalregister.gov/reader-aids/developer-resources) | Agency taxonomy and REST API/developer documentation; regulatory notices, proposed rules, final rules, and notices. | Policy-change watchlists by agency/topic, public-comment deadlines, grant/program rule change alerts. | FederalRegister.gov says its XML presentation is an informational prototype, not the official legal edition; each document links to official GovInfo material. |
| [Indiana state government](https://www.in.gov/) | State agency portal and service information. | Indiana pilot for agency-owned referral and program pages. | Root page was not text-extractable in this review; use specific official agency pages rather than inferring content from the homepage. |
| [Indiana 211 — The Hub](https://www.in.gov/fssa/thehub/indiana-211/) | Statewide resource database, referral line, online search, local resources, staff training, resource classification guide, provider listing requests, data dashboard and data-request process. | High-value model for provider-maintained records, referral taxonomy, navigator workflows, resource printouts, and aggregate demand insights. | Official Indiana FSSA resource; the Hub page links to separate resource systems and data requests. Obtain permission before replicating its database. |
| [Indiana 211 Programs & Services Guide](https://www.in.gov/fssa/indiana-211/programs-and-services-guide/) | Uses the Inform USA/211 Human Services Indexing System to classify human services across food, shelter, transportation, financial help, justice/legal services, education, protective services, aging/disability and emergencies. | Align i-CARE categories to a recognized human-services taxonomy; keep local platform categories mapped rather than replacing source taxonomy. | Guide page identifies its last update as March 2025; confirm current taxonomy version with Indiana 211/Inform USA before implementation. |
| [Indiana FSSA Resource Guide](https://www.in.gov/fssa/resource-guide/) | Provider-facing guidance across nine areas of need, with program descriptions, qualification information, applications, child-care search, benefits and local office links. | Provider/agency referral playbooks, program handoff cards, and source-linked qualification checklists. | Eligibility rules can change; link to the live program page and never calculate a final determination from this guide alone. |
| [GovInfo Developer Hub](https://www.govinfo.gov/developers) and [API documentation](https://api.govinfo.gov/docs/) | Search, package/granule metadata, collections, modified-date discovery, direct content/metadata, RSS, sitemaps, and bulk XML. | Scheduled policy/publication ingestion, official document provenance, version history, and agency rule/appropriation research. | GovInfo API requires an api.data.gov key. Keep the key server-side; use collection last-modified feeds to avoid full re-crawls. |
| [FDLP U.S. Executive Departments guide](https://libguides.fdlp.gov/us-executive-departments) | Reference overview of 15 executive departments, agencies, and related library research guides. | Secondary cross-check for agency taxonomy and public research links. | Federal Depository Library Program reference guide, not the agency system of record. Reconcile names and URLs against USAGov/agency owners. |
| [SSA Helpful Government Resources](https://www.ssa.gov/employer/othgov.htm) | Curated links to other government resources, explicitly aimed at employers and tax professionals. | Narrow cross-link discovery for employer/tax workflows. | Not a comprehensive benefits directory; page itself disclaims endorsement. Validate each target with its owner. |
| [State Department selected government websites (2017–2021 archive)](https://2017-2021.state.gov/selected-u-s-government-information-web-sites/) | Historical list of USA.gov, Data.gov, Grants.gov, DisasterAssistance.gov, Regulations.gov, USAspending.gov and other federal resources. | Discovery seed list for current official replacements and relevant public datasets. | Archived administration-era content; do not treat links, program names, amounts, or descriptions as current without revalidation. |

## High-value feature proposals

### P0 — Trust, safety, and data quality

1. **Service-level verification separate from website checks.** Track `website_status`, `organization_identity_status`, `service_status`, `hours_status`, `capacity_status`, and `eligibility_status` independently. Website reachability must never imply open intake, capacity, or eligibility.
2. **Source evidence ledger.** Every field records source URL, publisher, retrieved timestamp, effective date (if stated), verification method, confidence, reviewer, and supersession relationship. Keep raw observations immutable; corrections become versioned evidence events.
3. **Provider attestation and correction workflow.** Give each provider an authenticated, least-privilege profile to confirm address, service area, contact, accessibility, languages, operating hours, and current service status. Require reviewer approval for material public changes.
4. **Public data-quality and freshness dashboard.** Show records due for review, stale sources, broken links, unresolved identity conflicts, missing service geography, and reviewer backlog. Do not hide failed records; expose honest status and remediation queue.
5. **Beneficiary protections by design.** Keep religious content optional and separate from service navigation. No religious test, participation requirement, coercive referral, or differential ranking. Provide neutral alternatives and report/appeal paths.

### P1 — Resident access and referral completion

6. **One Front Door needs navigator.** A plain-language, multilingual, accessible flow routes by need, location, urgency, preferred contact, and accessibility requirements. It provides direct official application/referral links and a printable/shareable referral plan; it does not decide eligibility.
7. **Warm-handoff tracking.** With explicit consent, generate a one-time referral token so the resident can see whether the receiving provider acknowledged the referral. Minimize personal data; allow anonymous discovery without a login.
8. **Service availability signal.** Providers can publish dated states such as `accepting_referrals`, `waitlist`, `temporarily_unavailable`, `seasonal`, and `call_to_confirm`, with an expiry time and responsible attestor. Never infer these states from website uptime.
9. **Local resource packet.** Build a printable/downloadable packet with contact details, documents-to-ask-about checklist, official eligibility links, transport/accessibility notes, and source dates. Include phone-first options for users with limited connectivity.
10. **Disaster response mode.** Combine official incident notices with locally attested shelter, food, water, cooling/heating, charging, cleanup, volunteer, and recovery resources. Show update times and confidence; prioritize official emergency instructions.

### P1 — Agency and provider operations

11. **Agency service-delivery workspace.** Queue referrals, provider corrections, source refresh exceptions, and unresolved cases with owner, due date, audit log, and role-based access. Keep case-management integrations opt-in and governed by agreements.
12. **Outcome and service-gap analytics.** Aggregate de-identified referral demand, unmet needs, response/acknowledgment times, geographic coverage gaps, and stale-resource rates. Suppress small cells and avoid public provider rankings that punish small or rural organizations.
13. **Grant-to-mission crosswalk.** Map grants and NOFOs to agency mission, published strategic goals, geography, target populations, allowable activities, deadline, match, reporting burden, and official application portal. Keep eligibility statements source-linked and human-reviewed.
14. **Policy and deadline change watch.** Use Federal Register notices and GovInfo modified-package/collection feeds to detect relevant rule, notice, appropriations, and guidance changes. Produce an evidence-backed change digest, not automatic legal advice.
15. **Community partner network.** Use official denominational/community locators as discovery links; let local organizations opt in, attest, and specify service boundaries. Do not assume that every congregation is a service provider.

### P2 — Inclusion, accessibility, and operational maturity

16. **Accessibility and language profile.** Capture step-free access, accessible communication, interpretation, languages, hours, transit, phone/text options, and digital accessibility; allow unknown rather than forcing a false positive.
17. **Resident feedback with moderation.** Accept structured corrections (wrong phone, moved address, service changed) and optional experience feedback; keep allegations private until reviewed and provide appeal/response processes.
18. **Agency customer-experience pulse.** Collect voluntary, short post-referral feedback and aggregate it by journey step. Align measures to the public customer-experience and performance-management concepts on Performance.gov.
19. **Open-data exports and API.** Publish only approved non-sensitive records with stable IDs, schema version, provenance, timestamps, and rate limits. Offer CSV/JSON/GeoJSON and documented API contracts.
20. **Personalized reminder calendar.** User-controlled reminders for application deadlines, recertification, appointments, and document follow-ups; use calendar export first, then optional connected calendar integration with explicit approval.

## Data integration patterns

- **Use source-owned discovery as the authority.** USAGov and agency pages establish identity/contact; official program pages establish program instructions; provider attestations establish local service facts.
- **Prefer incremental ingestion.** For GovInfo, use collection modified-date endpoints and package/granule metadata rather than crawling all documents each run. For Federal Register, use the documented REST API and retain the official GovInfo document reference.
- **Keep API credentials server-side.** Never embed api.data.gov keys, Grants.gov credentials, provider secrets, or email/calendar tokens in static HTML, service-worker caches, logs, or public JSON.
- **Normalize taxonomy without destroying source semantics.** Map source categories (including Inform USA/211 HSIS) to i-CARE's Love/Grace/Mercy pillars as secondary tags; preserve original category and source label.
- **Resolve geography explicitly.** Distinguish verified street address, verified service area, postal-code coverage, county coverage, state-only reference, and unknown. Do not geocode a state-only record into a fake physical pin.
- **Use a deterministic evidence state machine.** `DISCOVERED → IDENTITY_REVIEW → WEBSITE_CHECKED → PROVIDER_ATTESTED → HUMAN_VERIFIED → EXPIRED`. A website check cannot skip identity or provider verification.
- **Separate public and restricted data.** Public registry fields are organization-level. Referral PII, if ever introduced, belongs in a separate access-controlled system with explicit consent, retention/deletion policies, encryption, audit trails, and incident response.
- **Respect source terms and operational boundaries.** Do not scrape JavaScript locator backends or replicate Indiana 211 data without authorization; use official links, documented exports/APIs, or a formal data-sharing agreement.

## Suggested implementation sequence

| Priority | Work package | Acceptance criteria |
|---|---|---|
| P0 | Evidence and verification model | Every published Beacon has a current URL, method, timestamp, and explicit service-status disclaimer; stale evidence expires automatically. |
| P0 | Website publication completeness | All 752 source records remain in the audit report; publish only currently reachable, access-restricted-but-live, or independently confirmed official records. Unresolved records remain visible in a remediation queue, not falsely marked verified. |
| P0 | Provider correction and attestation | Provider submissions are authenticated, versioned, reviewed, auditable, and cannot self-approve elevated verification. |
| P1 | Indiana 211/Nazarene source partnership | Establish terms/contact and confirm permitted referral, directory, or export use before ingestion; otherwise provide official outbound links only. |
| P1 | Federal agency/policy registry | USAGov agency index + Performance.gov + Federal Register/GovInfo references normalized with provenance and refresh cadence. |
| P1 | Resident needs navigator and warm handoff | Keyboard/screen-reader accessible, mobile-first, multilingual-ready, no forced account, consent-based referral token, no automated eligibility decision. |
| P2 | Agency outcomes and open data | Aggregates are de-identified, small-cell protected, reproducible, and export only approved public data. |

## Explicit exclusions

- Do not label a Beacon “open,” “accepting clients,” “available,” or “eligible” solely because its website responds.
- Do not treat archived State Department content as a current source of program rules or agency contacts.
- Do not claim that a directory listing, church locator result, or provider submission is independently human-verified unless the relevant verification process has actually completed.
- Do not use automated scoring to rank human worth, religious affiliation, deservingness, or access to public assistance.
- Do not place private resident case details, protected health information, immigration status, or benefit-account credentials in the public registry.

## Primary evidence links

- https://nazarene.org/our-approach/
- https://ncm.org/who-we-are
- https://findachurch.nazarene.org/
- https://findacmc.nazarene.org/
- https://usacanadaregion.org/compassionate-ministries/nazarene-disaster-response
- https://www.justice.gov/
- https://www.usa.gov/agency-index
- https://www.performance.gov/agencies/
- https://www.performance.gov/about/faq/
- https://www.federalregister.gov/agencies
- https://www.federalregister.gov/reader-aids/developer-resources/rest-api
- https://www.in.gov/fssa/thehub/indiana-211/
- https://www.in.gov/fssa/indiana-211/programs-and-services-guide/
- https://www.in.gov/fssa/resource-guide/
- https://www.govinfo.gov/developers
- https://api.govinfo.gov/docs/
- https://libguides.fdlp.gov/us-executive-departments
- https://www.ssa.gov/employer/othgov.htm
- https://2017-2021.state.gov/selected-u-s-government-information-web-sites/

## Additional DOJ, grant, spending, and Indiana geospatial sources

The deeper review identified several more directly actionable first-party resources:

- [DOJ component directory](https://www.justice.gov/agencies/chart) and its [text organizational chart](https://www.justice.gov/agencies/organizational-chart-text-version) distinguish DOJ components such as OJP, COPS, OVW, Civil Rights, U.S. Attorneys and victim-witness programs. This is useful for mapping the responsible administering office rather than attaching every justice topic to the DOJ homepage.
- [DOJ crime-victim help](https://www.justice.gov/action-center/find-help-and-information-crime-victims) provides hotlines, Spanish-language information and links to victim-witness programs in each U.S. Attorney's Office. The [OVC Directory of Crime Victim Services](https://ovc.ojp.gov/directory-crime-victim-services/search) supports searches by geography, victimization and service. OVC states that provider-submitted records are the responsibility of the submitting provider and does not endorse individual listings. Treat this as a high-sensitivity referral pathway; do not mirror protected shelter addresses or imply emergency dispatch.
- [DOJ Office of Justice Programs current funding opportunities](https://www.ojp.gov/funding/explore/current-funding-opportunities) lists open notices and distinct Grants.gov and JustGrants deadlines. [OVW funding opportunities](https://www.justice.gov/ovw/funding-opportunities) and [COPS grants](https://cops.usdoj.gov/grants) are separate program channels. Keep forecasts, posted notices, amendments, and closed opportunities distinct. A cross-agency annual plan is a planning artifact, not proof that a notice is open.
- [Grants.gov Search2 API](https://www.grants.gov/api/common/search2) documents an unauthenticated JSON search; the documented POST endpoint is `https://api.grants.gov/v1/api/search2`. The [daily XML extract index](https://www.grants.gov/xml-extract) can seed incremental opportunity refreshes. Preserve the Grants.gov opportunity ID and number, agency, status, document type, Assistance Listing number, opening/closing dates, and the direct notice URL. Always re-open the notice before publishing a deadline.
- [USAspending API v2 documentation](https://api.usaspending.gov/docs/endpoints) provides public endpoints for agency, award, spending and bulk-download queries without authentication. Award obligations and prior recipients are historical funding context, not current grant opportunities, available balances, provider quality or eligibility.
- [Indiana Find an Agency](https://www.in.gov/core/find_agency.html) and the [State Information Center](https://www.in.gov/idoa/state-information-center/) provide official state routing and human contact options. [Indiana 211](https://www.in.gov/fssa/indiana-211/) remains the stronger human-services referral source for local service discovery.
- [Indiana GIS Data Harvest](https://www.in.gov/gis/geoinsights/posts/data-harvest/) describes the 2025 geospatial release published March 20, 2026, including address points, a state geocoder, administrative boundaries, road centerlines and parcel services. The state recommends the annually refreshed web services. These are jurisdiction/geography inputs, not service coverage evidence.

### Integration design details

**Grant opportunity identity:** use the native Grants.gov opportunity ID/number and preserve all deadlines separately. DOJ examples demonstrate that Grants.gov submission and JustGrants submission can have different deadlines and time zones. The platform should display both rather than a single ambiguous “due date.”

**Victim-service records:** treat provider-submitted data as unendorsed, retain the original OVC link, and present a direct handoff. Avoid reproducing sensitive location details. A directory record is not a confirmed intake appointment.

**Spending context:** label USAspending records as awards/obligations with fiscal year and last-updated date. Do not conflate award obligations with cash paid, remaining funds, or currently open opportunities.

**Indiana spatial inputs:** use current administrative boundary layers to map jurisdictional relationships. Keep service-area polygons or provider-verified service ZIPs distinct from Census/state centroid approximations. A geographic join is an administrative association, not proof that a resident qualifies for a program.

**API credential handling:** Grants.gov Search2 and USAspending public endpoints do not require credentials according to their documentation. GovInfo API requires an api.data.gov key. Keep GovInfo credentials in a server-side secret store, never in browser JavaScript, static JSON, or the service-worker cache.

## Beacon publication snapshot and remaining exceptions

The latest full run at **2026-12-28T20:11:41Z** checked all 752 unique Beacon records and published 743. It reported 689 readable pages, 51 access-restricted hosts, and 3 official-directory confirmations; 9 were excluded on that run (1 HTTP 404, 1 network failure, and 7 timeouts). Repeated checks can fluctuate because of transient timeouts, so the verifier is being strengthened with a 72-hour last-known-good grace state: a previously readable official URL may remain listed after a transient timeout/network/server error, but is labeled `LAST_KNOWN_GOOD` with the failed recheck status and original successful timestamp. Permanent 4xx errors, insecure redirects, invalid URLs, and expired evidence remain excluded.

The two persistent exceptions requiring an organization-authorized current URL or corroborating official source are:
- **Sri Ganesha Temple of Alaska** — the registered `sriganeshamandir.com` URL could not be reached. Third-party listings repeat the old domain, but that does not prove a current official website. A separate domain mentioned in an encyclopedia entry timed out and was not independently tied to the temple; do not substitute it without confirmation from the temple.
- **CAIR Colorado** — the registered `co.cair.com` endpoint returns 404. CAIR National has a Colorado-specific public statement (February 19, 2025) but the current chapter index does not establish a live Colorado chapter website. Keep the historical chapter evidence distinct from a current contact or service directory; ask CAIR National for the correct current contact/link.

Three other earlier exclusions were independently corroborated and/or corrected during this session:
- **Navajo Nation** — current official site `https://www.navajo-nsn.gov/`; it contains current 2026 executive orders and public-services/community-resource links.
- **Boys & Girls Clubs of Southeastern Michigan** — the source now resolves to the current official `https://bgcsm.org/`, branded as Boys & Girls Clubs of Greater Detroit; preserve the original identity as a former name/alias rather than silently creating a duplicate.
- **New York Public Library** — `https://www.nypl.org/` and its official location finder `https://www.nypl.org/locations` provide current programs, locations, accessibility and hours. A previous empty-response result was a checker issue, not evidence of a dead site.

The verifier's current publication is the operational count; the figures above are a timestamped run snapshot, not a claim that all links remain live indefinitely. Check the latest generated `site/data/care/website-verification.json` before quoting a new count.
