import sourcesDocument from "../../site/data/community/national-beacon-sources.json" with { type: "json" };
import indianaDocument from "../../site/data/community/indiana-beacon-package.json" with { type: "json" };
import nationalStateDocument from "../../site/data/community/national-state-resource-index.json" with { type: "json" };
import { handleCommunityProvidersRequest } from "./community-providers.mjs";

export const BEACON_SOURCE_AUTHORITIES = Object.freeze(sourcesDocument.sources);
export const INDIANA_BEACON_PACKAGE = Object.freeze(indianaDocument);
export const NATIONAL_STATE_DIRECTORY = Object.freeze(nationalStateDocument);

const EXPECTED_STATE_CODES = new Set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
const EXPECTED_TERRITORY_CODES = new Set(["DC", "AS", "GU", "MP", "PR", "VI"]);
const REQUIRED_MASTER_SOURCE_IDS = [
  "usagov-state-social-services", "acf-liheap-state-territory-directory",
  "usda-snap-state-directory", "usda-wic-state-agencies", "medicaid-state-agencies",
  "acf-tanf-state-programs", "ncsha-state-hfas", "988-crisis-centers",
  "nvoad-state-territory", "hrsa-find-health-center"
];

export function validateNationalStateDirectory(document) {
  const errors = [];
  if (!document || typeof document !== "object" || !Array.isArray(document.states) || document.states.length !== 50) {
    return { ok: false, errors: ["Exactly 50 state records are required."] };
  }
  const codes = new Set();
  const fips = new Set();
  const masterSources = Array.isArray(document.master_sources) ? document.master_sources : [];
  const sourceIds = new Set(masterSources.map((source) => source.id));
  if (sourceIds.size !== masterSources.length || REQUIRED_MASTER_SOURCE_IDS.some((id) => !sourceIds.has(id))) {
    errors.push("The national directory must retain every unique authoritative master-source reference.");
  }
  if ([...EXPECTED_STATE_CODES].some((code) => !document.states.some((state) => state.code === code)) ||
      document.states.some((state) => !EXPECTED_STATE_CODES.has(state.code))) {
    errors.push("The national directory must contain the complete 50-state postal-code set.");
  }
  const territoryCodes = Array.isArray(document.coverage?.territories) ? document.coverage.territories : [];
  if (territoryCodes.length !== EXPECTED_TERRITORY_CODES.size ||
      territoryCodes.some((code) => !EXPECTED_TERRITORY_CODES.has(code)) ||
      [...EXPECTED_TERRITORY_CODES].some((code) => !territoryCodes.includes(code))) {
    errors.push("The national directory must identify DC and all five U.S. territories.");
  }
  const territoryRecords = Array.isArray(document.territories) ? document.territories : [];
  const actualTerritoryCodes = new Set(territoryRecords.map((territory) => territory.code));
  if (territoryRecords.length !== EXPECTED_TERRITORY_CODES.size ||
      actualTerritoryCodes.size !== territoryRecords.length ||
      [...EXPECTED_TERRITORY_CODES].some((code) => !actualTerritoryCodes.has(code))) {
    errors.push("The national directory must contain a record for DC and each of the five U.S. territories.");
  }
  for (const source of masterSources) {
    if (typeof source.id !== "string" || typeof source.url !== "string" || !source.url.startsWith("https://") ||
        source.partner_state !== "NOT_PARTNERED" || source.service_availability !== "NOT_ASSERTED") {
      errors.push("Every master source must have an HTTPS authority URL and explicit non-partnership semantics.");
    }
  }
  for (const state of document.states) {
    if (!/^[A-Z]{2}$/.test(state.code || "") || codes.has(state.code)) errors.push("State codes must be unique two-letter uppercase codes.");
    if (!/^\d{2}$/.test(state.fips || "") || fips.has(state.fips)) errors.push("State FIPS codes must be unique two-digit strings.");
    codes.add(state.code);
    fips.add(state.fips);
    if (!state.housing_finance_agency?.url?.startsWith("https://") || state.housing_finance_agency.partner_state !== "NOT_PARTNERED") {
      errors.push("Every state HFA entry must use HTTPS and remain explicitly unpartnered.");
    }
    if (state.housing_finance_agency.source_id !== "ncsha-state-hfas" || !sourceIds.has(state.housing_finance_agency.source_id)) {
      errors.push("Every HFA entry must retain the NCSHA source reference.");
    }
    for (const field of ["benefits_master_directory","liheap_master_directory","snap_master_directory","wic_master_directory","medicaid_master_directory","tanf_master_directory","crisis_master_directory","voad_master_directory","health_locator"]) {
      if (typeof state[field] !== "string" || !state[field].startsWith("https://")) errors.push("State master directory links must be HTTPS.");
    }
    if (state.local_211_api_access !== "AUTHORIZATION_REQUIRED" || state.state_specific_provider_records !== "PARTIAL_NATIONAL_PROVIDER_SNAPSHOT_CATEGORY_GAPS") {
      errors.push("211 authorization and partial provider-category coverage must remain explicit.");
    }
  }
  for (const jurisdiction of [...document.states, ...(Array.isArray(document.territories) ? document.territories : [])]) {
    const candidate = jurisdiction.liheap_program;
    if (!candidate || candidate.jurisdiction_code !== jurisdiction.code || candidate.jurisdiction_name !== jurisdiction.name ||
        candidate.source_provenance !== "USER_SUPPLIED_RESEARCH" || candidate.source_status !== "USER_SUPPLIED_CANDIDATE" ||
        candidate.verification_state !== "REVALIDATION_REQUIRED" || candidate.publication_state !== "DISCOVERY_ONLY" ||
        candidate.partner_state !== "NOT_PARTNERED" || candidate.service_availability !== "PROGRAM_YEAR_AND_LOCAL_INTAKE_NOT_VERIFIED") {
      errors.push("Every jurisdiction LIHEAP record must remain a discovery-only, unpartnered research candidate.");
      continue;
    }
    if (candidate.url?.startsWith("http://") && candidate.url_security !== "TLS_REDIRECT_NOT_VERIFIED") {
      errors.push("HTTP LIHEAP candidate URLs must remain blocked until TLS redirects are checked.");
    } else if (candidate.url?.startsWith("https://") && candidate.url_security !== "HTTPS_SCHEME_NOT_REVALIDATED") {
      errors.push("HTTPS LIHEAP candidate URLs must remain unverified until the destination is checked.");
    } else if (!candidate.url && candidate.url_security !== "NOT_PUBLISHED_IN_SUPPLIED_DIRECTORY") {
      errors.push("Missing LIHEAP URLs must be represented as not published, never invented.");
    }
    if (candidate.phone && candidate.phone_verification !== "NOT_REVALIDATED") {
      errors.push("LIHEAP phone numbers must remain unverified until independently checked.");
    }
  }
  const programIds = new Set();
  for (const program of document.program_status || []) {
    if (programIds.has(program.id)) errors.push("Program IDs must be unique.");
    programIds.add(program.id);
    if (["acp","lihwap","era2"].includes(program.id) && (program.publish_as_active !== false || !String(program.status).startsWith("ENDED"))) {
      errors.push("Sunsetted federal programs must remain excluded from active listings.");
    }
  }
  for (const source of document.master_sources || []) {
    if (source.partner_state !== "NOT_PARTNERED" || source.service_availability !== "NOT_ASSERTED") {
      errors.push("Master directory records must not imply partnership or provider availability.");
    }
  }
  return { ok: errors.length === 0, errors };
}

const nationalStateValidation = validateNationalStateDirectory(NATIONAL_STATE_DIRECTORY);
if (!nationalStateValidation.ok) throw new Error("Invalid national state resource index: " + nationalStateValidation.errors.join(" "));


const RESOURCE_BY_ID = new Map(INDIANA_BEACON_PACKAGE.resources.map((resource) => [resource.id, resource]));
const NEED_CATEGORIES = new Set([
  "food","housing","utilities","mental_health","suicide_prevention","substance_use",
  "snap","medicaid","tanf","energy_assistance","heating","veterans","local_services",
  "emergency_assistance","burial","essential_needs","health","legal_aid","family_support",
  "child_welfare_partner_referrals","household_goods","food_bank","pantry_network",
  "community_clinic","civil_legal_services","homelessness","emergency_shelter"
]);
const REFERRAL_TRANSITIONS = Object.freeze({
  PREPARED: new Set(["SUBMITTED","WITHDRAWN","EXPIRED"]),
  SUBMITTED: new Set(["RECEIVED","ACCEPTED","DECLINED","REDIRECTED","UNDELIVERABLE","WITHDRAWN","EXPIRED"]),
  RECEIVED: new Set(["ACCEPTED","DECLINED","REDIRECTED","UNDELIVERABLE","WITHDRAWN","EXPIRED"]),
  ACCEPTED: new Set(["SERVICE_PENDING","WITHDRAWN","EXPIRED"]),
  DECLINED: new Set(["SUBMITTED","EXPIRED","CLOSED"]),
  REDIRECTED: new Set(["SUBMITTED","WITHDRAWN","EXPIRED"]),
  SERVICE_PENDING: new Set(["SERVICE_PROVIDED","UNRESOLVED","WITHDRAWN","EXPIRED"]),
  SERVICE_PROVIDED: new Set(["CLOSED"]),
  UNRESOLVED: new Set(["SUBMITTED","CLOSED"]),
  UNDELIVERABLE: new Set(["SUBMITTED","EXPIRED","CLOSED"]),
  WITHDRAWN: new Set(["CLOSED"]),
  EXPIRED: new Set(["CLOSED"]),
  CLOSED: new Set()
});

const VERIFICATION_TRANSITIONS = Object.freeze({
  SUBMITTED: { VERIFY_SOURCE: "SOURCE_VERIFIED" },
  SOURCE_VERIFIED: { CONFIRM_PROVIDER: "PROVIDER_CONFIRMED" },
  PROVIDER_CONFIRMED: { APPROVE_INDEPENDENT_REVIEW: "INDEPENDENT_REVIEW_COMPLETE" },
  INDEPENDENT_REVIEW_COMPLETE: { PUBLISH: "PUBLISHED" }
});

const FORBIDDEN_KEYS = /(?:resident.?name|full.?name|first.?name|last.?name|person.?name|client.?name|beneficiary.?name|patient.?name|email|phone|address|contact|date.?of.?birth|ssn|social.?security|medical|diagnosis|medication|immigration|case.?note|narrative|password|token|credential|resident.?id)/i;

function json(request, env, body, status = 200, privateResponse = false) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "x-content-type-options": "nosniff",
    "cache-control": privateResponse ? "no-store" : "public, max-age=300"
  };
  const origin = request.headers.get("Origin");
  const allowed = String(env.PUBLIC_ORIGIN || "https://tri-state-grant-matrix.pages.dev")
    .split(",").map((value) => value.trim()).filter(Boolean);
  if (origin && allowed.includes(origin)) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-methods"] = "GET, HEAD, POST, OPTIONS";
    headers["access-control-allow-headers"] = "Content-Type, Authorization";
    headers.vary = "Origin";
  }
  return new Response(request.method === "HEAD" ? null : JSON.stringify(body), { status, headers });
}

function problem(request, env, status, detail) {
  return json(request, env, { status, detail }, status, true);
}

function containsForbiddenData(value, path = "") {
  if (!value || typeof value !== "object") return false;
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.test(key.replace(/[^a-z]/gi, ""))) return true;
    if (containsForbiddenData(child, path + "." + key)) return true;
  }
  return false;
}

function isHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function sourceAuthorityMatches(sourceId, sourceUrl) {
  const source = BEACON_SOURCE_AUTHORITIES.find((entry) => entry.id === sourceId);
  if (!source || !isHttpsUrl(sourceUrl)) return false;
  try { return new URL(source.url).origin === new URL(sourceUrl).origin; } catch { return false; }
}

export function validateBeaconReferral(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "A referral object is required." };
  const allowed = new Set(["resource_id","service_id","jurisdiction_code","need_category","consent"]);
  if (Object.keys(input).some((key) => !allowed.has(key)) || containsForbiddenData(input)) {
    return { ok: false, error: "Personal, contact, credential, or case information is not accepted. Submit only referral metadata." };
  }
  if (typeof input.resource_id !== "string" || !RESOURCE_BY_ID.has(input.resource_id)) return { ok: false, error: "The selected resource is not in the published discovery package." };
  const resource = RESOURCE_BY_ID.get(input.resource_id);
  if (resource.record_type === "STATE_CRISIS_ENTRY_POINT") return { ok: false, error: "Crisis services cannot be placed in an ordinary referral queue; contact 988 directly." };
  if (resource.publication_state === "DISCOVERY_ONLY" || resource.verification_state === "NOT_VERIFIED") {
    return { ok: false, error: "This resource is still a discovery candidate and cannot receive a referral intent." };
  }
  if (input.service_id !== undefined && (typeof input.service_id !== "string" || input.service_id.length > 128)) return { ok: false, error: "The service identifier is invalid." };
  if (typeof input.jurisdiction_code !== "string" || !/^[A-Z]{2}$/.test(input.jurisdiction_code)) return { ok: false, error: "A two-letter jurisdiction code is required." };
  if (resource.geography?.state && resource.geography.state !== input.jurisdiction_code) return { ok: false, error: "The selected resource does not serve the requested jurisdiction." };
  if (typeof input.need_category !== "string" || !NEED_CATEGORIES.has(input.need_category) || !resource.need_categories.includes(input.need_category)) return { ok: false, error: "The need category is not supported by the selected resource." };
  const consent = input.consent;
  if (!consent || typeof consent !== "object" || Array.isArray(consent) ||
      Object.keys(consent).some((key) => !["granted","scope","granted_at"].includes(key)) ||
      consent.granted !== true || consent.scope !== "REFERRAL_METADATA" ||
      typeof consent.granted_at !== "string" || !Number.isFinite(Date.parse(consent.granted_at))) {
    return { ok: false, error: "Explicit, timestamped consent for referral metadata is required." };
  }
  if (Date.parse(consent.granted_at) > Date.now() + 300000) return { ok: false, error: "The consent timestamp cannot be in the future." };
  return {
    ok: true,
    value: {
      resource_id: input.resource_id,
      service_id: input.service_id || null,
      jurisdiction_code: input.jurisdiction_code,
      need_category: input.need_category,
      consent_scope: "REFERRAL_METADATA",
      consent_granted_at: new Date(consent.granted_at).toISOString()
    }
  };
}

export function transitionBeaconVerification(current, action) {
  if (!current || !action || typeof action !== "object") return { ok: false, error: "A current verification state and action are required." };
  if (typeof action.actor_id !== "string" || !action.actor_id.trim() || action.actor_id === current.submitter_id) {
    return { ok: false, error: "The submitter cannot review their own resource." };
  }
  let evidence;
  try { evidence = new URL(action.evidence_url); } catch { return { ok: false, error: "A supporting HTTPS evidence URL is required." }; }
  if (evidence.protocol !== "https:" || evidence.username || evidence.password || evidence.search || evidence.hash || action.evidence_url.length > 2048) {
    return { ok: false, error: "Evidence must be an HTTPS URL without embedded credentials, query data, or fragments." };
  }
  const next = VERIFICATION_TRANSITIONS[current.state]?.[action.decision];
  if (!next) return { ok: false, error: "The requested verification transition is not permitted." };
  const priorReviewers = Array.isArray(current.reviewer_ids) ? current.reviewer_ids : [];
  if (action.decision === "APPROVE_INDEPENDENT_REVIEW" || action.decision === "PUBLISH") {
    if (action.actor_role !== "publisher" || new Set(priorReviewers).size < 2) {
      return { ok: false, error: "Independent approval and publication require a separate publisher and two distinct prior reviewers." };
    }
  } else if (action.actor_role !== "reviewer" || priorReviewers.includes(action.actor_id)) {
    return { ok: false, error: "A distinct, authorized reviewer is required for each verification stage." };
  }
  return {
    ok: true,
    value: {
      ...current,
      state: next,
      reviewer_ids: action.actor_role === "reviewer" ? [...priorReviewers, action.actor_id] : priorReviewers,
      last_evidence_url: action.evidence_url
    }
  };
}

export function transitionReferral(current, action) {
  if (!current || !action || action.authorized !== true) return { ok: false, error: "An authorized actor is required." };
  if (action.actor_type === "resident") {
    if (action.event !== "WITHDRAWN" || action.token_verified !== true) return { ok: false, error: "Residents may only withdraw their own referral using its private access token." };
  } else if (typeof action.partner_id !== "string" || action.partner_id !== current.partner_id) {
    return { ok: false, error: "The event partner does not own this referral." };
  }
  if (typeof action.event !== "string" || !REFERRAL_TRANSITIONS[current.status]?.has(action.event)) {
    return { ok: false, error: "The referral state transition is not permitted." };
  }
  return { ok: true, value: { ...current, status: action.event } };
}

async function readJson(request) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > 8192) throw new Error("Request body exceeds the permitted size.");
  const text = await request.text();
  if (text.length > 8192) throw new Error("Request body exceeds the permitted size.");
  try { return JSON.parse(text); } catch { throw new Error("Request body must be valid JSON."); }
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

async function createReferral(request, env) {
  if (!env.GRANTS_DB) return problem(request, env, 503, "Referral metadata storage is not configured.");
  let input;
  try { input = await readJson(request); } catch (error) { return problem(request, env, 400, error.message); }
  const validated = validateBeaconReferral(input);
  if (!validated.ok) return problem(request, env, 400, validated.error);
  const limiter = env.BEACON_REFERRAL_LIMITER;
  if (!limiter || typeof limiter.limit !== "function") return problem(request, env, 503, "Referral rate limiting is not configured.");
  const clientKey = request.headers.get("CF-Connecting-IP") || "unavailable-client";
  const limit = await limiter.limit({ key: clientKey });
  if (!limit?.success) return problem(request, env, 429, "Please wait before preparing another referral.");
  const resource = RESOURCE_BY_ID.get(validated.value.resource_id);
  const now = new Date().toISOString();
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const id = crypto.randomUUID();
  const withdrawalToken = [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const withdrawalTokenHash = await sha256Hex(withdrawalToken);
  const partnerId = resource.partner_state === "ACTIVE" && env.BEACON_PARTNER_ID &&
    String(env.BEACON_ACTIVE_PARTNER_IDS || "").split(",").map((value) => value.trim()).includes(env.BEACON_PARTNER_ID)
      ? env.BEACON_PARTNER_ID : null;
  try {
    const db = env.GRANTS_DB;
    await db.batch([
      db.prepare(
        "INSERT INTO beacon_referrals(id,resource_id,service_id,jurisdiction_code,need_category,consent_scope,consent_granted_at,resident_token_hash,partner_id,status,created_at,updated_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)"
      ).bind(id, validated.value.resource_id, validated.value.service_id, validated.value.jurisdiction_code,
        validated.value.need_category, validated.value.consent_scope, validated.value.consent_granted_at, withdrawalTokenHash,
        partnerId, "PREPARED", now, now, expires),
      db.prepare(
        "INSERT INTO beacon_referral_events(id,referral_id,from_status,to_status,event_type,actor_type,actor_id,partner_id,event_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)"
      ).bind(crypto.randomUUID(), id, null, "PREPARED", "REFERRAL_INTENT_CREATED", "resident",
        "ANONYMOUS_RESIDENT", partnerId, JSON.stringify({ consent_scope: "REFERRAL_METADATA", handoff_mode: partnerId ? "AUTHORIZED_PARTNER" : "RESIDENT_DIRECT_CONTACT" }), now)
    ]);
  } catch (error) {
    console.error(JSON.stringify({ event: "beacon_referral_create_failed", error: error?.name || "Error" }));
    return problem(request, env, 503, "The referral could not be recorded. Contact the resource directly using its official source.");
  }
  return json(request, env, {
    reference: id,
    status: "PREPARED",
    handoff_mode: partnerId ? "AUTHORIZED_PARTNER" : "RESIDENT_DIRECT_CONTACT",
    partner_transmission: partnerId ? "PENDING_AUTHORIZED_HANDOFF" : "NOT_TRANSMITTED",
    resource: { id: resource.id, name: resource.name, url: resource.source_url },
    expires_at: expires,
    withdrawal_token: withdrawalToken,
    notice: "This records referral metadata only. Keep the withdrawal token private. No resident identity, contact details, case notes, or sensitive information were stored."
  }, 202, true);
}

async function withdrawReferral(request, env, referralId) {
  if (!env.GRANTS_DB) return problem(request, env, 503, "Referral storage is not configured.");
  const token = bearer(request);
  if (!/^[a-f0-9]{64}$/.test(token)) return problem(request, env, 401, "A valid referral withdrawal token is required.");
  const db = env.GRANTS_DB;
  const current = await db.prepare("SELECT id,partner_id,status,resident_token_hash FROM beacon_referrals WHERE id=?")
    .bind(referralId).first();
  if (!current || !constantTimeEqual(await sha256Hex(token), current.resident_token_hash)) {
    return problem(request, env, 404, "Referral not found or withdrawal token invalid.");
  }
  const transitioned = transitionReferral(current, { event: "WITHDRAWN", actor_type: "resident", authorized: true, token_verified: true });
  if (!transitioned.ok) return problem(request, env, 409, transitioned.error);
  const now = new Date().toISOString();
  try {
    const eventId = crypto.randomUUID();
    const results = await db.batch([
      db.prepare("UPDATE beacon_referrals SET status='WITHDRAWN',updated_at=? WHERE id=? AND status=?")
        .bind(now, referralId, current.status),
      db.prepare("INSERT INTO beacon_referral_events(id,referral_id,from_status,to_status,event_type,actor_type,actor_id,partner_id,event_json,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE changes()=1 AND EXISTS (SELECT 1 FROM beacon_referrals WHERE id=? AND status='WITHDRAWN')")
        .bind(eventId, referralId, current.status, "WITHDRAWN", "RESIDENT_WITHDREW_CONSENT",
          "resident", "RESIDENT_TOKEN", current.partner_id, JSON.stringify({ consent_scope: "REFERRAL_METADATA" }), now, referralId)
    ]);
    if (results?.[0]?.meta?.changes !== 1 || results?.[1]?.meta?.changes !== 1) {
      return problem(request, env, 409, "The referral changed concurrently; reload before retrying.");
    }
  } catch (error) {
    console.error(JSON.stringify({ event: "beacon_referral_withdraw_failed", error: error?.name || "Error" }));
    return problem(request, env, 503, "The referral withdrawal could not be recorded.");
  }
  return json(request, env, { reference: referralId, status: "WITHDRAWN" }, 200, true);
}

async function recordPartnerEvent(request, env, referralId) {
  const partnerId = String(env.BEACON_PARTNER_ID || "");
  const partnerToken = String(env.BEACON_PARTNER_TOKEN || "");
  const activeIds = String(env.BEACON_ACTIVE_PARTNER_IDS || "").split(",").map((value) => value.trim()).filter(Boolean);
  if (!env.GRANTS_DB || !partnerId || partnerToken.length < 32 || !activeIds.includes(partnerId)) {
    return problem(request, env, 503, "No authorized Beacon referral partner is configured.");
  }
  const authorization = request.headers.get("Authorization") || "";
  if (!constantTimeEqual(authorization, "Bearer " + partnerToken)) return problem(request, env, 401, "Partner authorization is invalid.");
  let input;
  try { input = await readJson(request); } catch (error) { return problem(request, env, 400, error.message); }
  if (!input || Object.keys(input).some((key) => !["event","event_reference"].includes(key)) ||
      typeof input.event !== "string" || (input.event_reference !== undefined &&
        (typeof input.event_reference !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(input.event_reference)))) {
    return problem(request, env, 400, "The partner event contract is invalid.");
  }
  const db = env.GRANTS_DB;
  const current = await db.prepare("SELECT id,partner_id,status FROM beacon_referrals WHERE id=?").bind(referralId).first();
  if (!current) return problem(request, env, 404, "Referral not found.");
  const transitioned = transitionReferral(current, { event: input.event, partner_id: partnerId, authorized: current.partner_id === partnerId });
  if (!transitioned.ok) return problem(request, env, 409, transitioned.error);
  const now = new Date().toISOString();
  try {
    const eventId = crypto.randomUUID();
    const results = await db.batch([
      db.prepare("UPDATE beacon_referrals SET status=?,updated_at=? WHERE id=? AND status=? AND partner_id=?")
        .bind(transitioned.value.status, now, referralId, current.status, partnerId),
      db.prepare("INSERT INTO beacon_referral_events(id,referral_id,from_status,to_status,event_type,actor_type,actor_id,partner_id,event_json,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE changes()=1 AND EXISTS (SELECT 1 FROM beacon_referrals WHERE id=? AND status=? AND partner_id=?)")
        .bind(eventId, referralId, current.status, transitioned.value.status, input.event,
          "partner", partnerId, partnerId, JSON.stringify({ event_reference: input.event_reference || null }), now,
          referralId, transitioned.value.status, partnerId)
    ]);
    if (results?.[0]?.meta?.changes !== 1 || results?.[1]?.meta?.changes !== 1) {
      return problem(request, env, 409, "The referral changed concurrently; reload before retrying.");
    }
  } catch (error) {
    console.error(JSON.stringify({ event: "beacon_referral_event_failed", error: error?.name || "Error" }));
    return problem(request, env, 503, "The referral update could not be recorded.");
  }
  return json(request, env, { reference: referralId, status: transitioned.value.status }, 200, true);
}


function verificationCredentials(env) {
  const entries = [
    { role: "reviewer", token: String(env.BEACON_VERIFICATION_REVIEWER_ONE_TOKEN || ""), id: String(env.BEACON_VERIFICATION_REVIEWER_ONE_ID || ""), jurisdictions: String(env.BEACON_VERIFICATION_REVIEWER_ONE_JURISDICTIONS || "") },
    { role: "reviewer", token: String(env.BEACON_VERIFICATION_REVIEWER_TWO_TOKEN || ""), id: String(env.BEACON_VERIFICATION_REVIEWER_TWO_ID || ""), jurisdictions: String(env.BEACON_VERIFICATION_REVIEWER_TWO_JURISDICTIONS || "") },
    { role: "publisher", token: String(env.BEACON_VERIFICATION_PUBLISHER_TOKEN || ""), id: String(env.BEACON_VERIFICATION_PUBLISHER_ID || ""), jurisdictions: String(env.BEACON_VERIFICATION_PUBLISHER_JURISDICTIONS || "") }
  ];
  const complete = entries.every((entry) => entry.token.length >= 32 && entry.id.length >= 1 && entry.jurisdictions.length >= 2);
  const uniqueTokens = new Set(entries.map((entry) => entry.token)).size === entries.length;
  const uniqueIds = new Set(entries.map((entry) => entry.id)).size === entries.length;
  return complete && uniqueTokens && uniqueIds ? entries : null;
}

function bearer(request) {
  const value = request.headers.get("Authorization") || "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
}

async function createVerificationCase(request, env) {
  const adminId = String(env.BEACON_VERIFICATION_ADMIN_ID || "");
  if (!env.GRANTS_DB || String(env.BEACON_VERIFICATION_ADMIN_TOKEN || "").length < 32 ||
      !/^[A-Za-z0-9._:-]{1,128}$/.test(adminId)) {
    return problem(request, env, 503, "Beacon verification administration identity and credential are not configured.");
  }
  if (!constantTimeEqual(bearer(request), env.BEACON_VERIFICATION_ADMIN_TOKEN)) return problem(request, env, 401, "Verification administration authorization is invalid.");
  let input;
  try { input = await readJson(request); } catch (error) { return problem(request, env, 400, error.message); }
  if (!input || Object.keys(input).some((key) => !["resource_id","jurisdiction_code","submitter_id","record"].includes(key)) ||
      typeof input.resource_id !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(input.resource_id) ||
      typeof input.jurisdiction_code !== "string" || !/^[A-Z]{2}$/.test(input.jurisdiction_code) ||
      typeof input.submitter_id !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(input.submitter_id) ||
      !input.record || typeof input.record !== "object" || Array.isArray(input.record) ||
      containsForbiddenData(input.record) || Object.keys(input.record).some((key) => !["id","name","source_url","record_type","need_categories","geography","website_url","service_availability","referral_mode","source_id","program_year","application_window"].includes(key)) || input.record.id !== input.resource_id ||
      typeof input.record.name !== "string" || !input.record.name.trim() || input.record.name.length > 300 ||
      typeof input.record.source_url !== "string" || !isHttpsUrl(input.record.source_url) || input.record.source_url.length > 2048 ||
      !Array.isArray(input.record.need_categories) || input.record.need_categories.length < 1 || input.record.need_categories.length > 20 ||
      new Set(input.record.need_categories).size !== input.record.need_categories.length ||
      input.record.need_categories.some((category) => typeof category !== "string" || !NEED_CATEGORIES.has(category)) ||
      (input.record.geography !== undefined && (!input.record.geography || typeof input.record.geography !== "object" || Array.isArray(input.record.geography) ||
        Object.keys(input.record.geography).some((key) => !["state","state_fips","county_fips","place_geoid","subdivision_geoid","coverage"].includes(key)) ||
        (input.record.geography.state && input.record.geography.state !== input.jurisdiction_code))) ||
      (input.record.record_type !== undefined && !["PROVIDER_CANDIDATE","PUBLIC_NAVIGATION_SOURCE","GOVERNMENT_BENEFIT_PORTAL","GOVERNMENT_BENEFIT_PROGRAM","LOCAL_GOVERNMENT_NAVIGATION"].includes(input.record.record_type)) ||
      (input.record.website_url !== undefined && (typeof input.record.website_url !== "string" || !isHttpsUrl(input.record.website_url) || input.record.website_url.length > 2048)) ||
      (input.record.source_id !== undefined && input.record.source_id !== null &&
        !sourceAuthorityMatches(input.record.source_id, input.record.source_url))) {
    return problem(request, env, 400, "A resource identifier, jurisdiction, non-personal submitter reference, and privacy-screened resource record are required.");
  }
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  try {
    await env.GRANTS_DB.batch([
      env.GRANTS_DB.prepare("INSERT INTO beacon_verification_cases(id,resource_id,jurisdiction_code,submitter_id,record_json,state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)")
        .bind(id, input.resource_id, input.jurisdiction_code, input.submitter_id, JSON.stringify(input.record), "SUBMITTED", now, now),
      env.GRANTS_DB.prepare("INSERT INTO beacon_verification_events(id,case_id,from_state,to_state,actor_id,event_type,evidence_url,event_json,created_at) VALUES(?,?,?,?,?,?,?,?,?)")
        .bind(crypto.randomUUID(), id, null, "SUBMITTED", adminId, "CASE_CREATED", null,
          JSON.stringify({ resource_id: input.resource_id, jurisdiction_code: input.jurisdiction_code }), now)
    ]);
  } catch (error) {
    console.error(JSON.stringify({ event: "beacon_verification_case_create_failed", error: error?.name || "Error" }));
    return problem(request, env, 503, "The verification case could not be created.");
  }
  return json(request, env, { reference: id, state: "SUBMITTED" }, 201, true);
}

async function recordVerificationEvent(request, env, caseId) {
  if (!env.GRANTS_DB) return problem(request, env, 503, "Beacon verification storage is not configured.");
  const credentials = verificationCredentials(env);
  if (!credentials) return problem(request, env, 503, "Two distinct reviewers and a separately identified publisher must be configured.");
  const token = bearer(request);
  const actor = credentials.find((entry) => constantTimeEqual(entry.token, token));
  if (!actor) return problem(request, env, 401, "Reviewer or publisher authorization is invalid.");
  let input;
  try { input = await readJson(request); } catch (error) { return problem(request, env, 400, error.message); }
  if (!input || Object.keys(input).some((key) => !["decision","evidence_url"].includes(key)) ||
      typeof input.decision !== "string" || typeof input.evidence_url !== "string") {
    return problem(request, env, 400, "A decision and supporting evidence URL are required.");
  }
  const db = env.GRANTS_DB;
  const current = await db.prepare("SELECT id,resource_id,jurisdiction_code,submitter_id,state FROM beacon_verification_cases WHERE id=?")
    .bind(caseId).first();
  if (!current) return problem(request, env, 404, "Verification case not found.");
  const scope = actor.jurisdictions.split(",").map((value) => value.trim()).filter(Boolean);
  if (!scope.includes("*") && !scope.includes(current.jurisdiction_code)) return problem(request, env, 403, "The actor is not authorized for this jurisdiction.");
  const prior = await db.prepare("SELECT reviewer_id FROM beacon_verification_reviews WHERE case_id=? AND reviewer_role='reviewer'")
    .bind(caseId).all();
  const reviewerIds = (prior.results || []).map((row) => row.reviewer_id);
  const transitioned = transitionBeaconVerification(
    { ...current, reviewer_ids: reviewerIds },
    { decision: input.decision, actor_id: actor.id, actor_role: actor.role, evidence_url: input.evidence_url }
  );
  if (!transitioned.ok) return problem(request, env, 409, transitioned.error);
  const now = new Date().toISOString();
  const reviewId = crypto.randomUUID();
  const eventId = crypto.randomUUID();
  try {
    const results = await db.batch([
      db.prepare("INSERT INTO beacon_verification_reviews(id,case_id,reviewer_id,reviewer_role,decision,evidence_url,evidence_summary,created_at) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM beacon_verification_cases WHERE id=? AND state=?) AND NOT EXISTS (SELECT 1 FROM beacon_verification_reviews WHERE case_id=? AND reviewer_id=? AND reviewer_role='reviewer')")
        .bind(reviewId, caseId, actor.id, actor.role, input.decision, input.evidence_url, "Evidence URL recorded; no resident case narrative accepted.", now, caseId, current.state, caseId, actor.id),
      db.prepare("UPDATE beacon_verification_cases SET state=?,updated_at=?,published_at=CASE WHEN ?='PUBLISHED' THEN ? ELSE published_at END,expires_at=CASE WHEN ?='PUBLISHED' THEN ? ELSE expires_at END WHERE id=? AND state=? AND changes()=1 AND EXISTS (SELECT 1 FROM beacon_verification_reviews WHERE id=?)")
        .bind(transitioned.value.state, now, transitioned.value.state, now, transitioned.value.state, new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(), caseId, current.state, reviewId),
      db.prepare("INSERT INTO beacon_verification_events(id,case_id,from_state,to_state,actor_id,event_type,evidence_url,event_json,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1 AND EXISTS (SELECT 1 FROM beacon_verification_cases WHERE id=? AND state=?)")
        .bind(eventId, caseId, current.state, transitioned.value.state, actor.id, input.decision, input.evidence_url,
          JSON.stringify({ actor_role: actor.role, reviewer_count: transitioned.value.reviewer_ids.length }), now, caseId, transitioned.value.state)
    ]);
    if (results?.[0]?.meta?.changes !== 1 || results?.[1]?.meta?.changes !== 1 || results?.[2]?.meta?.changes !== 1) {
      return problem(request, env, 409, "The verification case changed concurrently or this actor already reviewed it.");
    }
  } catch (error) {
    console.error(JSON.stringify({ event: "beacon_verification_event_failed", error: error?.name || "Error" }));
    return problem(request, env, 503, "The verification decision could not be recorded.");
  }
  return json(request, env, { reference: caseId, state: transitioned.value.state }, 201, true);
}


function nationalNavigationPackage(code) {
  const state = NATIONAL_STATE_DIRECTORY.states.find((item) => item.code === code);
  const territory = (NATIONAL_STATE_DIRECTORY.territories || []).find((item) => item.code === code);
  const jurisdiction = state || territory;
  if (!jurisdiction) return null;
  const definitions = state ? [
    ["benefits", "USA.gov State Social Services", state.benefits_master_directory, "usagov-state-social-services", "public_benefits"],
    ["liheap", "ACF LIHEAP State and Territory Contacts", state.liheap_master_directory, "acf-liheap-state-territory-directory", "energy_assistance"],
    ["snap", "USDA SNAP State Directory", state.snap_master_directory, "usda-snap-state-directory", "snap"],
    ["wic", "USDA WIC State Agency Directory", state.wic_master_directory, "usda-wic-state-agencies", "wic"],
    ["medicaid_chip", "Medicaid and CHIP State Agency Contacts", state.medicaid_master_directory, "medicaid-state-agencies", "health_coverage"],
    ["tanf", "ACF TANF State Programs", state.tanf_master_directory, "acf-tanf-state-programs", "family_support"],
    ["crisis_988", "988 Crisis Centers by State and Territory", state.crisis_master_directory, "988-crisis-centers", "mental_health_crisis"],
    ["voad", "National VOAD State and Territory Directory", state.voad_master_directory, "nvoad-state-territory", "disaster_response"],
    ["health_centers", "HRSA Find a Health Center", state.health_locator, "hrsa-find-health-center", "health"]
  ] : [
    ["benefits", "USA.gov State Social Services", territory.benefit_master_directory, "usagov-state-social-services", "public_benefits"],
    ["liheap", "ACF LIHEAP State and Territory Contacts", territory.liheap_master_directory, "acf-liheap-state-territory-directory", "energy_assistance"],
    ["housing", "NCSHA State Housing Finance Agency Directory", territory.housing_directory, "ncsha-state-hfas", "housing"]
  ];
  const masterDirectories = Object.fromEntries(definitions.filter(([, , url]) => typeof url === "string" && url.startsWith("https://")).map(([key, , url]) => [key, url]));
  if (state?.housing_finance_agency) masterDirectories.housing_finance_agency = state.housing_finance_agency;
  masterDirectories.liheap_state_candidate = jurisdiction.liheap_program;
  const resources = definitions.filter(([, , url]) => typeof url === "string" && url.startsWith("https://")).map(([key, name, url, sourceId, category]) => ({
    id: "state-master:" + code + ":" + key,
    record_type: "MASTER_DIRECTORY_NAVIGATION",
    name,
    source_id: sourceId,
    source_url: url,
    need_categories: [category],
    geography: { state: code, coverage: "STATE_SELECTION_REQUIRED_IN_OFFICIAL_DIRECTORY" },
    publication_state: "SOURCE_LISTED",
    verification_state: "SOURCE_AUTHORITY_RECORDED",
    partner_state: "NOT_PARTNERED",
    service_availability: "OFFICIAL_MASTER_DIRECTORY_LINK_ONLY",
    referral_mode: "OFFICIAL_PORTAL_LINK_OUT"
  }));
  if (state?.housing_finance_agency) {
    resources.unshift({
      id: "state-hfa:" + code,
      record_type: "STATE_HOUSING_FINANCE_AGENCY",
      name: state.housing_finance_agency.name,
      source_id: state.housing_finance_agency.source_id,
      source_url: state.housing_finance_agency.url,
      need_categories: ["housing"],
      geography: { state: code, coverage: "STATEWIDE_AGENCY_DIRECTORY_LISTING" },
      publication_state: "SOURCE_LISTED",
      verification_state: state.housing_finance_agency.verification_state,
      partner_state: "NOT_PARTNERED",
      service_availability: "PROGRAM_SPECIFIC_CONFIRMATION_REQUIRED",
      referral_mode: "OFFICIAL_AGENCY_NAVIGATION"
    });
  }
  return {
    schema_version: NATIONAL_STATE_DIRECTORY.schema_version,
    dataset_id: NATIONAL_STATE_DIRECTORY.dataset_id,
    state: code,
    state_name: jurisdiction.name,
    state_fips: jurisdiction.fips || null,
    liheap_program: jurisdiction.liheap_program,
    package_status: "NATIONAL_NAVIGATION_ONLY",
    reviewed_at: NATIONAL_STATE_DIRECTORY.reviewed_at,
    disclaimer: "Official directory links are navigation aids. They do not establish local provider capacity, current intake, eligibility, an i-CARE partnership, or a completed referral.",
    master_directories: masterDirectories,
    resources,
    local_provider_lookup: {
      endpoint: "/api/community/providers",
      integration_id: "national-provider-snapshot",
      method: "GET",
      required_query: ["zip"],
      optional_query: ["q", "radius", "network", "service", "limit", "offset"],
      state_filter: code,
      source: "PUBLISHED_NATIONAL_PROVIDER_SNAPSHOT",
      provider_availability_verified: false,
      eligibility_verified: false,
      note: "Use the resident's ZIP code to search source-derived providers. Current service availability and eligibility remain unverified unless a separate, unexpired human service-status review is shown."
    },
    local_provider_records: "ZIP_REQUIRED_FOR_LOCATION_SEARCH",
    provider_record_coverage: jurisdiction.state_specific_provider_records || "PARTIAL_NATIONAL_PROVIDER_SNAPSHOT_CATEGORY_GAPS",
    partner_state: "NOT_PARTNERED"
  };
}

export async function expireBeaconRecords(env, now = new Date()) {
  if (!env.GRANTS_DB) return { skipped: true, expired_referrals: 0, expired_verifications: 0 };
  const db = env.GRANTS_DB;
  const stamp = now.toISOString();
  const referrals = (await db.prepare(
    "SELECT id,status FROM beacon_referrals WHERE expires_at<=? AND status NOT IN ('CLOSED','WITHDRAWN','EXPIRED','SERVICE_PROVIDED') ORDER BY expires_at LIMIT 40"
  ).bind(stamp).all()).results || [];
  const cases = (await db.prepare(
    "SELECT id,state FROM beacon_verification_cases WHERE state='PUBLISHED' AND expires_at IS NOT NULL AND expires_at<=? ORDER BY expires_at LIMIT 40"
  ).bind(stamp).all()).results || [];
  const statements = [];
  for (const referral of referrals) {
    const eventId = crypto.randomUUID();
    statements.push(
      db.prepare("UPDATE beacon_referrals SET status='EXPIRED',updated_at=? WHERE id=? AND status=? AND expires_at<=?")
        .bind(stamp, referral.id, referral.status, stamp),
      db.prepare("INSERT INTO beacon_referral_events(id,referral_id,from_status,to_status,event_type,actor_type,actor_id,partner_id,event_json,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE changes()=1 AND EXISTS (SELECT 1 FROM beacon_referrals WHERE id=? AND status='EXPIRED')")
        .bind(eventId, referral.id, referral.status, "EXPIRED", "REFERRAL_EXPIRED", "system", "BEACON_EXPIRY_JOB",
          null, JSON.stringify({ reason: "REFERRAL_VALIDITY_WINDOW_ELAPSED" }), stamp, referral.id)
    );
  }
  for (const verification of cases) {
    const eventId = crypto.randomUUID();
    statements.push(
      db.prepare("UPDATE beacon_verification_cases SET state='NEEDS_CONFIRMATION',updated_at=? WHERE id=? AND state='PUBLISHED' AND expires_at<=?")
        .bind(stamp, verification.id, stamp),
      db.prepare("INSERT INTO beacon_verification_events(id,case_id,from_state,to_state,actor_id,event_type,evidence_url,event_json,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1 AND EXISTS (SELECT 1 FROM beacon_verification_cases WHERE id=? AND state='NEEDS_CONFIRMATION')")
        .bind(eventId, verification.id, "PUBLISHED", "NEEDS_CONFIRMATION", "BEACON_EXPIRY_JOB",
          "VERIFICATION_EXPIRED", null, JSON.stringify({ reason: "PUBLISHED_VERIFICATION_WINDOW_ELAPSED" }), stamp, verification.id)
    );
  }
  let expiredReferrals = 0;
  let expiredVerifications = 0;
  for (let offset = 0; offset < statements.length; offset += 80) {
    const chunk = statements.slice(offset, offset + 80);
    const results = await db.batch(chunk);
    for (let index = 0; index + 1 < results.length; index += 2) {
      if (results[index]?.meta?.changes === 1 && results[index + 1]?.meta?.changes === 1) {
        const position = offset + index;
        if (position / 2 < referrals.length) expiredReferrals++;
        else expiredVerifications++;
      }
    }
  }
  return { skipped: false, expired_referrals: expiredReferrals, expired_verifications: expiredVerifications };
}

export async function handleBeaconEcosystemRequest(request, env = {}) {
  const url = new URL(request.url);
  let path = url.pathname.replace(/^\/v1(?=\/)/, "");
  if (path.startsWith("/beacons/")) path = "/api" + path;
  if (!path.startsWith("/api/beacons/")) return null;
  if (request.method === "OPTIONS") { const preflight = json(request, env, {}, 200); return new Response(null, { status: 204, headers: preflight.headers }); }
  if (path === "/api/beacons/health" && ["GET","HEAD"].includes(request.method)) {
    return json(request, env, { status: "ok", source_registry: "PUBLISHED_STATIC", referral_storage: env.GRANTS_DB ? "CONNECTED" : "UNAVAILABLE", partner_integrations: "NOT_ASSUMED" });
  }
  if (path === "/api/beacons/sources" && ["GET","HEAD"].includes(request.method)) {
    return json(request, env, { schema_version: sourcesDocument.schema_version, reviewed_at: sourcesDocument.reviewed_at, sources: BEACON_SOURCE_AUTHORITIES });
  }
  if (path === "/api/beacons/states" && ["GET","HEAD"].includes(request.method)) {
    const code = url.searchParams.get("code")?.toUpperCase();
    if (code) {
      const state = NATIONAL_STATE_DIRECTORY.states.find((item) => item.code === code);
      const territory = (NATIONAL_STATE_DIRECTORY.territories || []).find((item) => item.code === code);
      if (!state && !territory) return problem(request, env, 404, "No state or territory record was found.");
      return json(request, env, { state: state || null, territory: territory || null, dataset_id: NATIONAL_STATE_DIRECTORY.dataset_id });
    }
    return json(request, env, {
      schema_version: NATIONAL_STATE_DIRECTORY.schema_version,
      dataset_id: NATIONAL_STATE_DIRECTORY.dataset_id,
      reviewed_at: NATIONAL_STATE_DIRECTORY.reviewed_at,
      coverage: NATIONAL_STATE_DIRECTORY.coverage,
      states: NATIONAL_STATE_DIRECTORY.states,
      territories: NATIONAL_STATE_DIRECTORY.territories || []
    });
  }
  if (path === "/api/beacons/integrations" && ["GET","HEAD"].includes(request.method)) {
    return json(request, env, { integrations: NATIONAL_STATE_DIRECTORY.integrations || [] });
  }
  if (path === "/api/beacons/sync-status" && ["GET","HEAD"].includes(request.method)) {
    if (!env.GRANTS_DB) return problem(request, env, 503, "Source sync status is unavailable until the D1 migration is applied.");
    try {
      const result = await env.GRANTS_DB.prepare(
        "SELECT source_id,sync_mode,state,last_attempt_at,last_success_at,next_review_at,updated_at FROM beacon_source_sync_state ORDER BY source_id"
      ).all();
      return json(request, env, { sources: result.results || [] });
    } catch (error) {
      console.error(JSON.stringify({ event: "beacon_source_sync_status_unavailable", error: error?.name || "Error" }));
      return problem(request, env, 503, "Source sync status is unavailable until the D1 migration is applied.");
    }
  }
  if (path === "/api/beacons/program-status" && ["GET","HEAD"].includes(request.method)) {
    return json(request, env, { programs: NATIONAL_STATE_DIRECTORY.program_status || [] });
  }
  if (path === "/api/beacons/resources" && ["GET","HEAD"].includes(request.method)) {
    const state = String(url.searchParams.get("state") || "").toUpperCase();
    if (!/^[A-Z]{2}$/.test(state)) return problem(request, env, 400, "Provide a two-letter state or territory code using state=IN.");
    const navigation = nationalNavigationPackage(state);
    if (!navigation) return problem(request, env, 404, "No national state or territory navigation record was found.");
    if (url.searchParams.has("zip")) {
      const providerUrl = new URL("/api/community/providers", url.origin);
      const providerParams = new URLSearchParams(url.searchParams);
      providerParams.set("state", state);
      providerUrl.search = providerParams.toString();
      const providerRequest = new Request(providerUrl, { method: request.method, headers: request.headers });
      return handleCommunityProvidersRequest(providerRequest, env);
    }
    if (state !== "IN") return json(request, env, navigation);
    let published = [];
    let publishedAvailable = false;
    if (env.GRANTS_DB) {
      try {
        const result = await env.GRANTS_DB.prepare(
          "SELECT resource_id,record_json,published_at,expires_at FROM beacon_verification_cases WHERE jurisdiction_code=? AND state='PUBLISHED' AND (expires_at IS NULL OR expires_at>?) ORDER BY published_at DESC LIMIT 250"
        ).bind(state, new Date().toISOString()).all();
        publishedAvailable = true;
        published = (result.results || []).map((row) => ({
          ...JSON.parse(row.record_json),
          id: row.resource_id,
          publication_state: "HUMAN_VERIFIED",
          verification_state: "INDEPENDENT_REVIEW_COMPLETE",
          partner_state: "NOT_PARTNERED",
          published_at: row.published_at,
          expires_at: row.expires_at
        }));
      } catch (error) {
        console.error(JSON.stringify({ event: "beacon_published_records_unavailable", error: error?.name || "Error" }));
      }
    }
    const base = INDIANA_BEACON_PACKAGE.resources;
    const publishedIds = new Set(published.map((resource) => resource.id));
    return json(request, env, {
      ...INDIANA_BEACON_PACKAGE,
      state,
      state_name: navigation.state_name,
      package_status: "INDIANA_PILOT_WITH_NATIONAL_NAVIGATION",
      master_directories: navigation.master_directories,
      liheap_program: navigation.liheap_program,
      disclaimer: navigation.disclaimer,
      local_provider_lookup: navigation.local_provider_lookup,
      local_provider_records: navigation.local_provider_records,
      provider_record_coverage: navigation.provider_record_coverage,
      partner_state: "NOT_PARTNERED",
      resources: [...base.filter((resource) => !publishedIds.has(resource.id)), ...published],
      published_records_available: publishedAvailable
    });
  }
  if (path === "/api/beacons/referrals" && request.method === "POST") return createReferral(request, env);
  if (path === "/api/beacons/verifications" && request.method === "POST") return createVerificationCase(request, env);
  const verificationMatch = path.match(/^\/api\/beacons\/verifications\/([a-f0-9-]{36})\/events$/i);
  if (verificationMatch && request.method === "POST") return recordVerificationEvent(request, env, verificationMatch[1]);
  const withdrawMatch = path.match(/^\/api\/beacons\/referrals\/([a-f0-9-]{36})\/withdraw$/i);
  if (withdrawMatch && request.method === "POST") return withdrawReferral(request, env, withdrawMatch[1]);
  const eventMatch = path.match(/^\/api\/beacons\/referrals\/([a-f0-9-]{36})\/events$/i);
  if (eventMatch && request.method === "POST") return recordPartnerEvent(request, env, eventMatch[1]);
  return problem(request, env, 404, "Beacon ecosystem route not found.");
}
