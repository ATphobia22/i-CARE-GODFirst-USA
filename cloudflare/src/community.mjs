// i-CARE GODFirst USA — public community-assistance network API.
// The catalog describes official pathways and reference directories, not local providers.
// It intentionally stores no beneficiary PII and never decides eligibility.
import { STATE_FIPS, STATE_NAMES, normalizeState } from "./connectors.mjs";
import { handleCommunityProvidersRequest, handleCommunityProviderCorrectionsRequest, handleCommunityProviderStatusReviewRequest } from "./community-providers.mjs";
import { handleCommunityWorkflowRequest } from "./community-workflows.mjs";

export const COMMUNITY_VERSION = "1.3.0";
export const COMMUNITY_NETWORKS = Object.freeze([
  { id: "basic-needs", name: "Compassion & Basic Needs", description: "Food, utilities, emergency assistance, poverty-relief navigation and Community Action referrals.", services: ["food", "utilities", "emergency-assistance", "poverty-relief"], lead_agencies: ["HHS", "Community Action Agencies", "United Way 211"] },
  { id: "housing-stability", name: "Housing & Stability", description: "Homelessness response, shelter navigation, housing counseling and community development.", services: ["shelter", "homelessness-prevention", "rental-assistance", "housing-counseling"], lead_agencies: ["HUD", "Continuums of Care", "Public Housing Agencies"] },
  { id: "education-digital", name: "Education & Digital Access", description: "Libraries, literacy, tutoring, youth development, technology access and family learning.", services: ["libraries", "literacy", "tutoring", "digital-access", "youth-development"], lead_agencies: ["IMLS", "Department of Education", "State Library Agencies"] },
  { id: "employment-restoration", name: "Employment & Restoration", description: "Workforce development, career pathways, reentry, mentoring and employment-rights information.", services: ["job-training", "career-services", "reentry", "mentoring", "employment-rights"], lead_agencies: ["Department of Labor", "Department of Justice", "Office of Special Counsel"] },
  { id: "health-family", name: "Health & Family Support", description: "Family support, community health referrals, prevention, victim support and optional spiritual care.", services: ["family-support", "community-health", "prevention", "victim-support", "voluntary-spiritual-support"], lead_agencies: ["HHS", "HRSA", "SAMHSA", "Community Organizations"] }
]);

const ref = (id, name, agency, network, url, summary, useCases, kind = "official_resource", notes = "") => ({
  id, name, agency, network, url, summary, use_cases: useCases, resource_type: kind,
  eligibility_status: "NOT_ASSESSED", opportunity_status: "NOT_A_GRANT_STATUS",
  verification_status: "REFERENCE_ONLY", last_verified_at: null,
  eligibility_notes: notes || "Confirm current program rules, geographic coverage, application periods and provider participation with the responsible organization."
});

export const COMMUNITY_RESOURCES = Object.freeze([
  ref("hhs-csbg", "Community Services Block Grant (CSBG)", "U.S. Department of Health and Human Services — Administration for Children and Families", "basic-needs", "https://acf.gov/ocs/programs-services/csbg", "Federal poverty-relief program administered through states and local eligible entities; use the state CSBG office and local Community Action network to locate the correct entry point.", ["food", "utilities", "employment", "education", "housing-stability"], "federal_program", "Funding generally flows through state-designated entities and Community Action Agencies; this page is not a direct household application or an open grant notice."),
  Object.assign(ref("indiana-csbg", "Indiana Community Services Block Grant and Community Action Agencies", "Indiana Housing and Community Development Authority", "basic-needs", "https://www.in.gov/ihcda/program-partners/community-services-block-grant-csbg/", "Indiana's CSBG administering agency and referral entry point for its Community Action Agency network.", ["food", "utilities", "housing", "employment", "emergency-assistance"], "state_program", "The state agency explains how selected Community Action Agencies receive CSBG funds; contact the agency or local CAA to verify county coverage, service availability and eligibility."), { state_code: "IN" }),
  ref("community-action-locator", "Find a Community Action Agency", "Community Action Partnership", "basic-needs", "https://communityactionpartnership.com/find-a-cap/", "National association locator for Community Action Agencies. Confirm the service area and current services directly with the listed agency.", ["food", "utilities", "emergency-assistance", "financial-stability"], "national_directory", "A directory listing does not establish current capacity, eligibility or availability."),
  ref("211", "211 Community Resource Navigation", "United Way 211", "basic-needs", "https://www.211.org/", "Connects people with local social-service referral systems, which vary by location.", ["food", "housing", "utilities", "health", "family-support"], "referral_directory", "Referral availability and intake rules are determined by the local 211 operator and provider."),
  ref("hud-coc", "Continuum of Care Program", "U.S. Department of Housing and Urban Development", "housing-stability", "https://www.hud.gov/hud-partners/community-coc", "Community-wide homelessness response and funding framework involving designated geographic Continuums of Care and eligible project applicants.", ["shelter", "homelessness-prevention", "supportive-housing"], "federal_program", "The local CoC or coordinated-entry system determines local access. A CoC grant is not a direct household benefit application."),
  ref("hud-coc-competition", "Continuum of Care Competition", "U.S. Department of Housing and Urban Development", "housing-stability", "https://www.hud.gov/hud-partners/coc-program-competition", "Official competition announcements, notices, application materials and updates for CoC applicants.", ["homelessness-services", "supportive-housing", "community-partnerships"], "grant_program", "Competition dates and legal status can change; use the current HUD notice and court or agency updates before acting."),
  ref("hud-funding", "HUD Funding Opportunities", "U.S. Department of Housing and Urban Development", "housing-stability", "https://www.hud.gov/hud-partners/grants-info-funding-opps", "Official HUD notices of funding opportunities, forecasts and award information.", ["community-development", "affordable-housing", "homelessness"], "grant_directory", "Each NOFO controls eligible applicants, deadlines, match and application requirements."),
  ref("hud-shelter", "HUD Find Shelter", "U.S. Department of Housing and Urban Development", "housing-stability", "https://www.hud.gov/findshelter", "HUD public shelter and housing assistance navigation entry point.", ["emergency-shelter", "housing-navigation"], "referral_directory", "Call the provider or local coordinated-entry contact to confirm current openings and access requirements."),
  ref("imls-pls", "Public Libraries Survey (PLS)", "Institute of Museum and Library Services", "education-digital", "https://www.imls.gov/research-evaluation/surveys/public-libraries-survey-pls", "Annual public-use library system and outlet data useful for building a national library access-point index.", ["library-locations", "digital-access", "literacy", "workforce-access"], "public_dataset", "Survey records describe reporting-year institutions and services; they do not prove today's hours, staffing or program availability."),
  ref("imls-map", "IMLS Map and Library Resources", "Institute of Museum and Library Services", "education-digital", "https://www.imls.gov/map", "Map-based access to IMLS library and museum information and selected grant-related resources.", ["library-network", "community-access"], "official_directory", "Confirm individual location details with the library or state library agency."),
  ref("ed-promise-neighborhoods", "Promise Neighborhoods", "U.S. Department of Education", "education-digital", "https://www.ed.gov/grants-and-programs/grants-birth-grade-12/school-and-community-improvement-grants/promise-neighborhoods-pn-84215n", "Place-based cradle-to-career partnership model connecting schools, families and community services.", ["youth-development", "family-support", "education", "community-partnerships"], "federal_program", "The FY 2026 competition page lists a past application window; do not present it as currently open. Check the live page for a future competition."),
  ref("ed-community-schools", "Full-Service Community Schools", "U.S. Department of Education", "education-digital", "https://www.ed.gov/grants-and-programs/grants-birth-grade-12/school-and-community-improvement-grants/full-service-community-schools-program-fscs", "Integrated academic, social, health and family supports delivered through school-community partnerships.", ["tutoring", "family-engagement", "health-referrals", "youth-development"], "federal_program", "Lead-applicant and partnership eligibility are competition-specific; i-CARE should not imply direct eligibility."),
  ref("dol-grants", "Department of Labor Grants", "U.S. Department of Labor", "employment-restoration", "https://www.dol.gov/grants", "Official grant announcements, active-grantee information and application guidance for worker and job-seeker programs.", ["job-training", "career-pathways", "workforce-partnerships"], "grant_directory", "Read the specific funding announcement and applicant eligibility requirements."),
  ref("dol-apply", "DOL Grant Application Guidance", "U.S. Department of Labor — Employment and Training Administration", "employment-restoration", "https://www.dol.gov/agencies/eta/grants/apply", "Guidance on registrations, finding grant opportunities, eligibility review and application preparation.", ["grant-readiness", "workforce-partnerships"], "application_guidance", "SAM.gov registration and other requirements depend on the award and applicant role."),
  ref("careeronestop", "CareerOneStop", "U.S. Department of Labor — Employment and Training Administration", "employment-restoration", "https://www.careeronestop.org/", "Department of Labor-sponsored career, training, job-search, resume, interview and American Job Center navigation tools.", ["job-search", "career-planning", "training", "resume", "interviews"], "federal_referral_directory", "CareerOneStop provides information and referrals; hiring, training enrollment and program eligibility are controlled by the relevant employer or provider."),
  ref("doj-faith-archive", "DOJ Faith-Based and Community Initiatives Archive", "U.S. Department of Justice", "employment-restoration", "https://www.justice.gov/archive/fbci/index.html", "Historical archive of faith-based and community organization guidance, including capacity-building and service partnership materials.", ["reentry", "victim-services", "youth-mentoring", "nonprofit-capacity"], "historical_archive", "Archived material is historical; verify current law, agency contacts, grant notices and program requirements independently."),
  ref("bja-reentry", "Community-Based Reentry Program (Second Chance Act)", "U.S. Department of Justice — Bureau of Justice Assistance", "employment-restoration", "https://bja.ojp.gov/program/cb-reentry/overview", "Federal reentry program supporting comprehensive pre-release and post-release services, including mentoring, education, employment, housing and behavioral-health referrals.", ["reentry", "mentoring", "employment", "housing", "family-reunification"], "federal_program", "Funding notices identify eligible lead applicants; this reference does not establish an open competition or i-CARE eligibility."),
  ref("osc", "U.S. Office of Special Counsel", "U.S. Office of Special Counsel", "employment-restoration", "https://osc.gov/", "Federal employee and applicant information concerning prohibited personnel practices, whistleblower disclosures, Hatch Act and USERRA matters.", ["federal-employment-rights", "whistleblower-information"], "federal_resource", "OSC is an independent federal oversight agency, not a general grant funder or a general-purpose employment complaint office."),
  ref("samhsa-find-treatment", "FindTreatment.gov", "Substance Abuse and Mental Health Services Administration", "health-family", "https://findtreatment.gov/", "Confidential and anonymous locator for mental-health and substance-use treatment facilities in the United States and territories.", ["mental-health", "substance-use", "behavioral-health", "family-support"], "federal_referral_directory", "Call the facility before visiting to confirm services, intake availability, payment options and current capacity."),
  ref("hhs-hrsa", "HRSA Find a Health Center", "Health Resources and Services Administration", "health-family", "https://findahealthcenter.hrsa.gov/", "Locator for HRSA-supported health centers; users should contact a center to confirm services and appointment availability.", ["primary-care", "community-health", "family-health"], "referral_directory", "Provider services, eligibility, fees and appointment availability must be confirmed with the health center."),
  ref("foia-oip", "DOJ Office of Information Policy", "U.S. Department of Justice", "health-family", "https://www.justice.gov/oip", "FOIA policy, training and guidance for people seeking federal agency records.", ["public-information", "government-accountability"], "federal_resource", "FOIA is a records-access process, not a grant or benefits application system; exemptions and response times apply."),
  ref("foia-gov", "FOIA.gov", "U.S. Department of Justice", "health-family", "https://www.foia.gov/", "Federal FOIA request guidance and agency request entry points.", ["public-records", "government-transparency"], "federal_portal", "Requests go to the agency holding the records and are subject to statutory exemptions."),
  ref("treasury-cdfi", "CDFI Fund", "U.S. Department of the Treasury", "basic-needs", "https://www.cdfifund.gov/", "Programs supporting certified community development financial institutions and financing in underserved communities.", ["responsible-financing", "small-business", "community-facilities", "housing"], "federal_program", "CDFI awards and financing are subject to specialized applicant and certification requirements; i-CARE is not presumed eligible."),
  ref("sec-investor", "Investor.gov — Investor Education", "U.S. Securities and Exchange Commission", "basic-needs", "https://www.investor.gov/", "Investor education, fraud prevention and tools for understanding investment risks.", ["financial-literacy", "fraud-prevention"], "consumer_education", "Educational information only; not individualized investment, legal or tax advice."),
  ref("white-house-faith", "White House Faith Office — Establishment", "The White House", "health-family", "https://www.whitehouse.gov/presidential-actions/2025/02/establishment-of-the-white-house-faith-office/", "Executive-branch policy reference concerning faith-based and community organization engagement.", ["faith-based-partnership-policy", "community-partnerships"], "policy_reference", "Policy reference only; not a grant application portal or evidence of a secured partnership."),
  ref("dod-irt", "Innovative Readiness Training", "U.S. Department of Defense", "health-family", "https://irt.defense.gov/Community/", "Community project pathway that aligns qualifying civil-military projects with military training requirements.", ["community-health", "construction", "transportation", "cybersecurity"], "federal_program", "Project acceptance depends on statutory authority, military training value and program review; no partnership is implied."),
  ref("commerce-ntia", "NTIA Broadband Data and Programs", "National Telecommunications and Information Administration", "education-digital", "https://www.ntia.gov/", "Federal broadband policy, programs and data supporting digital access planning.", ["broadband", "digital-equity", "technology-access"], "federal_resource", "Program status and eligible applicant roles vary by funding notice."),
  ref("state-eca", "Educational and Cultural Affairs Grant Opportunities", "U.S. Department of State", "education-digital", "https://www.state.gov/eca-grant-opportunities/", "Official international exchange and cultural-affairs funding notices.", ["international-exchange", "cultural-learning"], "grant_directory", "Relevant primarily to international exchange work, not routine domestic assistance."),
  ref("connectlive", "ConnectLive Services", "ConnectLive (private vendor)", "education-digital", "https://connectlive.com/", "Private-sector webcast, video and communications vendor reference for possible future procurement evaluation.", ["volunteer-training", "webinars", "partner-conferences"], "private_vendor", "Not a federal agency, grantmaker or confirmed i-CARE partner. Evaluate procurement, security, privacy, accessibility and cost independently.")
]);

const INDIANA_CSBG_FINDER = Object.freeze({ id: "indiana-csbg", name: "Indiana Community Action and CSBG network", url: "https://www.in.gov/ihcda/program-partners/community-services-block-grant-csbg/", description: "Indiana Housing and Community Development Authority administers CSBG and identifies the Community Action Agency network; contact the agency to confirm local services." });

const LOCAL_FINDERS = Object.freeze([
  { id: "211", name: "Local community services", url: "https://www.211.org/", description: "Start with the local 211 operator for food, utilities, rent and family-service referrals." },
  { id: "community-action", name: "Community Action Agency", url: "https://communityactionpartnership.com/find-a-cap/", description: "Find the Community Action network serving the ZIP code." },
  { id: "hud-shelter", name: "Shelter and housing navigation", url: "https://www.hud.gov/findshelter", description: "Use HUD's shelter and housing assistance entry point; confirm availability directly." },
  { id: "library", name: "Public library access points", url: "https://www.imls.gov/research-evaluation/surveys/public-libraries-survey-pls", description: "Use the IMLS public library dataset as a research starting point; verify hours and services locally." },
  { id: "health-center", name: "Community health centers", url: "https://findahealthcenter.hrsa.gov/", description: "Find HRSA-supported health centers and contact them about current services." },
  { id: "samhsa", name: "Mental-health and substance-use treatment", url: "https://findtreatment.gov/", description: "Search SAMHSA's confidential and anonymous treatment locator; call facilities to confirm current services and intake." },
  { id: "careeronestop", name: "Career, training and job-search support", url: "https://www.careeronestop.org/", description: "Use Department of Labor-sponsored tools to find jobs, training, resumes, interviews and American Job Centers." }
]);

function json(data, status = 200, origin = "") {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "public, max-age=300, stale-while-revalidate=900",
    "x-content-type-options": "nosniff",
    "x-icare-community-version": COMMUNITY_VERSION,
    "referrer-policy": "strict-origin-when-cross-origin"
  };
  const allowed = new Set(["https://tri-state-grant-matrix.pages.dev", "https://atphobia22.github.io"]);
  if (allowed.has(origin)) {
    headers["access-control-allow-origin"] = origin;
    headers.vary = "Origin";
  }
  return new Response(JSON.stringify(data), { status, headers });
}
function base(route) {
  return { schema: "icare.community_network.v1", route, version: COMMUNITY_VERSION,
    retrieved_at: new Date().toISOString(), eligibility_verified: false,
    provider_availability_verified: false,
    notice: "Directory references are not service guarantees. Confirm coverage, hours, intake, eligibility and availability directly with each provider. No religious participation is required to access public assistance." };
}
function page(params) {
  const limit = params.has("limit") ? Number(params.get("limit")) : 50;
  const offset = params.has("offset") ? Number(params.get("offset")) : 0;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isInteger(offset) || offset < 0 || offset > 10000) return null;
  return { limit, offset };
}
function safeHttps(value) {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}
function validateCatalog() {
  const networkIds = new Set(COMMUNITY_NETWORKS.map((n) => n.id));
  const ids = new Set();
  for (const item of COMMUNITY_RESOURCES) {
    if (ids.has(item.id) || !networkIds.has(item.network) || !safeHttps(item.url)) throw new Error("Invalid community resource catalog record: " + item.id);
    ids.add(item.id);
  }
  return true;
}
validateCatalog();

export function searchCommunityResources(params = new URLSearchParams()) {
  const pg = page(params);
  if (!pg) return { status: 400, body: { detail: "Invalid pagination (limit 1-100, offset 0-10000)" } };
  const q = String(params.get("q") || "").trim().toLowerCase();
  const network = String(params.get("network") || "").trim();
  const stateRaw = String(params.get("state") || "").trim();
  const zip = String(params.get("zip") || "").trim();
  if (q.length > 120) return { status: 400, body: { detail: "Search query exceeds 120 characters" } };
  if (zip && !/^\d{5}$/.test(zip)) return { status: 400, body: { detail: "ZIP must contain exactly five digits" } };
  if (network && !COMMUNITY_NETWORKS.some((n) => n.id === network)) return { status: 400, body: { detail: "Unknown service network" } };
  let state = null;
  if (stateRaw) {
    state = normalizeState(stateRaw);
    if (!state) return { status: 400, body: { detail: "Unknown state or territory code" } };
  }
  let items = COMMUNITY_RESOURCES.filter((r) => (!network || r.network === network) && (!state || !r.state_code || r.state_code === state));
  if (q) items = items.filter((r) => [r.name, r.agency, r.summary, r.network, ...r.use_cases].join(" ").toLowerCase().includes(q));
  return { status: 200, body: {
    ...base("/api/community/resources"),
    filters: { q: q || null, network: network || null, state, zip: zip || null },
    state_context: state ? { code: state, name: STATE_NAMES[state], state_fips: STATE_FIPS[state], affects_local_provider_results: false } : null,
    total: items.length, limit: pg.limit, offset: pg.offset,
    items: items.slice(pg.offset, pg.offset + pg.limit),
    local_referral_links: zip || state ? [...LOCAL_FINDERS, ...(state === "IN" ? [INDIANA_CSBG_FINDER] : [])] : [],
    local_provider_records: "NOT_YET_PUBLISHED",
    source_policy: "Each resource is a reference entry. Provider locations and current service availability are not inferred from federal program descriptions."
  }};
}

export async function handleCommunityRequest(request, env = {}) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin") || "";
  if (request.method === "OPTIONS") {
    const headers = { "access-control-allow-methods": "GET, HEAD, POST, OPTIONS", "access-control-allow-headers": "Content-Type", "access-control-max-age": "86400" };
    if (["https://tri-state-grant-matrix.pages.dev", "https://atphobia22.github.io"].includes(origin)) headers["access-control-allow-origin"] = origin;
    return new Response(null, { status: 204, headers });
  }
  const workflow = await handleCommunityWorkflowRequest(request, env);
  if (workflow) return workflow;
  if (url.pathname === "/api/community/providers/corrections" || url.pathname === "/v1/community/providers/corrections") {
    return handleCommunityProviderCorrectionsRequest(request, env);
  }
  if (url.pathname === "/api/community/providers/status-review" || url.pathname === "/v1/community/providers/status-review") {
    return handleCommunityProviderStatusReviewRequest(request, env);
  }
  if (!["GET", "HEAD"].includes(request.method)) return json({ detail: "Community reference API is read-only except for provider correction submissions" }, 405, origin);
  if (url.pathname === "/api/community/providers" || url.pathname === "/v1/community/providers") {
    return handleCommunityProvidersRequest(request, env);
  }
  if (url.pathname === "/api/community/networks" || url.pathname === "/v1/community/networks") {
    return json({ ...base("/api/community/networks"), total: COMMUNITY_NETWORKS.length, items: COMMUNITY_NETWORKS }, 200, origin);
  }
  if (url.pathname === "/api/community/resources" || url.pathname === "/v1/community/resources") {
    const result = searchCommunityResources(url.searchParams);
    return json(result.body, result.status, origin);
  }
  if (url.pathname === "/api/community/health" || url.pathname === "/v1/community/health") {
    return json({ ...base("/api/community/health"), status: "ready", networks: COMMUNITY_NETWORKS.length, reference_resources: COMMUNITY_RESOURCES.length, writable: false, personal_data_stored: false, writable_corrections: true }, 200, origin);
  }
  return null;
}
