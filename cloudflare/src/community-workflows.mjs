// Active national workflows for service Beacons, facility opt-in, service-gap
// surveys and Crisis Watch. Public submissions are PII-free and unpublished
// until two distinct authenticated reviewers approve them.
const ORIGINS = new Set(["https://tri-state-grant-matrix.pages.dev", "https://atphobia22.github.io"]);
const JURISDICTIONS = new Set(["AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","PR","AS","GU","MP","VI"]);
const SENSITIVE_KEYS = new Set(["residentname","beneficiaryname","clientname","patientname","applicantname","casenotes","diagnosis","ssn","socialsecuritynumber","immigrationstatus","incomedocuments","medicalrecord","personalemail","personalphone","narrative"]);
const SERVICE_CODES = new Set(["food","utilities","housing","shelter","rental-assistance","energy-assistance","employment","job-training","reentry","education","literacy","digital-access","health","behavioral-health","family-support","victim-support","transportation","legal-aid","childcare","elder-services","disability-support","community-action","other"]);
const GAP_LEVELS = new Set(["LOW","MODERATE","HIGH","CRITICAL"]);
const text = (value, max) => typeof value === "string" && value.trim().length > 0 && value.trim().length <= max && !/[\u0000-\u001f\u007f]/.test(value);
const https = (value) => { try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password && url.href.length <= 1000; } catch { return false; } };
const json = (body, status = 200, origin = "") => {
  const headers = { "content-type":"application/json; charset=utf-8", "cache-control":"no-store", "x-content-type-options":"nosniff", "referrer-policy":"strict-origin-when-cross-origin" };
  if (ORIGINS.has(origin)) { headers["access-control-allow-origin"] = origin; headers.vary = "Origin"; }
  return new Response(JSON.stringify(body), { status, headers });
};
async function readBody(request, max = 8192) {
  if (!(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) return { error:"Content-Type must be application/json" };
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > max) return { error:"Request body exceeds size limit" };
  let raw = "";
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let total = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > max) { await reader.cancel(); return { error:"Request body exceeds size limit" }; }
      raw += decoder.decode(part.value, { stream:true });
    }
    raw += decoder.decode();
  }
  try { const value = JSON.parse(raw); return value && typeof value === "object" && !Array.isArray(value) ? { value } : { error:"JSON body must be an object" }; }
  catch { return { error:"Request body must be valid JSON" }; }
}
function noSensitiveFields(input) {
  const forbidden = (value, depth = 0) => {
    if (depth > 8 || value === null || typeof value !== "object") return false;
    for (const [key, child] of Object.entries(value)) {
      const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (SENSITIVE_KEYS.has(key.toLowerCase()) || /^(?:name|fullname|firstname|lastname|dob|dateofbirth|ssn|socialsecuritynumber|case|casenotes|diagnosis|medicalrecord|immigrationstatus|income|narrative|personalemail|personalphone|residentemail|residentphone)$/.test(normalized)) return true;
      if (forbidden(child, depth + 1)) return true;
    }
    return false;
  };
  return !forbidden(input);
}
export function validateCommunityWorkflowItem(itemType, input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok:false, error:"A JSON object is required" };
  if (!noSensitiveFields(input)) return { ok:false, error:"Sensitive personal or case data is not accepted by this public workflow" };
  const jurisdiction = String(input.jurisdiction_code || "").trim().toUpperCase();
  if (!JURISDICTIONS.has(jurisdiction)) return { ok:false, error:"A supported state, DC or territory jurisdiction code is required" };
  const zip = input.zip_code == null || input.zip_code === "" ? null : String(input.zip_code);
  if (zip !== null && !/^\d{5}$/.test(zip)) return { ok:false, error:"ZIP code must contain five digits" };
  if (itemType === "PUBLIC_FACILITY_OPT_IN" && !zip) {
    return { ok:false, error:"A five-digit ZIP code is required for facility geographic matching" };
  }
  if (itemType === "SERVICE_BEACON" || itemType === "PUBLIC_FACILITY_OPT_IN") {
    const name = String(input.organization_name || "").trim();
    const website = String(input.website_url || "").trim();
    if (!text(name, 160) || !https(website)) return { ok:false, error:"Organization name and an official HTTPS website are required" };
    const services = input.services == null ? [] : input.services;
    if (!Array.isArray(services) || services.length > 20 || services.some((code) => typeof code !== "string" || !SERVICE_CODES.has(code))) return { ok:false, error:"Services must use the published service taxonomy" };
    const description = text(input.description,600) ? input.description.trim() : "";
    const pillar = String(input.pillar || "mercy").trim().toLowerCase();
    if (!["love","grace","mercy"].includes(pillar)) return { ok:false, error:"Pillar must be love, grace or mercy" };
    if (/(?:\\b\\d{3}-\\d{2}-\\d{4}\\b|[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}|\\b(?:my case|my diagnosis|my income|i am|i'm|resident|patient|client)\\b)/i.test(description)) {
      return { ok:false, error:"Description must contain organization-level service information, not personal or case details" };
    }
    const value = {
      item_type:itemType, organization_name:name, organization_type:String(input.organization_type || "community_organization").slice(0,60),
      website_url:new URL(website).href, jurisdiction_code:jurisdiction, zip_code:zip,
      facility_address:text(input.facility_address,240) ? input.facility_address.trim() : null,
      city:text(input.city,100) ? input.city.trim() : null,
      services:[...new Set(services)], description, pillar,
      faith_participation_policy:"VOLUNTARY_ONLY",
      service_access_policy:"NO_RELIGIOUS_TEST_OR_WORSHIP_REQUIREMENT",
      public_contact_phone:text(input.public_contact_phone,40) ? input.public_contact_phone.trim() : null,
      public_contact_email:text(input.public_contact_email,160) ? input.public_contact_email.trim() : null,
      verification_status:"SUBMITTED_NOT_VERIFIED", review_status:"PENDING_REVIEW",
      availability_status:"UNKNOWN", eligibility_status:"NOT_ASSESSED",
      map_pin_status:zip ? "NOT_PUBLISHED_PENDING_ADDRESS_AND_COORDINATE_REVIEW" : "NOT_PUBLISHED_MISSING_ZIP_GEOGRAPHY"
    };
    if (itemType === "PUBLIC_FACILITY_OPT_IN") {
      if (input.facility_opt_in !== true || !text(input.authority_attestation,400) || !value.facility_address) return { ok:false, error:"Facility opt-in requires a physical address, affirmative opt-in and representative authority attestation" };
      value.facility_opt_in = true;
      value.authority_attestation = true;
    }
    return { ok:true, value };
  }
  if (itemType === "SERVICE_GAP_SURVEY") {
    const category = String(input.service_category || "").trim().toLowerCase();
    const level = String(input.gap_level || "").trim().toUpperCase();
    const method = String(input.source_method || "").trim().toUpperCase();
    if (!zip || !SERVICE_CODES.has(category) || !GAP_LEVELS.has(level) || !["COMMUNITY_SURVEY","PUBLIC_MEETING","AGENCY_ASSESSMENT"].includes(method)) return { ok:false, error:"Survey requires ZIP, service category, gap level and an approved structured collection method" };
    return { ok:true, value:{ item_type:itemType, jurisdiction_code:jurisdiction, zip_code:zip, service_category:category, gap_level:level, source_method:method, review_status:"PENDING_REVIEW", privacy:"AGGREGATE_ONLY_NO_CASE_NARRATIVE" } };
  }
  if (itemType === "CRISIS_WATCH") {
    const sourceId = String(input.source_id || "").trim();
    const sourceUrl = String(input.source_url || "").trim();
    const title = String(input.title || "").trim();
    const summary = String(input.summary || "").trim();
    const published = Date.parse(input.published_at);
    if (!/^[a-z0-9][a-z0-9._:-]{1,99}$/i.test(sourceId) || !https(sourceUrl) || !text(title,240) || !text(summary,1600) || !Number.isFinite(published) || published > Date.now() + 86400000 || published < Date.now() - 180 * 86400000) return { ok:false, error:"Crisis Watch requires a dated public source, HTTPS provenance, title and factual summary within the publication window" };
    if (Object.keys(input).some((key) => /score|rank|risk_level|sentiment/i.test(key))) return { ok:false, error:"Numerical or inferred crisis scoring is not accepted" };
    return { ok:true, value:{ item_type:itemType, jurisdiction_code:jurisdiction, source_id:sourceId, source_url:new URL(sourceUrl).href, title, summary, published_at:new Date(published).toISOString(), review_status:"PENDING_REVIEW", editorial_status:"AWAITING_HUMAN_REVIEW", positive_counterweight_review:"REQUIRED_WHEN_RELEVANT" } };
  }
  return { ok:false, error:"Unsupported workflow item type" };
}
async function audit(db, itemId, eventType, actorId, payload) {
  const eventId = crypto.randomUUID();
  const event = { event_id:eventId, item_id:itemId, event_type:eventType, actor_id:actorId, payload };
  const eventJson = JSON.stringify(event);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(eventJson));
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2,"0")).join("");
  return db.prepare("INSERT INTO community_workflow_audit (id,item_id,event_type,actor_id,event_json,event_sha256) VALUES (?,?,?,?,?,?)")
    .bind(eventId,itemId,eventType,actorId,eventJson,hash);
}
async function conditionalAudit(db,itemId,eventType,actorId,payload) {
  const eventId = crypto.randomUUID();
  const event = { event_id:eventId, item_id:itemId, event_type:eventType, actor_id:actorId, payload };
  const eventJson = JSON.stringify(event);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(eventJson));
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2,"0")).join("");
  return db.prepare("INSERT INTO community_workflow_audit (id,item_id,event_type,actor_id,event_json,event_sha256) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM community_workflow_items WHERE id=? AND review_status=?)")
    .bind(eventId,itemId,eventType,actorId,eventJson,hash,itemId,eventType);
}
async function limited(binding, request) {
  if (!binding || typeof binding.limit !== "function") return false;
  const key = request.headers.get("CF-Connecting-IP") || "unknown-client";
  try { return (await binding.limit({ key })).success === true; } catch { return false; }
}
function jurisdictionScope(value) {
  if (typeof value !== "string") return null;
  const codes = value.split(",").map((code) => code.trim().toUpperCase());
  if (codes.length < 1 || codes.length > JURISDICTIONS.size ||
      codes.some((code) => !JURISDICTIONS.has(code)) ||
      new Set(codes).size !== codes.length) return null;
  return codes;
}
function reviewerConfigurationAvailable(env) {
  const tokenOne = env.COMMUNITY_REVIEWER_ONE_TOKEN;
  const tokenTwo = env.COMMUNITY_REVIEWER_TWO_TOKEN;
  const idOne = String(env.COMMUNITY_REVIEWER_ONE_ID || "");
  const idTwo = String(env.COMMUNITY_REVIEWER_TWO_ID || "");
  const scopeOne = jurisdictionScope(env.COMMUNITY_REVIEWER_ONE_JURISDICTIONS);
  const scopeTwo = jurisdictionScope(env.COMMUNITY_REVIEWER_TWO_JURISDICTIONS);
  if (typeof tokenOne !== "string" || tokenOne.length < 32 ||
      typeof tokenTwo !== "string" || tokenTwo.length < 32 || tokenOne === tokenTwo ||
      !/^[A-Za-z0-9._:-]{2,80}$/.test(idOne) ||
      !/^[A-Za-z0-9._:-]{2,80}$/.test(idTwo) || idOne === idTwo ||
      !scopeOne || !scopeTwo) return false;
  const adminToken = env.COMMUNITY_REVIEW_ADMIN_TOKEN;
  if (adminToken !== undefined && adminToken !== "") {
    const adminId = String(env.COMMUNITY_REVIEW_ADMIN_ID || "");
    const adminScope = jurisdictionScope(env.COMMUNITY_REVIEW_ADMIN_JURISDICTIONS);
    if (typeof adminToken !== "string" || adminToken.length < 32 ||
        adminToken === tokenOne || adminToken === tokenTwo ||
        !/^[A-Za-z0-9._:-]{2,80}$/.test(adminId) ||
        adminId === idOne || adminId === idTwo || !adminScope) return false;
  }
  return true;
}
function reviewer(request, env) {
  if (request.headers.has("Origin")) return null;
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!reviewerConfigurationAvailable(env)) return null;
  const options = [
    { token:env.COMMUNITY_REVIEWER_ONE_TOKEN, id:env.COMMUNITY_REVIEWER_ONE_ID,
      jurisdictions:jurisdictionScope(env.COMMUNITY_REVIEWER_ONE_JURISDICTIONS), role:"reviewer" },
    { token:env.COMMUNITY_REVIEWER_TWO_TOKEN, id:env.COMMUNITY_REVIEWER_TWO_ID,
      jurisdictions:jurisdictionScope(env.COMMUNITY_REVIEWER_TWO_JURISDICTIONS), role:"reviewer" },
    ...(env.COMMUNITY_REVIEW_ADMIN_TOKEN ? [{
      token:env.COMMUNITY_REVIEW_ADMIN_TOKEN, id:env.COMMUNITY_REVIEW_ADMIN_ID,
      jurisdictions:jurisdictionScope(env.COMMUNITY_REVIEW_ADMIN_JURISDICTIONS), role:"admin"
    }] : [])
  ];
  for (const candidate of options) {
    if (typeof candidate.token !== "string" || candidate.token.length < 32 || candidate.token.length !== token.length) continue;
    let mismatch = 0;
    for (let i=0;i<token.length;i++) mismatch |= token.charCodeAt(i) ^ candidate.token.charCodeAt(i);
    if (mismatch === 0) return { id:candidate.id, role:candidate.role || "reviewer", jurisdictions:candidate.jurisdictions || [] };
  }
  return null;
}
function responseProblem(message,status) { return { status, body:{ detail:message } }; }
async function submit(itemType, request, env, limiterName) {
  if (request.method !== "POST") return responseProblem("Submission requires POST",405);
  if (env.COMMUNITY_SUBMISSIONS_ENABLED !== "true" || !reviewerConfigurationAvailable(env)) {
    return responseProblem("Community submissions are disabled until the two-reviewer security configuration is complete",503);
  }
  const origin = request.headers.get("Origin") || "";
  if (origin && !ORIGINS.has(origin)) return responseProblem("Origin is not permitted",403);
  if (!env.GRANTS_DB || typeof env.GRANTS_DB.prepare !== "function") return responseProblem("Submission storage is not configured",503);
  if (!await limited(env[limiterName],request)) return responseProblem("Submission rate limit unavailable or exceeded",429);
  const parsed = await readBody(request);
  if (parsed.error) return responseProblem(parsed.error,400);
  const validated = validateCommunityWorkflowItem(itemType,parsed.value);
  if (!validated.ok) return responseProblem(validated.error,400);
  const id = crypto.randomUUID();
  const submitterId = crypto.randomUUID();
  const itemJson = JSON.stringify(validated.value);
  try {
    await env.GRANTS_DB.batch([
      env.GRANTS_DB.prepare("INSERT INTO community_workflow_items (id,item_type,jurisdiction_code,zip_code,source_id,source_url,item_json,submitter_id) VALUES (?,?,?,?,NULL,NULL,?,?)")
        .bind(id,itemType,validated.value.jurisdiction_code,validated.value.zip_code,itemJson,submitterId),
      await audit(env.GRANTS_DB,id,"SUBMITTED",submitterId,{ item_type:itemType, submitter_id:submitterId })
    ]);
  } catch { return responseProblem("Submission could not be saved; the database migration or storage binding is unavailable",503); }
  return { status:202, body:{ status:"PENDING_REVIEW", reference:id, submitter_reference:submitterId, publication:"Nothing is published until two distinct authenticated reviewers approve the submission", personal_case_data_stored:false } };
}
async function ingestCrisis(request,env) {
  if (request.method !== "POST" || request.headers.has("Origin")) return responseProblem("Crisis Watch ingestion is server-to-server POST only",405);
  const secret = env.CRISIS_WATCH_INGEST_TOKEN;
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (typeof secret !== "string" || secret.length < 32 || token.length !== secret.length) return responseProblem("Crisis Watch ingestion is not configured or unauthorized",503);
  let mismatch=0; for(let i=0;i<token.length;i++) mismatch |= token.charCodeAt(i)^secret.charCodeAt(i);
  if(mismatch!==0) return responseProblem("Unauthorized Crisis Watch ingestion",401);
  if(!env.GRANTS_DB) return responseProblem("Crisis Watch storage is unavailable",503);
  const parsed=await readBody(request,32768);
  if(parsed.error) return responseProblem(parsed.error,400);
  const records=Array.isArray(parsed.value.items)?parsed.value.items:[parsed.value];
  if(records.length<1||records.length>25) return responseProblem("Ingestion batch must contain 1-25 records",400);
  const allowlist=new Set(String(env.CRISIS_WATCH_ALLOWED_HOSTS||"www.fema.gov,www.ready.gov,www.weather.gov,www.cdc.gov,www.usa.gov").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean));
  const statements=[];
  for(const record of records){
    const checked=validateCommunityWorkflowItem("CRISIS_WATCH",record);
    if(!checked.ok) return responseProblem(checked.error,400);
    const host=new URL(checked.value.source_url).hostname.toLowerCase();
    if(!allowlist.has(host)) return responseProblem("Crisis Watch source host is not on the configured source-authorized allowlist",403);
    const id=crypto.randomUUID();
    const itemJson=JSON.stringify(checked.value);
    statements.push(env.GRANTS_DB.prepare("INSERT OR IGNORE INTO community_workflow_items (id,item_type,jurisdiction_code,zip_code,source_id,source_url,item_json) VALUES (?,'CRISIS_WATCH',?,NULL,?,?,?)")
      .bind(id,checked.value.jurisdiction_code,checked.value.source_id,checked.value.source_url,itemJson));
    statements.push(await audit(env.GRANTS_DB,id,"INGESTED","crisis-watch-ingestor",{source_id:checked.value.source_id,source_url:checked.value.source_url}));
  }
  try{await env.GRANTS_DB.batch(statements);}catch{return responseProblem("Crisis Watch ingestion could not be persisted",503);}
  return {status:202,body:{status:"INGESTED_PENDING_EDITORIAL_REVIEW",received:records.length,published:0,score_generation:false}};
}
async function listPublic(env,itemType,limit=100) {
  if(!env.GRANTS_DB) return responseProblem("Public workflow records are not configured",503);
  const expiryClause = itemType === "SERVICE_BEACON"
    ? " AND expires_at IS NOT NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')" : "";
  const rows=await env.GRANTS_DB.prepare("SELECT id,item_json,created_at,published_at,expires_at FROM community_workflow_items WHERE item_type=? AND review_status='APPROVED'" + expiryClause + " ORDER BY published_at DESC LIMIT ?").bind(itemType,limit).all();
  return {status:200,body:{items:(rows.results||[]).map(row=>({id:row.id,...JSON.parse(row.item_json),review_status:"APPROVED",verification_status:"COMMUNITY_SUBMISSION_TWO_REVIEWER_APPROVED",created_at:row.created_at,published_at:row.published_at,expires_at:row.expires_at||null})),review_status:"APPROVED_ONLY",human_review_required:true,beacon_validity_days:itemType==="SERVICE_BEACON"?90:undefined}};
}
async function review(request,env) {
  if(request.method!=="POST") return responseProblem("Review requires POST",405);
  if(!reviewerConfigurationAvailable(env)) return responseProblem("Reviewer credentials are not configured",503);
  const actor=reviewer(request,env);
  if(!actor) return responseProblem("Authenticated server-side reviewer token required",401);
  if(!env.GRANTS_DB||typeof env.GRANTS_DB.batch!=="function") return responseProblem("Review storage is unavailable",503);
  const parsed=await readBody(request,8192); if(parsed.error)return responseProblem(parsed.error,400);
  const body=parsed.value, itemId=String(body.item_id||"").trim(), decision=String(body.decision||"").toUpperCase();
  const evidence=String(body.evidence_url||"").trim(), notes=String(body.notes||"").trim();
  if(!/^[0-9a-f-]{36}$/i.test(itemId)||!["APPROVE","REJECT"].includes(decision)||!https(evidence)||notes.length>1000) return responseProblem("Item, decision, HTTPS evidence and bounded notes are required",400);
  const item=await env.GRANTS_DB.prepare("SELECT id,item_type,review_status,item_json,submitter_id,jurisdiction_code FROM community_workflow_items WHERE id=?").bind(itemId).first();
  if(!item) return responseProblem("Workflow item not found",404);
  if(!actor.jurisdictions.includes(String(item.jurisdiction_code || "").trim().toUpperCase())) {
    return responseProblem("Reviewer is not authorized for this jurisdiction",403);
  }
  if(item.review_status!=="PENDING_REVIEW") return responseProblem("Only pending items may be reviewed",409);
  if(actor.id === item.submitter_id) return responseProblem("A submitter cannot review or approve their own submission",403);
  if(decision === "APPROVE" && actor.role !== "reviewer") return responseProblem("Administrator credentials cannot substitute for either independent reviewer approval",403);
  const reviewId=crypto.randomUUID();
  const reviewPayload={review_id:reviewId,item_id:itemId,reviewer_id:actor.id,decision,evidence_url:new URL(evidence).href,notes};
  try{
    await env.GRANTS_DB.batch([
      env.GRANTS_DB.prepare("INSERT INTO community_workflow_reviews (id,item_id,reviewer_id,reviewer_role,decision,evidence_url,notes) VALUES (?,?,?,?,?,?,?)")
        .bind(reviewId,itemId,actor.id,actor.role,decision,reviewPayload.evidence_url,notes),
      await audit(env.GRANTS_DB,itemId,"REVIEW_RECORDED",actor.id,reviewPayload),
      env.GRANTS_DB.prepare("UPDATE community_workflow_items SET review_status=CASE WHEN EXISTS (SELECT 1 FROM community_workflow_reviews WHERE item_id=? AND decision='REJECT') THEN 'REJECTED' WHEN (SELECT COUNT(*) FROM community_workflow_reviews WHERE item_id=? AND decision='APPROVE' AND reviewer_role='reviewer')>=2 THEN 'APPROVED' ELSE 'PENDING_REVIEW' END, published_at=CASE WHEN (SELECT COUNT(*) FROM community_workflow_reviews WHERE item_id=? AND decision='APPROVE' AND reviewer_role='reviewer')>=2 AND NOT EXISTS (SELECT 1 FROM community_workflow_reviews WHERE item_id=? AND decision='REJECT') THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE published_at END, expires_at=CASE WHEN (SELECT COUNT(*) FROM community_workflow_reviews WHERE item_id=? AND decision='APPROVE' AND reviewer_role='reviewer')>=2 AND NOT EXISTS (SELECT 1 FROM community_workflow_reviews WHERE item_id=? AND decision='REJECT') THEN strftime('%Y-%m-%dT%H:%M:%fZ','now','+90 days') ELSE expires_at END WHERE id=? AND review_status='PENDING_REVIEW'")
        .bind(itemId,itemId,itemId,itemId,itemId,itemId,itemId),
      await conditionalAudit(env.GRANTS_DB,itemId,"PUBLISHED",actor.id,{decision:"APPROVE",workflow_item_id:itemId}),
      await conditionalAudit(env.GRANTS_DB,itemId,"REJECTED",actor.id,{decision:"REJECT",workflow_item_id:itemId}),
      env.GRANTS_DB.prepare("INSERT OR IGNORE INTO community_beacon_sync_outbox (id,workflow_item_id,payload_json) SELECT ?,w.id,json_object('workflow_id',w.id,'approval_status','APPROVED','submitter_id',w.submitter_id,'reviewer_ids',json((SELECT json_group_array(reviewer_id) FROM community_workflow_reviews WHERE item_id=w.id AND decision='APPROVE' AND reviewer_role='reviewer')),'review_evidence',json((SELECT json_group_array(json_object('reviewer_id',reviewer_id,'evidence_url',evidence_url)) FROM community_workflow_reviews WHERE item_id=w.id AND decision='APPROVE' AND reviewer_role='reviewer')),'organization_name',json_extract(w.item_json,'$.organization_name'),'website_url',json_extract(w.item_json,'$.website_url'),'jurisdiction_code',w.jurisdiction_code,'zip_code',w.zip_code,'facility_address',json_extract(w.item_json,'$.facility_address'),'city',json_extract(w.item_json,'$.city'),'public_contact_phone',json_extract(w.item_json,'$.public_contact_phone'),'public_contact_email',json_extract(w.item_json,'$.public_contact_email'),'services',json(json_extract(w.item_json,'$.services')),'published_at',w.published_at,'expires_at',w.expires_at) FROM community_workflow_items w WHERE w.id=? AND w.item_type='SERVICE_BEACON' AND w.review_status='APPROVED' AND w.expires_at IS NOT NULL AND w.zip_code IS NOT NULL")
        .bind(crypto.randomUUID(),itemId)
    ]);
  }catch{return responseProblem("Review could not be saved; duplicate reviewer decisions are not permitted",409);}
  const updated=await env.GRANTS_DB.prepare("SELECT review_status FROM community_workflow_items WHERE id=?").bind(itemId).first();
  return {status:201,body:{status:updated?.review_status||"PENDING_REVIEW",item_id:itemId,reviewer_id:actor.id,distinct_reviewer_approval_required:2,publication_requires_two_approvals:true}};
}
export async function handleCommunityWorkflowRequest(request,env={}) {
  const url=new URL(request.url), path=url.pathname, origin=request.headers.get("Origin")||"";
  if(request.method==="OPTIONS"){
    const headers={"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"Content-Type,Authorization","access-control-max-age":"86400"};
    if(ORIGINS.has(origin))headers["access-control-allow-origin"]=origin;
    return new Response(null,{status:204,headers});
  }
  let result;
  if(path==="/api/community/submissions"||path==="/v1/community/submissions") result=await submit("SERVICE_BEACON",request,env,"COMMUNITY_SUBMISSION_LIMITER");
  else if(path==="/api/community/facility-opt-in"||path==="/v1/community/facility-opt-in") result=await submit("PUBLIC_FACILITY_OPT_IN",request,env,"COMMUNITY_SUBMISSION_LIMITER");
  else if(path==="/api/community/service-gap-surveys"||path==="/v1/community/service-gap-surveys") result=await submit("SERVICE_GAP_SURVEY",request,env,"COMMUNITY_SURVEY_LIMITER");
  else if(path==="/api/community/crisis-watch/ingest"||path==="/v1/community/crisis-watch/ingest") result=await ingestCrisis(request,env);
  else if(path==="/api/community/reviews"||path==="/v1/community/reviews") result=await review(request,env);
  else if(path==="/api/community/review-queue"||path==="/v1/community/review-queue"){
    if(request.method!=="GET") result=responseProblem("Review queue requires GET",405);
    else{
      const actor=reviewer(request,env);
      if(!reviewerConfigurationAvailable(env))result=responseProblem("Reviewer credentials are not configured",503);
      else if(!actor)result=responseProblem("Authenticated server-side reviewer token required",401);
      else if(!env.GRANTS_DB)result=responseProblem("Review storage is unavailable",503);
      else{
        const scope = actor.jurisdictions;
        const placeholders = scope.map(() => "?").join(",");
        const rows=await env.GRANTS_DB.prepare(
          "SELECT id,item_type,jurisdiction_code,zip_code,item_json,review_status,created_at " +
          "FROM community_workflow_items WHERE review_status='PENDING_REVIEW' " +
          "AND jurisdiction_code IN (" + placeholders + ") ORDER BY created_at ASC LIMIT 100"
        ).bind(...scope).all();
        result={status:200,body:{reviewer_id:actor.id,jurisdictions:scope,
          items:(rows.results||[]).map(row=>({id:row.id,item_type:row.item_type,jurisdiction_code:row.jurisdiction_code,zip_code:row.zip_code,item:JSON.parse(row.item_json),review_status:row.review_status,created_at:row.created_at}))}};
      }
    }
  }else if(path==="/api/community/beacons"||path==="/v1/community/beacons") result=await listPublic(env,"SERVICE_BEACON");
  else if(path==="/api/community/facilities"||path==="/v1/community/facilities") result=await listPublic(env,"PUBLIC_FACILITY_OPT_IN");
  else if(path==="/api/community/crisis-watch"||path==="/v1/community/crisis-watch") result=await listPublic(env,"CRISIS_WATCH");
  else if(path==="/api/community/service-gaps"||path==="/v1/community/service-gaps"){
    if(!env.GRANTS_DB)result=responseProblem("Survey aggregation is unavailable",503);
    else{
      const rows=await env.GRANTS_DB.prepare("SELECT jurisdiction_code,zip_code,json_extract(item_json,'$.service_category') AS service_category,json_extract(item_json,'$.gap_level') AS gap_level,COUNT(*) AS reports FROM community_workflow_items WHERE item_type='SERVICE_GAP_SURVEY' AND review_status='APPROVED' AND expires_at>? GROUP BY jurisdiction_code,zip_code,service_category,gap_level ORDER BY reports DESC LIMIT 500").bind(new Date().toISOString()).all();
      result={status:200,body:{items:rows.results||[],privacy:"AGGREGATE_ONLY",minimum_group_size:3,disclosure:"Counts below three are suppressed."}};
      result.body.items=result.body.items.filter(row=>row.reports>=3);
    }
  }else return null;
  return json(result.body,result.status,origin);
}
