const ORGANIZATION_TYPES = new Set([
  "CHURCH", "MINISTRY", "NONPROFIT", "PUBLIC_AGENCY",
  "TRIBAL_ORGANIZATION", "COMMUNITY_GROUP", "OTHER"
]);
const SERVICE_CATEGORIES = new Set([
  "FOOD", "HOUSING", "UTILITIES", "FAMILY_SUPPORT", "YOUTH", "SENIORS",
  "VETERANS", "HEALTH", "MENTAL_HEALTH", "RECOVERY", "DISASTER",
  "TRANSPORTATION", "EDUCATION", "VOLUNTEER", "SPIRITUAL_CARE", "COMMUNITY_SPACE"
]);
const TRANSITIONS = Object.freeze({
  SUBMITTED: { VERIFY_SOURCE: "SOURCE_VERIFIED", REQUEST_CONFIRMATION: "NEEDS_CONFIRMATION", REJECT: "REJECTED" },
  SOURCE_VERIFIED: { CONFIRM_PROVIDER: "PROVIDER_CONFIRMED", REQUEST_CONFIRMATION: "NEEDS_CONFIRMATION", REJECT: "REJECTED" },
  PROVIDER_CONFIRMED: { APPROVE_INDEPENDENT_REVIEW: "INDEPENDENT_REVIEW_COMPLETE", REQUEST_CONFIRMATION: "NEEDS_CONFIRMATION", REJECT: "REJECTED" },
  INDEPENDENT_REVIEW_COMPLETE: { PUBLISH: "PUBLISHED", REQUEST_CONFIRMATION: "NEEDS_CONFIRMATION", REJECT: "REJECTED" },
  PUBLISHED: { REQUEST_CONFIRMATION: "NEEDS_CONFIRMATION", RETIRE: "RETIRED" }
});

function response(request, env, body, status = 200, privateResponse = false) {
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
  return response(request, env, { status, detail }, status, true);
}

async function readJson(request) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > 8192) throw new Error("Request body exceeds the permitted size.");
  const body = await request.text();
  if (body.length > 8192) throw new Error("Request body exceeds the permitted size.");
  try { return JSON.parse(body); } catch { throw new Error("Request body must be valid JSON."); }
}

function isHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
  } catch { return false; }
}

function bearer(request) {
  const value = request.headers.get("Authorization") || "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
}

function constantTimeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function cleanText(value, maximum) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function containsSensitivePublicText(value) {
  if (typeof value !== "string" || !value) return false;
  return /\b\d{3}-\d{2}-\d{4}\b|\b(?:social security number|ssn|date of birth|medical record|diagnosis|case number|case notes)\b|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(value);
}

export function validateOrganizationSubmission(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "An organization registration object is required." };
  }
  const allowed = new Set([
    "organization_name", "organization_type", "website", "public_email", "public_phone",
    "public_address", "city", "jurisdiction_code", "postal_code", "service_categories",
    "service_area", "public_description", "public_listing_consent", "accuracy_attestation",
    "no_beneficiary_data"
  ]);
  if (Object.keys(input).some((key) => !allowed.has(key))) {
    return { ok: false, error: "The registration contains unsupported fields. Do not submit a person's name or private beneficiary information." };
  }
  const organizationName = cleanText(input.organization_name);
  const website = cleanText(input.website);
  const city = cleanText(input.city);
  const state = cleanText(input.jurisdiction_code).toUpperCase();
  const organizationType = input.organization_type;
  const email = cleanText(input.public_email);
  const phone = cleanText(input.public_phone).replace(/[^\d+]/g, "");
  const address = cleanText(input.public_address);
  const postalCode = cleanText(input.postal_code);
  const serviceArea = cleanText(input.service_area);
  const description = cleanText(input.public_description);
  const categories = input.service_categories;
  if (!organizationName || organizationName.length > 200) return { ok: false, error: "Organization name is required and must be 200 characters or fewer." };
  if (!ORGANIZATION_TYPES.has(organizationType)) return { ok: false, error: "Select a supported organization type." };
  if (!isHttpsUrl(website) || website.length > 2048) return { ok: false, error: "Provide the organization's official HTTPS website." };
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return { ok: false, error: "The public organization email address is invalid." };
  if (phone && !/^\+?\d{10,15}$/.test(phone)) return { ok: false, error: "The public organization phone must contain 10 to 15 digits." };
  if (address.length > 240 || !city || city.length > 100) return { ok: false, error: "Provide a city and keep the public address within 240 characters." };
  if (!/^[A-Z]{2}$/.test(state)) return { ok: false, error: "A two-letter state or territory code is required." };
  if (postalCode && !/^\d{5}(?:-\d{4})?$/.test(postalCode)) return { ok: false, error: "Use a five-digit ZIP code, optionally followed by a four-digit extension." };
  if (!Array.isArray(categories) || categories.length < 1 || categories.length > 12 ||
      new Set(categories).size !== categories.length ||
      categories.some((category) => typeof category !== "string" || !SERVICE_CATEGORIES.has(category))) {
    return { ok: false, error: "Select between one and twelve supported service categories." };
  }
  if (serviceArea.length > 300 || description.length > 1200) return { ok: false, error: "Service area or public description exceeds the permitted length." };
  if (containsSensitivePublicText(serviceArea) || containsSensitivePublicText(description)) return { ok: false, error: "Public text cannot contain personal contact details, government identifiers, or private case/medical information. Use the organization contact fields for public channels." };
  if (input.public_listing_consent !== true || input.accuracy_attestation !== true || input.no_beneficiary_data !== true) {
    return { ok: false, error: "Public listing consent, accuracy attestation, and the no-beneficiary-data acknowledgement are required." };
  }
  return {
    ok: true,
    value: {
      organization_name: organizationName,
      organization_type: organizationType,
      website,
      public_email: email || null,
      public_phone: phone || null,
      public_address: address || null,
      city,
      jurisdiction_code: state,
      postal_code: postalCode || null,
      service_categories: [...categories],
      service_area: serviceArea || null,
      public_description: description || null
    }
  };
}

export function transitionOrganizationSubmission(current, action, priorReviews = []) {
  if (!current || !action || typeof action !== "object") return { ok: false, error: "A current submission and review action are required." };
  const next = TRANSITIONS[current.status]?.[action.decision];
  if (!next) return { ok: false, error: "The organization review transition is not permitted." };
  if (!isHttpsUrl(action.evidence_url) || action.evidence_url.length > 2048) return { ok: false, error: "Every review decision requires an HTTPS evidence URL." };
  if (typeof action.evidence_summary !== "string" || !action.evidence_summary.trim() || action.evidence_summary.length > 1200 || containsSensitivePublicText(action.evidence_summary)) {
    return { ok: false, error: "A concise evidence summary is required." };
  }
  const reviewers = priorReviews.filter((review) => review.reviewer_role === "reviewer");
  const distinctReviewers = new Set(reviewers.map((review) => review.reviewer_id));
  if (action.reviewer_role === "reviewer") {
    if (action.decision === "REQUEST_CONFIRMATION") return { ok: true, value: { ...current, status: next } };
    if (!["VERIFY_SOURCE", "CONFIRM_PROVIDER"].includes(action.decision)) {
      return { ok: false, error: "Reviewers may verify identity, confirm the provider, or request updated confirmation." };
    }
    if (reviewers.some((review) => review.reviewer_id === action.reviewer_id)) return { ok: false, error: "Two distinct reviewers are required." };
    if (action.decision === "VERIFY_SOURCE" && reviewers.length !== 0) return { ok: false, error: "Source verification must be the first review." };
    if (action.decision === "CONFIRM_PROVIDER" && (reviewers.length !== 1 || reviewers[0].decision !== "VERIFY_SOURCE")) return { ok: false, error: "Provider confirmation requires a different reviewer after source verification." };
  } else if (action.reviewer_role === "publisher") {
    if (action.decision === "REQUEST_CONFIRMATION") {
      if (reviewers.some((review) => review.reviewer_id === action.reviewer_id)) return { ok: false, error: "The publisher must be distinct from reviewers." };
      return { ok: true, value: { ...current, status: next } };
    }
    if (!["APPROVE_INDEPENDENT_REVIEW", "PUBLISH", "REJECT", "RETIRE"].includes(action.decision)) {
      return { ok: false, error: "The publisher may approve, publish, reject, retire, or request updated confirmation." };
    }
    if (reviewers.length !== 2 || distinctReviewers.size !== 2) return { ok: false, error: "Two distinct reviewer decisions are required before publisher action." };
    if (reviewers.some((review) => review.reviewer_id === action.reviewer_id)) return { ok: false, error: "The publisher must be distinct from both reviewers." };
    if (action.decision === "PUBLISH" && !priorReviews.some((review) => review.reviewer_role === "publisher" && review.decision === "APPROVE_INDEPENDENT_REVIEW")) {
      return { ok: false, error: "Independent publisher approval is required before publication." };
    }
  } else {
    return { ok: false, error: "A recognized reviewer or publisher role is required." };
  }
  return { ok: true, value: { ...current, status: next } };
}

function verificationCredentials(env) {
  const entries = [
    { role: "reviewer", token: String(env.BEACON_VERIFICATION_REVIEWER_ONE_TOKEN || ""), id: String(env.BEACON_VERIFICATION_REVIEWER_ONE_ID || ""), jurisdictions: String(env.BEACON_VERIFICATION_REVIEWER_ONE_JURISDICTIONS || "") },
    { role: "reviewer", token: String(env.BEACON_VERIFICATION_REVIEWER_TWO_TOKEN || ""), id: String(env.BEACON_VERIFICATION_REVIEWER_TWO_ID || ""), jurisdictions: String(env.BEACON_VERIFICATION_REVIEWER_TWO_JURISDICTIONS || "") },
    { role: "publisher", token: String(env.BEACON_VERIFICATION_PUBLISHER_TOKEN || ""), id: String(env.BEACON_VERIFICATION_PUBLISHER_ID || ""), jurisdictions: String(env.BEACON_VERIFICATION_PUBLISHER_JURISDICTIONS || "") }
  ];
  if (!entries.every((entry) => entry.token.length >= 32 && entry.id.length >= 1 && entry.jurisdictions.length >= 2) ||
      new Set(entries.map((entry) => entry.token)).size !== entries.length ||
      new Set(entries.map((entry) => entry.id)).size !== entries.length) return null;
  return entries;
}

async function createOrganizationSubmission(request, env) {
  if (!env.GRANTS_DB) return problem(request, env, 503, "Organization registration is unavailable until the D1 migration is applied.");
  let input;
  try { input = await readJson(request); } catch (error) { return problem(request, env, 400, error.message); }
  const validated = validateOrganizationSubmission(input);
  if (!validated.ok) return problem(request, env, 400, validated.error);
  const limiter = env.LIGHTHOUSE_ORG_SUBMISSION_LIMITER;
  if (!limiter || typeof limiter.limit !== "function") return problem(request, env, 503, "Organization registration rate limiting is not configured.");
  const key = request.headers.get("CF-Connecting-IP") || "unavailable-client";
  const limit = await limiter.limit({ key });
  if (!limit?.success) return problem(request, env, 429, "Please wait before submitting another organization registration.");
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const accessToken = [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const tokenHash = await sha256Hex(accessToken);
  const record = validated.value;
  try {
    await env.GRANTS_DB.batch([
      env.GRANTS_DB.prepare("INSERT INTO lighthouse_organization_submissions(id,access_token_hash,organization_name,organization_type,website,public_email,public_phone,public_address,city,jurisdiction_code,postal_code,service_categories_json,service_area,public_description,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .bind(id, tokenHash, record.organization_name, record.organization_type, record.website, record.public_email,
          record.public_phone, record.public_address, record.city, record.jurisdiction_code, record.postal_code,
          JSON.stringify(record.service_categories), record.service_area, record.public_description, "SUBMITTED", now, now),
      env.GRANTS_DB.prepare("INSERT INTO lighthouse_organization_events(id,submission_id,from_status,to_status,actor_type,actor_id,event_type,event_json,created_at) VALUES(?,?,?,?,?,?,?,?,?)")
        .bind(crypto.randomUUID(), id, null, "SUBMITTED", "SYSTEM", "PUBLIC_REGISTRATION", "ORGANIZATION_SUBMITTED",
          JSON.stringify({ organization_type: record.organization_type, jurisdiction_code: record.jurisdiction_code, consent_version: "2026-12-29", public_listing_consent: true, accuracy_attestation: true, no_beneficiary_data: true }), now)
    ]);
  } catch (error) {
    console.error(JSON.stringify({ event: "lighthouse_organization_submission_failed", error: error?.name || "Error" }));
    return problem(request, env, 503, "The registration could not be saved. Please try again later.");
  }
  return response(request, env, {
    reference: id,
    access_token: accessToken,
    status: "SUBMITTED",
    notice: "Your organization is registered for review, not yet published or verified. Save this private access token. Only the public organization details you submitted are stored; do not send resident names, contact details, case notes, or sensitive information."
  }, 202, true);
}

async function organizationStatus(request, env, id) {
  if (!env.GRANTS_DB) return problem(request, env, 503, "Organization registration is unavailable.");
  const token = bearer(request);
  if (!/^[a-f0-9]{64}$/.test(token)) return problem(request, env, 401, "A valid private organization access token is required.");
  let row;
  try { row = await env.GRANTS_DB.prepare("SELECT id,access_token_hash,status,created_at,updated_at,published_at,expires_at FROM lighthouse_organization_submissions WHERE id=?").bind(id).first(); }
  catch (error) {
    console.error(JSON.stringify({ event: "lighthouse_organization_status_failed", error: error?.name || "Error" }));
    return problem(request, env, 503, "Registration status is temporarily unavailable.");
  }
  if (!row || !constantTimeEqual(await sha256Hex(token), row.access_token_hash)) return problem(request, env, 404, "Registration not found or access token invalid.");
  return response(request, env, {
    reference: row.id, status: row.status, submitted_at: row.created_at,
    updated_at: row.updated_at, published_at: row.published_at, expires_at: row.expires_at
  }, 200, true);
}

async function organizationReviewQueue(request, env) {
  if (!env.GRANTS_DB) return problem(request, env, 503, "Organization review storage is unavailable.");
  const credentials = verificationCredentials(env);
  if (!credentials) return problem(request, env, 503, "Independent reviewer and publisher credentials are not fully configured.");
  const actor = credentials.find((entry) => constantTimeEqual(bearer(request), entry.token));
  if (!actor) return problem(request, env, 401, "Organization review authorization is invalid.");
  const jurisdictions = actor.jurisdictions.split(",").map((value) => value.trim().toUpperCase()).filter(Boolean);
  const scoped = !jurisdictions.includes("*");
  if (scoped && jurisdictions.length === 0) return problem(request, env, 403, "No jurisdiction scope is assigned to this reviewer.");
  const scopeSql = scoped ? " AND jurisdiction_code IN (" + jurisdictions.map(() => "?").join(",") + ")" : "";
  const query = "SELECT id,organization_name,organization_type,website,public_email,public_phone,public_address,city,jurisdiction_code,postal_code,service_categories_json,service_area,public_description,status,created_at,updated_at,(SELECT json_group_array(json_object('decision',r.decision,'reviewer_role',r.reviewer_role,'evidence_url',r.evidence_url,'evidence_summary',r.evidence_summary,'reviewed_at',r.created_at)) FROM lighthouse_organization_reviews r WHERE r.submission_id=s.id) AS evidence_json FROM lighthouse_organization_submissions s WHERE status IN ('SUBMITTED','SOURCE_VERIFIED','PROVIDER_CONFIRMED','INDEPENDENT_REVIEW_COMPLETE','PUBLISHED')" + scopeSql + " ORDER BY CASE status WHEN 'SUBMITTED' THEN 0 WHEN 'SOURCE_VERIFIED' THEN 1 WHEN 'PROVIDER_CONFIRMED' THEN 2 WHEN 'INDEPENDENT_REVIEW_COMPLETE' THEN 3 ELSE 4 END,created_at LIMIT 100";
  try {
    const result = await env.GRANTS_DB.prepare(query).bind(...(scoped ? jurisdictions : [])).all();
    return response(request, env, {
      reviewer_role: actor.role,
      jurisdiction_scope: jurisdictions,
      submissions: (result.results || []).map((row) => ({
        reference: row.id, name: row.organization_name, type: row.organization_type, website: row.website,
        public_email: row.public_email, public_phone: row.public_phone, public_address: row.public_address,
        city: row.city, jurisdiction_code: row.jurisdiction_code, postal_code: row.postal_code,
        service_categories: JSON.parse(row.service_categories_json), service_area: row.service_area,
        description: row.public_description, status: row.status, submitted_at: row.created_at,
        updated_at: row.updated_at, review_evidence: JSON.parse(row.evidence_json || "[]")
      }))
    }, 200, true);
  } catch (error) {
    console.error(JSON.stringify({ event: "lighthouse_organization_review_queue_failed", error: error?.name || "Error" }));
    return problem(request, env, 503, "The organization review queue is temporarily unavailable.");
  }
}

async function organizationReviewEvent(request, env, id) {
  if (!env.GRANTS_DB) return problem(request, env, 503, "Organization review storage is unavailable.");
  const credentials = verificationCredentials(env);
  if (!credentials) return problem(request, env, 503, "Independent reviewer and publisher credentials are not fully configured.");
  const authorization = bearer(request);
  const actor = credentials.find((entry) => constantTimeEqual(authorization, entry.token));
  if (!actor) return problem(request, env, 401, "Organization review authorization is invalid.");
  let input;
  try { input = await readJson(request); } catch (error) { return problem(request, env, 400, error.message); }
  if (!input || Object.keys(input).some((key) => !["decision", "evidence_url", "evidence_summary"].includes(key))) {
    return problem(request, env, 400, "The review event contains unsupported fields.");
  }
  const db = env.GRANTS_DB;
  let current, prior;
  try {
    current = await db.prepare("SELECT id,jurisdiction_code,status FROM lighthouse_organization_submissions WHERE id=?").bind(id).first();
    if (!current) return problem(request, env, 404, "Organization registration not found.");
    const jurisdictions = actor.jurisdictions.split(",").map((value) => value.trim().toUpperCase());
    if (!jurisdictions.includes("*") && !jurisdictions.includes(current.jurisdiction_code)) return problem(request, env, 403, "This reviewer is not authorized for the registration's jurisdiction.");
    prior = await db.prepare("SELECT reviewer_id,reviewer_role,decision FROM lighthouse_organization_reviews WHERE submission_id=? ORDER BY created_at").bind(id).all();
  } catch (error) {
    console.error(JSON.stringify({ event: "lighthouse_organization_review_read_failed", error: error?.name || "Error" }));
    return problem(request, env, 503, "The organization review record is temporarily unavailable.");
  }
  const reviews = prior.results || [];
  const transition = transitionOrganizationSubmission(current, {
    ...input, reviewer_id: actor.id, reviewer_role: actor.role
  }, reviews);
  if (!transition.ok) return problem(request, env, 409, transition.error);
  const now = new Date().toISOString();
  const publishedAt = transition.value.status === "PUBLISHED" ? now : null;
  const expiresAt = transition.value.status === "PUBLISHED" ? new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString() : null;
  try {
    const results = await db.batch([
      db.prepare("UPDATE lighthouse_organization_submissions SET status=?,updated_at=?,published_at=COALESCE(?,published_at),expires_at=COALESCE(?,expires_at) WHERE id=? AND status=?")
        .bind(transition.value.status, now, publishedAt, expiresAt, id, current.status),
      db.prepare("INSERT INTO lighthouse_organization_reviews(id,submission_id,reviewer_id,reviewer_role,decision,evidence_url,evidence_summary,created_at) SELECT ?,?,?,?,?,?,?,? WHERE changes()=1")
        .bind(crypto.randomUUID(), id, actor.id, actor.role, input.decision, input.evidence_url, input.evidence_summary.trim(), now),
      db.prepare("INSERT INTO lighthouse_organization_events(id,submission_id,from_status,to_status,actor_type,actor_id,event_type,event_json,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1")
        .bind(crypto.randomUUID(), id, current.status, transition.value.status, actor.role.toUpperCase(), actor.id,
          input.decision, JSON.stringify({ evidence_url: input.evidence_url }), now)
    ]);
    if (results.some((result) => result?.meta?.changes !== 1)) return problem(request, env, 409, "The registration changed concurrently; reload before retrying.");
  } catch (error) {
    console.error(JSON.stringify({ event: "lighthouse_organization_review_failed", error: error?.name || "Error" }));
    return problem(request, env, 503, "The review decision could not be recorded.");
  }
  return response(request, env, { reference: id, status: transition.value.status }, 201, true);
}

async function publicOrganizations(request, env) {
  if (!env.GRANTS_DB) return problem(request, env, 503, "The public organization registry is unavailable.");
  const state = new URL(request.url).searchParams.get("state")?.toUpperCase();
  if (state && !/^[A-Z]{2}$/.test(state)) return problem(request, env, 400, "State must be a two-letter jurisdiction code.");
  const now = new Date().toISOString();
  const columns = "s.id,s.organization_name,s.organization_type,s.website,s.public_email,s.public_phone,s.public_address,s.city,s.jurisdiction_code,s.postal_code,s.service_categories_json,s.service_area,s.public_description,s.published_at,s.expires_at,(SELECT json_group_array(json_object('decision',r.decision,'evidence_url',r.evidence_url,'evidence_summary',r.evidence_summary,'reviewed_at',r.created_at)) FROM lighthouse_organization_reviews r WHERE r.submission_id=s.id) AS evidence_json";
  const query = state
    ? "SELECT " + columns + " FROM lighthouse_organization_submissions s WHERE s.status='PUBLISHED' AND s.expires_at>? AND s.jurisdiction_code=? ORDER BY s.organization_name LIMIT 500"
    : "SELECT " + columns + " FROM lighthouse_organization_submissions s WHERE s.status='PUBLISHED' AND s.expires_at>? ORDER BY s.jurisdiction_code,s.organization_name LIMIT 500";
  try {
    const result = await (state ? env.GRANTS_DB.prepare(query).bind(now, state) : env.GRANTS_DB.prepare(query).bind(now)).all();
    return response(request, env, {
      organizations: (result.results || []).map((row) => ({
        id: row.id, name: row.organization_name, type: row.organization_type, website: row.website,
        public_email: row.public_email, public_phone: row.public_phone, address: row.public_address,
        city: row.city, jurisdiction_code: row.jurisdiction_code, postal_code: row.postal_code,
        service_categories: JSON.parse(row.service_categories_json), service_area: row.service_area,
        description: row.public_description, published_at: row.published_at, expires_at: row.expires_at,
        source_evidence: JSON.parse(row.evidence_json || "[]"),
        verification_state: "INDEPENDENTLY_REVIEWED", partner_state: "NOT_PARTNERED",
        service_availability: "NOT_ASSERTED", eligibility: "NOT_ASSESSED"
      }))
    });
  } catch (error) {
    console.error(JSON.stringify({ event: "lighthouse_public_organizations_unavailable", error: error?.name || "Error" }));
    return problem(request, env, 503, "The public organization registry is temporarily unavailable.");
  }
}

export async function expireOrganizationSubmissions(env = {}) {
  if (!env.GRANTS_DB) return { skipped: true, expired: 0 };
  const now = new Date().toISOString();
  const expired = await env.GRANTS_DB.prepare("SELECT id FROM lighthouse_organization_submissions WHERE status='PUBLISHED' AND expires_at<=? ORDER BY expires_at LIMIT 100").bind(now).all();
  let count = 0;
  for (const row of expired.results || []) {
    const results = await env.GRANTS_DB.batch([
      env.GRANTS_DB.prepare("UPDATE lighthouse_organization_submissions SET status='NEEDS_CONFIRMATION',updated_at=? WHERE id=? AND status='PUBLISHED' AND expires_at<=?")
        .bind(now, row.id, now),
      env.GRANTS_DB.prepare("INSERT INTO lighthouse_organization_events(id,submission_id,from_status,to_status,actor_type,actor_id,event_type,event_json,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1")
        .bind(crypto.randomUUID(), row.id, "PUBLISHED", "NEEDS_CONFIRMATION", "SYSTEM", "ORGANIZATION_EXPIRY_JOB",
          "PUBLICATION_EXPIRED", JSON.stringify({ reason: "90_DAY_RECONFIRMATION_REQUIRED" }), now)
    ]);
    if (results.every((result) => result?.meta?.changes === 1)) count++;
  }
  return { skipped: false, expired: count };
}

export async function handleOrganizationGatewayRequest(request, env = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/v1(?=\/)/, "");
  if (!path.startsWith("/api/organizations")) return null;
  if (request.method === "OPTIONS") {
    const preflight = response(request, env, {}, 200);
    return new Response(null, { status: 204, headers: preflight.headers });
  }
  if (path === "/api/organizations/review-queue" && ["GET", "HEAD"].includes(request.method)) return organizationReviewQueue(request, env);
  if (path === "/api/organizations" && ["GET", "HEAD"].includes(request.method)) return publicOrganizations(request, env);
  if (path === "/api/organizations/submissions" && request.method === "POST") {
    try { return await createOrganizationSubmission(request, env); }
    catch (error) { return problem(request, env, 400, error.message || "The registration request is invalid."); }
  }
  const statusMatch = path.match(/^\/api\/organizations\/submissions\/([a-f0-9-]{36})$/i);
  if (statusMatch && ["GET", "HEAD"].includes(request.method)) return organizationStatus(request, env, statusMatch[1]);
  const reviewMatch = path.match(/^\/api\/organizations\/submissions\/([a-f0-9-]{36})\/events$/i);
  if (reviewMatch && request.method === "POST") return organizationReviewEvent(request, env, reviewMatch[1]);
  return problem(request, env, 404, "Organization gateway route not found.");
}
