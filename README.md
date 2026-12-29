# i-CARE GODFirst USA
### One Nation. Every Community. Every Opportunity.

<p align="center">
  <img src="site/icons/icon-512.png" alt="i-CARE GODFirst USA lighthouse emblem" width="150">
</p>

<p align="center">
  <strong>GOD FIRST · LOVE · MERCY · AMAZING GRACE</strong><br>
  <em>A national community-care, public-resource discovery, and funding-research platform.</em>
</p>

<p align="center">
  <a href="https://tri-state-grant-matrix.pages.dev/">Open the live platform</a> ·
  <a href="https://tri-state-grant-matrix.pages.dev/help.html">Help & installation</a> ·
  <a href="https://tri-state-grant-matrix.pages.dev/care.html">Care, Beacons & Song</a> ·
  <a href="https://tri-state-grant-matrix.pages.dev/us-grant-matrix.html">United States Grant Matrix</a>
</p>

---

## THE LIVING LIGHTHOUSE

**Welcome · Discover · Find hope**

The Lighthouse is lit. i-CARE GODFirst USA brings residents, caregivers, churches, nonprofits, public agencies, and community partners into one welcoming national experience. Come as you are. All are welcome.

### One Connected National Platform

- **Community Care Grant Matrix** — discover funding pathways, source evidence, applicant guidance, and a practical next step.
- **Geographic Explorer** — move through shared national, state, county, place, and county-subdivision context.
- **Beacon Network** — connect to community organizations and public assistance pathways with clear verification and location limits.
- **Agency Workspace** — coordinate authorized referrals, reviews, and community response under human oversight.
- **Lighthouse Academy** — build practical knowledge for residents, caregivers, organizations, and agencies.

**Shared geography · Verified sources · Connected services · Human oversight**

## National county boundary onboarding

County polygons are compiled from the official [2026 Census TIGER/Line county shapefile](https://www2.census.gov/geo/tiger/TIGER2026/COUNTY/tl_2026_us_county.zip), whose legal boundaries are as of January 1, 2026. This is distinct from the Census Gazetteer coordinate/attribute layer: county representative points are not polygon boundaries.

**Current release state (2026-12-29):** all 50 U.S. states have independently reviewed, SHA-256-manifested 2026 TIGER/Line county polygon packages published in `site/data/county-boundaries/`, matching the canonical county GEOIDs and the expected 3,143 county-equivalent features. District of Columbia and Puerto Rico remain explicitly `NOT_ONBOARDED`; they are not included in the 50-state completion claim.

Each jurisdiction is reviewed on its own `state/<USPS>` branch. The workflow `.github/workflows/state-boundary-onboard.yml` accepts a comma-separated state/jurisdiction list, `MISSING_STATES` to discover all missing U.S. state packages (50 states; excludes DC and Puerto Rico), or `MISSING` to discover every missing jurisdiction package. After the compiler is released to `main`, a scoped main-branch push automatically starts the missing-state onboarding run; operators can also dispatch it manually. It downloads the national TIGER archive once, compiles each selected jurisdiction into `site/data/county-boundaries/<USPS>.geojson.gz`, writes a SHA-256 sidecar, and pushes one independent `state/<USPS>` branch per jurisdiction. The workflow summary records each compiled package; the authorized GitHub integration opens the corresponding review pull requests against `main`.

Run locally after installing the pinned parser:

```bash
python -m pip install pyshp==2.3.1
python scripts/national/compile_county_boundaries.py --archive /path/to/tl_2026_us_county.zip --state TX
python scripts/national/build_county_boundary_index.py
```

The compiler requires exact GEOID agreement with the canonical jurisdiction county package; it fails closed when the boundary set differs. Published polygons are geographic context only, not parcel boundaries, provider service areas, local facility locations, or program eligibility. A missing boundary artifact is labeled `NOT_ONBOARDED`, never represented as an absence of communities.

## A mission rooted in God's Love, Mercy, and Amazing Grace

i-CARE GODFirst USA is built on a simple conviction: **people matter more than projects, communities deserve a fair chance, and no person should be treated as disposable.**

The platform's Christian foundation is expressed through service, not a test of belonging. It welcomes people and organizations of every faith, tradition, and background — including people with no religious affiliation. **No one must profess a belief, attend a service, pray, or participate in religious activity to use the platform, receive information, or seek assistance.**

Its name and purpose carry three commitments:

| Pillar | What it means in practice | How the platform puts it to work |
|---|---|---|
| **LOVE — meet the need in front of us** | See people with dignity. Put compassion into practical action. | Make essential services, community resources, public programs, and funding pathways easier to discover. |
| **MERCY — make room for restoration** | Respond without humiliation. A person's hardest moment is not their whole story. | Present help and referral pathways without shame, preserve privacy, and keep human review accountable and fair. |
| **AMAZING GRACE — keep the door open** | Welcome people as they are. Offer a next step, not a worthiness test. | Provide an open, no-account public front door to research, tools, and community information. Faith is the builder's foundation, never an eligibility gate for service. |

**A lighthouse does not ask who deserves the light. It shines so people can find the way.**

This is the heart of the i-CARE GODFirst vision: a network of Lighthouses and Beacons that helps people find a path toward food, housing, safety, education, family support, restoration, public services, and the resources communities need to care for one another.

> “Every family is home, because all are God's creations and all His children. All are welcome; faith is our charter, never a gate on who is served.”

### A dedication

Dedicated to my parents, Bill and Beverly Tucker, my Point Township community, and my church family. Their example showed me God's Love, Mercy, and Grace. Their unconditional love, patience, and forgiveness shone like the lighthouses God intended them to be. I am grateful for the time they gave me to grow, make mistakes, learn, and heal. I will never forget where I came from.

Everything I have tried to create through these software projects is, I hope, a reflection of those lights still shining through me.

— **Anthony John Tucker**

---

## Open the platform

| Destination | What you will find |
|---|---|
| [i-CARE GODFirst USA — Home](https://tri-state-grant-matrix.pages.dev/) | National entry point, dashboard, geography and discovery. |
| [United States Grant Matrix](https://tri-state-grant-matrix.pages.dev/us-grant-matrix.html) | Federal and state funding pathways and research records. |
| [Lighthouses](https://tri-state-grant-matrix.pages.dev/lighthouses.html) | Official government and public-resource source directory. |
| [Community Assistance Network](https://tri-state-grant-matrix.pages.dev/community.html) | Service-network categories, provider discovery and referral pathways. |
| [Care, Beacons & Song](https://tri-state-grant-matrix.pages.dev/care.html) | Franchise of Grace, Beacons of Light, coverage concepts, Crisis Watch, positive-news principles, and the tap-controlled music experience. |
| [Apply & Criteria](https://tri-state-grant-matrix.pages.dev/apply.html) | Application research, criteria, preparation guidance and tools. |
| [Help & Install](https://tri-state-grant-matrix.pages.dev/help.html) | Plain-language help and device installation steps. |
| [Privacy](https://tri-state-grant-matrix.pages.dev/privacy.html) | Privacy and local-data information. |
| [Worker readiness](https://tri-state-grants-api.atphobia22.workers.dev/readyz) | Public API readiness response. |
| [GitHub repository](https://github.com/ATphobia22/i-CARE-GODFirst-USA) | Source code, issues, tests, data and deployment history. |

No account, payment, or installation is required to browse the public platform.

## What the platform is — and what it is not

i-CARE GODFirst USA combines national geography, public-source discovery, funding research, community-care navigation, and local planning tools in one browser-based workspace.

It is an **independent public-interest research and preparation platform**. It is not a government agency, grant administrator, emergency dispatch service, health-care provider, legal or financial adviser, eligibility determination service, award database, or application-submission portal.

A listing is a research lead — not proof that a program is open, that a provider has capacity, that a service is available, that an applicant qualifies, or that funds are available. The current official source, program notice, provider, and responsible human authority control.

---

## Start here: a practical user journey

1. **Choose your community.** Start at the Home dashboard or United States Grant Matrix. Select a state and, where the data supports it, a county, place, or subdivision. Geographic filters help focus research; they do not decide legal eligibility.
2. **Describe the need.** Search using plain-language topics such as food, housing, water, wastewater, roads, broadband, flood mitigation, emergency services, education, employment, or family support.
3. **Choose the right path.** Use the Community Assistance Network for service/referral discovery, Lighthouses for primary-source navigation, and the Grant Matrix for potential funding routes.
4. **Check the evidence.** Open the original agency or provider source. Review source dates, status labels, service details, and any stated limitations. Contact the organization to confirm current availability.
5. **Prepare — do not assume.** Use the criteria, checklist, calculators, and draft tools to organize your own verified facts. Keep draft material clearly marked as a draft.
6. **Make the human decision.** Responsible people verify eligibility, authorize actions, approve publication, and submit through the official system. The platform does not silently make those decisions.
7. **Keep a record.** Export local planning records and retain official notices, confirmations, correspondence, and source evidence in your organization's approved records system.

---

## Features, functions, and capabilities

### 1. National dashboard and geographic discovery

- Navigate national, state, county, place, and subdivision research contexts where the published geography data supports them.
- Explore state and jurisdiction packages and related public datasets.
- Use a consistent query context across supported map, list, table, summary, and detail views.
- Follow geographic hierarchy and breadcrumbs where the required parent/child records are available.
- Use map layers and published GeoJSON/reference artifacts to understand geographic context.

**Geographic caution:** Census ZIP Code Tabulation Areas (ZCTAs) are statistical approximations, not USPS delivery-point boundaries. ZIP-based discovery is not address verification. Centroids are reference points, not parcel boundaries. Do not infer exact service-area or property containment from a centroid or a map pin.

### 2. United States Grant Matrix and funding research

- Explore federal and state funding pathways in a shared national research view.
- Search by program, topic, jurisdiction, sector, and funding type where those fields are published.
- Distinguish grants from loans, revolving funds, technical assistance, and other forms of support.
- Open official program, notice, application, and agency reference links.
- Review curated program records and supporting source evidence.
- Use the published research ledger and source metadata to understand where a record came from and when it was reviewed.

**Important:** The Matrix is a discovery and preparation aid. A program record does not establish an open application window, an award, an eligible applicant, or an allowable expense. Verify the current NOFO, amendments, deadlines, match requirements, registrations, and agency instructions.

### 3. Lighthouses — official source navigation

Lighthouses are the official-source entry points that help communities navigate government and public information without relying only on summaries.

- Browse state and federal source records.
- Open the original agency page and supporting guidance.
- Review source classification and available evidence/status labels.
- Use source observations and timestamps as technical context, not as legal verification.

A successful HTTP check means a URL responded to a technical request. It does not prove that the page is complete, accurate, current, or that a program remains open.

### 4. Community Assistance Network

The Community Assistance Network organizes public-service discovery around five service networks:

| Network | Examples of needs and pathways |
|---|---|
| **Compassion & Basic Needs** | Food, utilities, emergency assistance, poverty-relief navigation and Community Action referrals. |
| **Housing & Stability** | Shelter navigation, homelessness prevention, rental assistance and housing counseling. |
| **Education & Digital Access** | Libraries, literacy, tutoring, youth development, technology access and family learning. |
| **Employment & Restoration** | Workforce development, career services, reentry, mentoring and employment-rights information. |
| **Health & Family Support** | Family support, community-health referrals, prevention, victim support and optional spiritual care. |

The community API supports public network/resource discovery and ZIP/ZCTA-based provider discovery where published data is available. A dataset match is not independent confirmation of a provider's address, telephone number, service area, intake status, capacity, hours, or eligibility. Contact the provider before relying on a referral.

### 5. Beacons of Light and community verification

A Beacon is intended to be a practical point of light: an organization or service that helps a community meet a real need.

The platform's community workflow is designed to support:

- Resident-submitted service and facility information.
- Privacy-conscious intake that rejects sensitive beneficiary information.
- Jurisdiction-scoped reviewer permissions.
- Independent review by two distinct reviewers before public approval.
- Publication records with review and expiration metadata.
- Corrections, audit history, and removal/expiration handling.
- Public discovery of approved records only.

**Production safety gate:** public community submissions and reviewer actions remain fail-closed until the required Cloudflare credentials, independent reviewer identities, tokens, and jurisdiction scopes are configured and verified. Do not treat a disabled submission route as a live public intake service. A submitted record is not automatically a verified Beacon.

### 6. Crisis Watch and service-gap awareness

Crisis Watch and service-gap workflows are intended to help authorized community stewards organize evidence about changing local needs, service access, and coverage.

- Use published service categories and jurisdiction context.
- Distinguish reported information from independently verified information.
- Keep evidence and timestamps attached to review decisions.
- Treat a reported gap as a signal for human investigation, not a definitive finding.
- Preserve the difference between no record, unavailable data, and a verified absence of service.

The platform is not an emergency response or crisis counseling service. For immediate danger call **911**. In the United States, call or text **988** for the Suicide & Crisis Lifeline, or call **211** for local social-service referrals. Confirm local availability and use the appropriate official service.

### 7. Care, Beacons & Song — the Franchise of Grace

The Care page expresses the values that guide the broader platform:

- **Franchise of Grace:** a repeatable model of welcome, practical care, and community connection.
- **Love:** help meet material needs with dignity.
- **Mercy:** make room for recovery, forgiveness, and a next step.
- **Amazing Grace:** keep the door open and welcome people without a belief test.
- **Covered / Thin / Gap:** a way to discuss service coverage honestly without confusing a lack of records with proof that no service exists.
- **Positive News First:** make room for constructive, community-strengthening information.
- **Lighthouse Test:** ask whether a resource genuinely helps people find a safe, useful next step.
- **One Front Door:** make crisis and referral pathways easier to recognize.
- **Document Center:** prepare local letters, flyers, thank-you notes, and sign-up materials in the browser; these are user-created documents, not official government forms.
- **Music and reflection:** optional, user-controlled playback. Audio does not autoplay and is not required to use any feature.

### 8. Application criteria and preparation tools

The Apply area and related tools help users organize research before working in an official application system. Depending on the program and available page, this includes:

- Understanding a Notice of Funding Opportunity (NOFO).
- SAM.gov and Grants.gov registration references.
- SF-424 and common application-document context.
- Budget and cost-share planning.
- Indirect-cost and match concepts.
- Procurement, audit, engineering, environmental, and project-readiness prompts.
- Printable/copyable draft templates and preliminary narrative/budget organization.

These materials are general preparation aids. They are not a substitute for the current NOFO, agency technical assistance, professional review, or an organization's approval process.

### 9. Personal project pipeline and draft records

Where available in the Grant Matrix tools, users can:

- Track a program/community combination through personal preparation stages.
- Maintain a checklist of planning prompts.
- Prepare a working narrative and preliminary budget from information they enter.
- Export records for backup and local recordkeeping.

These pipeline and draft records are browser-local. They do not synchronize automatically between devices and are not an agency submission. Export important work before clearing browser storage, changing browsers, or replacing a device.

### 10. Source monitoring, evidence, and audit

- Review source registries, source observations, timestamps, and change indicators.
- Inspect the latest published audit artifacts.
- Distinguish technical reachability from human verification.
- Keep source-of-truth links attached to records where provided.
- Preserve missing or unverified information as **UNAVAILABLE** rather than guessing.

An automated monitor can identify a changed page or unreachable URL. It cannot decide whether a funding rule, eligibility condition, deadline, or public-service commitment has legally changed.

---

## Understanding evidence and status labels

| Label / concept | Meaning |
|---|---|
| **LISTED** | A record appears in a catalog or source registry. |
| **CONNECTED** | A technical connection or data route is available. |
| **OBSERVED** | A fact or response was seen in a cited source at a recorded time. |
| **DERIVED** | A value was calculated from identified inputs. |
| **SCENARIO** | An illustrative what-if calculation, not an award or commitment. |
| **HUMAN-VERIFIED** | A responsible human reviewed the evidence under the applicable process. |
| **UNKNOWN / UNAVAILABLE** | The information is not established or could not be retrieved. It must not be silently converted to zero or a guess. |
| **EXPIRED** | A time-bounded record has passed its publication/validity window and should not be treated as current. |

**Listed is not verified. Connected is not verified. A map is not evidence. Unknown is not zero.**

---

## Install i-CARE GODFirst USA on your device

The public application is a Progressive Web App (PWA). You can use it in a browser without installing anything. Installation adds a convenient home-screen or desktop entry; it does not unlock paid features or change permissions.

### iPhone or iPad

1. Open the live application in **Safari**: [tri-state-grant-matrix.pages.dev](https://tri-state-grant-matrix.pages.dev/).
2. Tap the **Share** button.
3. Choose **Add to Home Screen**.
4. Confirm **Add**.
5. Open i-CARE GODFirst USA from the new home-screen icon.

If you opened the page inside another app, use Safari for the Add to Home Screen flow.

### Android phone or tablet

1. Open the live application in **Chrome**.
2. Open the browser menu.
3. Choose **Install app** or **Add to Home screen**, if offered.
4. Confirm and open the new app icon.

### Windows, macOS, or Linux desktop

1. Open the live application in a supported browser such as Chrome or Edge.
2. Use the browser's install icon in the address bar, or its menu's **Install app** option.
3. Confirm installation.
4. Launch i-CARE GODFirst USA from your desktop, dock, or application list.

### Offline use

After an online visit, the service worker may keep the application shell and selected published snapshots available from cache. Live API calls, current source checks, provider contact, and external agency websites require a network connection. Offline cached content may be out of date; confirm freshness when you reconnect. Opening the website as a local `file://` document is not the supported offline mode.

---

## Developer installation and local setup

The production design uses **Cloudflare Pages + Cloudflare Workers + Cloudflare D1**. The static frontend is served from `site/`; the Worker API source and D1 migrations are in `cloudflare/`. The repository does not require Render or a paid third-party application host.

### Requirements

- Git.
- Node.js 22 or later and npm.
- Python 3.12 or later for repository Python tests and data tooling.
- A modern browser.
- A Cloudflare account only if you intend to provision or deploy the Worker/D1 resources.

### 1. Clone the repository

```bash
git clone https://github.com/ATphobia22/i-CARE-GODFirst-USA.git
cd i-CARE-GODFirst-USA
```

### 2. Run the static frontend locally

The frontend is plain HTML, CSS, JavaScript, and published data. It does not need a bundler.

```bash
python -m http.server 8000 --directory site
```

Open [http://localhost:8000](http://localhost:8000).

### 3. Install Worker development dependencies

```bash
cd cloudflare
npm install
```

### 4. Run the Worker locally

```bash
npm run dev
```

Wrangler starts the Worker development server and uses its configured D1 binding. For a clean local D1 database, apply the checked-in migrations locally before testing database-backed routes:

```bash
npx wrangler d1 migrations apply GRANTS_DB --local
```

Generate the deterministic seed SQL when needed:

```bash
npm run seed
```

The generated seed is written under `cloudflare/generated/`. Inspect the generated artifact before applying it to any database. Never point a local experiment at production unintentionally.

### 5. Run Worker checks and tests

From `cloudflare/`:

```bash
npm run check
npm test
npm run deploy:dry-run
```

### 6. Run repository regression tests

From the repository root:

```bash
node --test tests/*.mjs
python -m unittest discover -s tests -v
```

Some repository test suites may require optional data/build dependencies documented by the relevant scripts. Install only the dependencies required by the workflow you are running.

### 7. Configure and deploy to Cloudflare

Deployment is an operator action. Do not run production migrations or deploy a Worker until the account, D1 database binding, migration plan, secrets, and intended deployment lane have been reviewed.

1. Create or select the Cloudflare Pages project for this repository and publish the `site/` directory from `main`.
2. Confirm the Worker name, D1 database binding, and migration directory in [`cloudflare/wrangler.jsonc`](cloudflare/wrangler.jsonc).
3. Review all migrations in [`cloudflare/migrations/`](cloudflare/migrations/) and the generated seed before applying them.
4. Configure required Worker secrets through Cloudflare or GitHub Actions secrets. Never commit tokens or place them in frontend files.
5. Choose **one** Worker deployment lane:
   - Cloudflare Workers Builds connected to `main`, with root directory `cloudflare/` and deploy command `npm run deploy`; or
   - the repository GitHub Actions deployment lane, enabled only by the documented `CLOUDFLARE_DEPLOY_VIA_ACTIONS=true` repository variable and its required Cloudflare secrets.
6. Do not enable both deployment lanes simultaneously. Duplicate deployments can race migrations and consume free build capacity.
7. Verify the deployed Worker using `/healthz`, `/readyz`, `/version`, and the relevant public API routes. Review D1 migration status and the GitHub Actions results.
8. Confirm the Pages frontend's API origin in [`site/data/backend.json`](site/data/backend.json) matches the verified production Worker origin.

Operational details, Cloudflare Free limits, release gates, and rollback guidance are maintained in [`docs/enterprise/CLOUDFLARE-FREE-TIER-RUNBOOK.md`](docs/enterprise/CLOUDFLARE-FREE-TIER-RUNBOOK.md).

### Community moderation configuration

The public read experience and the moderated write workflow are separate capabilities. Do not enable community submissions until all of the following are true:

- Two real, distinct reviewer identities have been assigned.
- Each reviewer has an independently generated secret token.
- Each reviewer has an explicit, least-privilege jurisdiction allowlist.
- Reviewer credentials are stored only in protected Cloudflare/GitHub secret storage.
- The D1 schema and production routes have been verified.
- The workflow's fail-closed checks pass.

Submissions remain disabled when the independent reviewer configuration is incomplete. Never invent reviewer identities, share tokens in chat, or grant blanket jurisdiction access just to make a workflow green.

---

## Architecture: one public experience, one operational record of truth

```text
People and community stewards
             |
             v
Cloudflare Pages — static frontend (site/)
  dashboard | map | matrix | lighthouses | care | community
             |
             v
Shared browser API adapters
             |
             v
Cloudflare Worker — tri-state-grants-api
  /healthz  /readyz  /version
  /api/usa/*  /api/community/*  /v1/*
             |
             v
Cloudflare D1 — GRANTS_DB
  mutable application records
  submissions | independent reviews | audit evidence
  approved Beacons | workflow state
```

National public reference data — geography, provider snapshots, grant/source catalogs, map artifacts, and versioned indexes — is published as static, bounded data artifacts under `site/data/`. D1 is reserved for mutable operational records and review evidence; it is not a dumping ground for every national reference dataset.

### Key repository areas

| Path | Responsibility |
|---|---|
| `site/` | Public frontend, pages, styles, PWA assets, maps, and published datasets. |
| `site/data/backend.json` | Frontend's public API origin configuration. |
| `site/data/national/` | National reference and research artifacts. |
| `site/data/community/` | Community network/provider and Beacon-related published artifacts. |
| `site/service-worker.js` | Application-shell and selected static-data caching. |
| `cloudflare/src/` | Worker routing, API handlers, national data routes, community workflows, and connectors. |
| `cloudflare/migrations/` | Versioned D1 schema migrations. |
| `cloudflare/scripts/` | Deterministic seed generation and Worker secret synchronization helpers. |
| `cloudflare/tests/` | Worker, API, D1, and community workflow tests. |
| `scripts/` | National data builders, source monitoring, and supporting automation. |
| `tests/` | Repository-level frontend, data, and regression tests. |
| `docs/enterprise/` | Architecture, policy, operational, and deployment documentation. |
| `.github/workflows/` | CI, data refresh, security analysis, and deployment automation. |

### Public API route families

The exact response contract is defined by the Worker source and tests. The main route families include:

| Route | Purpose |
|---|---|
| `GET /healthz`, `GET /readyz`, `GET /version` | Service health, readiness, and deployed version. |
| `GET /api/usa/states` | National jurisdiction package index. |
| `GET /api/usa/counties?state_fips=18` | State-scoped county geography example (Indiana FIPS 18). |
| `GET /api/community/health` | Community API health and network count. |
| `GET /api/community/networks` | Service-network definitions. |
| `GET /api/community/resources` | Official referral/resource entry points. |
| `GET /api/community/providers?zip=47620&radius=25` | ZIP/ZCTA-based provider discovery where data is available. |
| `/api/community/*` | Community submissions, review, facility opt-in, Crisis Watch, service-gap, Beacon, and related workflow routes, subject to authentication and activation gates. |
| `/v1/*` | Versioned API contracts implemented by the Worker. |

A route existing in source code does not mean its write operation is enabled in production. Check live readiness, authentication, configuration, and workflow state before relying on it.

---

## GODFirst AI and human-governance guardrails

The platform follows this principle:

**AI discovers and organizes. Evidence supports. Humans decide. Systems enforce.**

1. **Human authority remains final.** Automated systems may retrieve, compare, calculate, flag, and organize. They do not silently decide eligibility, publish sensitive records, approve applicants, or submit applications.
2. **No fabricated facts.** Missing information stays UNKNOWN or UNAVAILABLE. Do not infer a service, boundary, award, deadline, or eligibility from an incomplete record.
3. **Evidence is traceable.** Keep source URLs, timestamps, record identifiers, and review status with claims where the system supports them.
4. **Faith is never a service gate.** No belief test, worship requirement, proselytizing condition, or preferential service treatment. Faith-based and non-faith-based providers are treated on the same evidence terms.
5. **Privacy comes first.** Do not submit beneficiary names, medical details, case notes, Social Security numbers, immigration status, personal contact details, or other sensitive personal information to public workflows.
6. **Independent review matters.** Moderated publication requires distinct reviewer identities and jurisdiction-scoped authority. Submitters cannot approve their own submissions.
7. **Drafts remain drafts.** A generated document is not an official application. People and authorized organizations own their decisions and submissions.
8. **Grace includes correction.** Errors should be correctable through accountable review, audit history, and transparent status changes.
9. **Equal dignity.** Every person and community receives the same respect regardless of faith, background, location, or resources.

Read the full [GODFirst AI Guardrails](docs/enterprise/GODFIRST-AI-GUARDRAILS.md).

---

## Engineering research and security references

The platform's engineering decisions are evidence-led and cost-aware. The following research notes explain which external techniques are adopted, which are deferred, and why:

- [Cloudflare Workers AI and open-source model evaluation](docs/ai-tooling-evaluation.md) — includes the DeepSeek V4.1 Flash 1214 assessment, free-plan model candidates, privacy controls, and human-verification requirements.
- [File operations security reference](docs/enterprise/FILE-OPERATIONS-SECURITY-REFERENCE.md) — adopts FileRise-inspired authorization, filename validation, archive safety, and save-recovery requirements without introducing a separate PHP file server.
- [Cloudflare Free-tier operations runbook](docs/enterprise/CLOUDFLARE-FREE-TIER-RUNBOOK.md) — production topology, quotas, deployment lanes, and operational verification.
- [National Beacon Ecosystem](docs/enterprise/NATIONAL-BEACON-ECOSYSTEM.md) — HSDS-compatible directory profile, source-authority registry, Indiana discovery package, human verification, privacy-minimized referrals, partner gates, and D1 migrations 0011–0013.
- [Lighthouse Organization Gateway](docs/enterprise/LIGHTHOUSE-ORGANIZATION-GATEWAY.md)
- [One Living Lighthouse Experience Architecture](docs/enterprise/ONE-LIVING-LIGHTHOUSE-EXPERIENCE-ARCHITECTURE.md) — maps the Welcome Desk, Hope Desk, Caregiver Sanctuary, Lighthouse Academy, Agency Workspace, community planting, and the moderation gates for stories and volunteer workflows.
- [National Church and Faith-Community Discovery Sources](docs/enterprise/NATIONAL-CHURCH-DISCOVERY-SOURCES.md) — researched national and regional congregation finders plus official legal-entity corroboration links for all 50 states, DC, and Puerto Rico. This is a discovery index, not a complete church census.
- [State-by-State Resource API Integration](docs/enterprise/STATE-BY-STATE-RESOURCE-API-INTEGRATION.md) — 50-state HFA baseline, federal master directories, source authorization gates, program lifecycle, and national Beacon API contracts.
- [Zero-dollar architecture](docs/enterprise/ZERO-DOLLAR.md) — the no-card, self-hostable design constraints.

## Privacy, safety, and responsible use

- Public browsing does not require an account.
- Personal pipeline and draft data are browser-local where those tools use local storage; they do not automatically synchronize between devices.
- Do not put secrets, access tokens, beneficiary information, or confidential project records in GitHub issues, commits, public files, or chat.
- The platform is not an emergency service. For immediate danger call 911; for the U.S. Suicide & Crisis Lifeline call or text 988; for local social-service referrals call 211.
- Contact a provider directly to confirm current hours, intake, capacity, service area, and eligibility.
- Confirm all grant terms and deadlines with the awarding agency's current notice and official application system.
- Keep exports and draft documents in an approved private records location.
- Offline snapshots may be stale. Reconnect and verify source freshness before acting.

## Contributing and reporting corrections

Community knowledge improves when corrections are evidence-backed and handled respectfully.

- Report a bug or suggest a feature through [GitHub Issues](https://github.com/ATphobia22/i-CARE-GODFirst-USA/issues).
- For a factual correction, include the official primary-source URL, the affected record or jurisdiction, and the date you checked it.
- Do not post personal information, passwords, tokens, private applications, or beneficiary case details.
- Review [CONTRIBUTING.md](CONTRIBUTING.md) before submitting code or data changes.
- Changes to public data should preserve provenance, timestamps, evidence status, and the distinction between listed and human-verified information.
- Run the relevant tests before proposing changes.

## License

The repository includes the [GNU General Public License v3.0](LICENSE). Review the license file for the full terms.

## Project promise

**One place. One query. One record of truth. Every community.**

Not one church over another. Not one town over another. Not one person more worthy than the next.

A place to find a next step. A way to make public information easier to reach. A framework for neighbors, public servants, nonprofits, and community organizations to work with care, evidence, accountability, and hope.

**God First. Love · Mercy · Amazing Grace.**

## State Beacon packages

The national faith and community Beacon registry is published as lazily loaded jurisdiction packages. See [the package contract and trust policy](docs/enterprise/STATE-BEACON-PACKAGES.md) and [the JSON Schema](schemas/state-beacon-package.schema.json). Build with `python scripts/national/build_faith_beacon_index.py`.
