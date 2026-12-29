import { LOCAL_REFERRAL_LINKS } from "./community-provider-constants.mjs";
import { loadApprovedCommunityBeacons } from "./community-beacon-integration.mjs";

export const PROVIDER_SNAPSHOT_PATH = "data/community/providers-manifest.json";
const MAX_COMPRESSED_BYTES = 12 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 48 * 1024 * 1024;
const CACHE_TTL_MS = 15 * 60 * 1000;
const snapshotCache = new Map();
const STATE_NEIGHBORS = Object.freeze({
  AL:["FL","GA","MS","TN"], AK:[], AZ:["CA","NV","UT","CO","NM"], AR:["MO","TN","MS","LA","TX","OK"],
  CA:["OR","NV","AZ"], CO:["WY","NE","KS","OK","NM","UT"], CT:["NY","MA","RI"], DE:["MD","PA","NJ"],
  DC:["MD","VA"], FL:["AL","GA"], GA:["FL","AL","TN","NC","SC"], HI:[], ID:["WA","OR","NV","UT","WY","MT"],
  IL:["WI","IA","MO","KY","IN"], IN:["IL","MI","OH","KY"], IA:["MN","WI","IL","MO","NE","SD"],
  KS:["NE","MO","OK","CO"], KY:["IL","IN","OH","WV","VA","TN","MO"], LA:["TX","AR","MS"],
  ME:["NH"], MD:["VA","WV","PA","DE","DC"], MA:["NY","VT","NH","CT","RI"], MI:["WI","IN","OH"],
  MN:["ND","SD","IA","WI"], MS:["LA","AR","TN","AL"], MO:["IA","IL","KY","TN","AR","OK","KS","NE"],
  MT:["ID","WY","SD","ND"], NE:["SD","IA","MO","KS","CO","WY"], NV:["OR","ID","UT","AZ","CA"],
  NH:["ME","MA","VT"], NJ:["NY","PA","DE"], NM:["AZ","CO","OK","TX"], NY:["PA","NJ","CT","MA","VT"],
  NC:["VA","TN","GA","SC"], ND:["MT","SD","MN"], OH:["MI","PA","WV","KY","IN"], OK:["CO","KS","MO","AR","TX","NM"],
  OR:["WA","ID","NV","CA"], PA:["NY","NJ","DE","MD","WV","OH"], RI:["CT","MA"], SC:["NC","GA"],
  SD:["ND","MN","IA","NE","WY","MT"], TN:["KY","VA","NC","GA","AL","MS","AR","MO"], TX:["NM","OK","AR","LA"],
  UT:["ID","WY","CO","NM","AZ","NV"], VT:["NY","NH","MA"], VA:["NC","TN","KY","WV","MD","DC"],
  WA:["OR","ID"], WV:["OH","PA","MD","VA","KY"], WI:["MN","MI","IA","IL"], WY:["MT","SD","NE","CO","UT","ID"],
});

const hudCocCache = new Map();
const HUD_COC_LAYER = "https://services.arcgis.com/VTyQ9soqVukalItT/ArcGIS/rest/services/CoC_Geo_Type/FeatureServer/0/query";

export function haversineMiles(lat1, lon1, lat2, lon2) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 3958.7613 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const SERVICE_LABELS = Object.freeze({
  food: "Food assistance",
  utilities: "Utility assistance",
  housing: "Housing assistance",
  shelter: "Shelter referral",
  "rental-assistance": "Rental assistance",
  "energy-assistance": "Energy assistance",
  employment: "Employment assistance",
  "job-training": "Job training",
  reentry: "Reentry support",
  education: "Education support",
  literacy: "Literacy support",
  "digital-access": "Digital access",
  health: "Health services",
  "behavioral-health": "Behavioral health services",
  "family-support": "Family support",
  "victim-support": "Victim support",
  transportation: "Transportation assistance",
  "legal-aid": "Legal aid",
  childcare: "Childcare",
  "elder-services": "Elder services",
  "disability-support": "Disability support",
  "community-action": "Community Action services",
  other: "Community services",
  "library-access":"Public library access",
  "digital-access":"Digital access and online resources",
  "literacy":"Literacy and learning",
  "public-computers":"Public computers",
  "community-learning":"Community learning",
  "primary-care":"Primary care",
  "preventive-care":"Preventive care",
  "community-health":"Community health services",
  "job-search":"Job search assistance",
  "career-counseling":"Career counseling",
  "workforce-training-referral":"Workforce training referrals",
  "resume-assistance":"Resume assistance",
  "workforce-development":"Workforce development",
  "training-provider-referral":"Training provider referrals",
  "employer-services":"Employer services",
  "csbg-state-office-referral":"State or territory CSBG program routing",
  "community-action-network-referral":"Community Action Agency network referral",
  "community-action":"Community Action intake",
  "energy-assistance-referral":"Energy assistance referral",
  "public-housing-referral":"Public housing program information",
  "housing-choice-voucher-referral":"Housing Choice Voucher program information",
  "housing-choice-voucher":"Housing Choice Voucher program information",
  "housing-assistance":"Housing assistance information",
  "basic-needs-referral":"Basic-needs referral",
});
function referralInstructions(category) {
  const instructions = {
    "library":"Ask the branch to confirm current public hours, computer or Wi-Fi access, device lending, language support and accessibility.",
    "health-center":"Call the site to confirm the specific service, new-patient intake, appointment availability, accepted insurance and any sliding-fee process.",
    "housing-authority":"Contact the housing authority for its current application process, waitlist status, eligibility rules and accessible alternatives. A listing does not mean a waitlist is open.",
    "american-job-center":"Contact the center to confirm current walk-in or appointment intake, career services, training referrals and any eligibility requirements.",
    "workforce-board":"Ask the board which local American Job Center or training provider serves your ZIP or county.",
    "community-action":"Ask the local agency which programs serve your county, what documents are needed and whether intake is currently open.",
    "community-action-state-office":"Ask the state CSBG office which eligible local Community Action agency serves your county or municipality and which local program currently accepts applications.",
    "community-action-state-association":"Ask the statewide Community Action association to identify the member agency assigned to your county and provide its official local intake contact.",
  };
  return instructions[category] || "Use the official source contact to ask which services are currently offered at this location and how to begin intake.";
}

const NETWORK_CATEGORIES = Object.freeze({
  "basic-needs": new Set(["community-action", "community-action-state-office", "community-action-state-association", "social-service"]),
  "housing-stability": new Set(["housing-provider", "continuum-of-care", "housing-authority"]),
  "education-digital": new Set(["library"]),
  "employment-restoration": new Set(["workforce-provider", "reentry-provider", "american-job-center", "workforce-board"]),
  "health-family": new Set(["health-center", "behavioral-health"]),
});

function validCoordinate(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

function normalizeProvider(provider) {
  if (!provider || typeof provider !== "object" || typeof provider.id !== "string" ||
      typeof provider.name !== "string" || !provider.name.trim()) return null;
  let url;
  try {
    url = new URL(provider.source_url);
    if (url.protocol !== "https:") return null;
  } catch { return null; }
  const lat = provider.lat === null || provider.lat === undefined || provider.lat === "" ? Number.NaN : Number(provider.lat);
  const lon = provider.lon === null || provider.lon === undefined || provider.lon === "" ? Number.NaN : Number(provider.lon);
  const partnershipVerified = provider.partner_state === "PARTNERED" && provider.partnership_verified === true &&
    typeof provider.partnership_agreement_id === "string" && provider.partnership_agreement_id.trim().length > 0 &&
    typeof provider.partnership_verified_by === "string" && provider.partnership_verified_by.trim().length > 0 &&
    typeof provider.partnership_verified_at === "string" && Number.isFinite(Date.parse(provider.partnership_verified_at));
  return {
    id: provider.id,
    name: provider.name.trim(),
    category: provider.category,
    state: provider.state || null,
    address: provider.address || null,
    city: provider.city || null,
    zip: /^\d{5}$/.test(String(provider.zip || "")) ? String(provider.zip) : null,
    county: provider.county || null,
    county_fips: provider.county_fips || null,
    service_counties: Array.isArray(provider.service_counties) ? provider.service_counties : [],
    service_states: Array.isArray(provider.service_states) ? provider.service_states : [],
    phone: provider.phone || null,
    website: provider.website && /^https:\/\//i.test(provider.website) ? provider.website : null,
    lat: validCoordinate(lat, -90, 90) ? lat : null,
    lon: validCoordinate(lon, -180, 180) ? lon : null,
    geocode_precision: provider.geocode_precision || "UNAVAILABLE",
    source_id: provider.source_id,
    partner_state: partnershipVerified ? "PARTNERED" : "NOT_PARTNERED",
    ...(partnershipVerified ? { partnership_verified_at: provider.partnership_verified_at, partnership_verified_by: "AUTHORIZED_REVIEWER" } : {}),
    source_url: url.href,
    source_as_of: provider.source_as_of || null,
    services: Array.isArray(provider.services) ? provider.services : [],
    email: typeof provider.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(provider.email) ? provider.email : null,
    referral_instructions: typeof provider.referral_instructions === "string" ? provider.referral_instructions : null,
    verification_status: provider.verification_status || "SOURCE_DATASET_MATCH",
    contact_status: provider.contact_status || "NOT_INDEPENDENTLY_CONFIRMED",
    ...(provider.community_review ? { community_review: provider.community_review } : {}),
    availability_status: "UNKNOWN",
    eligibility_status: "NOT_ASSESSED",
    service_delivery: {
      offerings: (Array.isArray(provider.services) ? provider.services : []).map((code) => ({
        code: String(code),
        label: SERVICE_LABELS[String(code)] || String(code).replaceAll("-", " "),
        evidence: "CATEGORY_BASED_ROUTING",
        confirmed: false,
      })),
      contact: {
        status: provider.phone || provider.email || provider.website ? "PUBLISHED_BY_SOURCE_NOT_INDEPENDENTLY_CONFIRMED" : "NO_DIRECT_CONTACT_PUBLISHED",
        phone: provider.phone || null,
        email: typeof provider.email === "string" ? provider.email : null,
        website: provider.website && /^https:\/\//i.test(provider.website) ? provider.website : null,
        official_source: url.href,
      },
      availability: {
        status: "UNKNOWN",
        last_verified_at: null,
        method: "NO_DIRECT_PROVIDER_CONFIRMATION",
        message: "Current intake, capacity, appointment availability and service hours have not been confirmed. Contact the organization before travelling or relying on a referral.",
      },
      eligibility: { status: "NOT_ASSESSED", decision_owner: "SERVICE_PROVIDER_OR_ADMINISTERING_AGENCY" },
      referral_instructions: typeof provider.referral_instructions === "string" ? provider.referral_instructions : referralInstructions(provider.category),
    },
  };
}

export async function lookupHudContinuum(lat, lon, fetcher = fetch, now = Date.now()) {
  if (!validCoordinate(Number(lat), -90, 90) || !validCoordinate(Number(lon), -180, 180)) {
    return { status: "UNAVAILABLE", source: HUD_COC_LAYER, as_of: "FY2024", reason: "ZIP centroid unavailable" };
  }
  const cacheKey = Number(lat).toFixed(3) + "," + Number(lon).toFixed(3);
  const cached = hudCocCache.get(cacheKey);
  if (cached && now - cached.at < 6 * 60 * 60 * 1000) return cached.value;
  const url = new URL(HUD_COC_LAYER);
  url.searchParams.set("where", "1=1");
  url.searchParams.set("geometry", JSON.stringify({ x: Number(lon), y: Number(lat), spatialReference: { wkid: 4326 } }));
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", "ST_1,STATE_NAME,COCNUM,COCNAME,Geo_Type");
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");
  try {
    const response = await fetcher(url.href, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("HUD CoC geography service returned HTTP " + response.status);
    const data = await response.json();
    if (data.error) throw new Error(data.error.message || "HUD CoC geography service error");
    const attributes = data.features?.[0]?.attributes;
    const value = attributes ? {
      status: "OBSERVED",
      coc_number: attributes.COCNUM || null,
      name: attributes.COCNAME || null,
      state: attributes.ST_1 || null,
      state_name: attributes.STATE_NAME || null,
      geography_type: attributes.Geo_Type || null,
      dataset: "HUD Continuum of Care Geographic Boundaries",
      as_of: "FY2024",
      source: "https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/CoC_Geo_Type/FeatureServer",
      access_note: "This identifies the HUD CoC geographic area containing the Census ZIP-area centroid. It does not identify a shelter, provider, coordinated-entry phone number, or current service availability.",
    } : {
      status: "UNAVAILABLE", source: HUD_COC_LAYER, as_of: "FY2024",
      reason: "No HUD Continuum of Care polygon matched this ZIP-area centroid.",
    };
    hudCocCache.set(cacheKey, { at: now, value });
    return value;
  } catch (error) {
    return { status: "UNAVAILABLE", source: HUD_COC_LAYER, as_of: "FY2024", reason: error?.message || "HUD CoC geography lookup failed" };
  }
}

export function searchCommunityProviders(params = new URLSearchParams(), snapshot, now = new Date()) {
  const zip = String(params.get("zip") || "").trim();
  const radius = params.has("radius") ? Number(params.get("radius")) : 25;
  const q = String(params.get("q") || "").trim().toLowerCase();
  const network = String(params.get("network") || "").trim();
  const service = String(params.get("service") || "").trim().toLowerCase();
  const state = String(params.get("state") || "").trim().toUpperCase();
  const limit = params.has("limit") ? Number(params.get("limit")) : 50;
  const offset = params.has("offset") ? Number(params.get("offset")) : 0;
  if (!/^\d{5}$/.test(zip)) return { status: 400, body: { detail: "ZIP must contain exactly five digits" } };
  if (!Number.isFinite(radius) || ![5, 10, 25, 50, 100].includes(radius)) return { status: 400, body: { detail: "Radius must be 5, 10, 25, 50 or 100 miles" } };
  if (q.length > 120) return { status: 400, body: { detail: "Search query exceeds 120 characters" } };
  if (network && !NETWORK_CATEGORIES[network]) return { status: 400, body: { detail: "Unknown service network" } };
  if (service && !Object.hasOwn(SERVICE_LABELS, service)) return { status: 400, body: { detail: "Unknown service code" } };
  if (state && !/^[A-Z]{2}$/.test(state)) return { status: 400, body: { detail: "State must be a two-letter postal code" } };
  if (!Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isInteger(offset) || offset < 0 || offset > 10000) {
    return { status: 400, body: { detail: "Invalid pagination (limit 1-100, offset 0-10000)" } };
  }
  if (!snapshot || !Array.isArray(snapshot.providers) || !snapshot.zip_centroids) {
    return { status: 503, body: {
      schema: "icare.community_providers.v1", status: "UNAVAILABLE",
      detail: "The national provider snapshot has not been published or could not be loaded.",
      items: [], total: null, local_referral_links: LOCAL_REFERRAL_LINKS,
      provider_availability_verified: false, eligibility_verified: false,
    } };
  }
  const centroid = snapshot.zip_centroids[zip] || null;
  const hasCentroid = Boolean(centroid && validCoordinate(Number(centroid.lat), -90, 90) && validCoordinate(Number(centroid.lon), -180, 180));
  if (state && centroid?.state && state !== String(centroid.state).toUpperCase()) {
    return { status: 400, body: { detail: "Selected state does not match the state resolved from this ZIP code", zip, resolved_state: centroid.state } };
  }
  const countyCandidates = Array.isArray(centroid?.county_candidates) && centroid.county_candidates.length
    ? centroid.county_candidates
    : (centroid?.county ? [{ state: centroid.state || null, county_fips: centroid.county_fips || null, county: centroid.county, land_overlap_ratio: null }] : []);
  const zipCountyNames = new Set(countyCandidates.map((item) => String(item.county || "").trim().toLocaleLowerCase()).filter(Boolean));
  const providers = [];
  for (const raw of snapshot.providers) {
    const provider = normalizeProvider(raw);
    if (!provider) continue;
    if (state && provider.state !== state) continue;
    if (network && !NETWORK_CATEGORIES[network].has(provider.category)) continue;
    if (service && !provider.services.includes(service)) continue;
    const serviceText = provider.services.map((code) => SERVICE_LABELS[code] || code).join(" ");
    if (q && !(provider.name + " " + (provider.city || "") + " " + (provider.county || "") + " " + provider.services.join(" ") + " " + serviceText).toLowerCase().includes(q)) continue;
    let distance = null;
    if (hasCentroid && provider.lat !== null && provider.lon !== null) distance = haversineMiles(centroid.lat, centroid.lon, provider.lat, provider.lon);
    else if (provider.zip === zip) distance = 0;
    const countyMatch = provider.service_counties.some((name) => zipCountyNames.has(String(name || "").trim().toLocaleLowerCase()));
    const stateMatch = Boolean(centroid?.state && provider.service_states.includes(centroid.state));
    if ((distance !== null && distance <= radius) || countyMatch || stateMatch) providers.push({ ...provider, distance_miles: hasCentroid && distance !== null ? Math.round(distance * 10) / 10 : null, match_type: stateMatch ? "STATEWIDE_REFERRAL" : (countyMatch ? "COUNTY_SERVICE_AREA" : (provider.zip === zip ? "EXACT_ZIP" : "RADIUS")) });
  }
  providers.sort((a, b) => (a.distance_miles ?? Number.POSITIVE_INFINITY) - (b.distance_miles ?? Number.POSITIVE_INFINITY) || a.name.localeCompare(b.name));
  const sourceFreshness = Object.fromEntries(Object.entries(snapshot.sources || {}).map(([sourceId, source]) => [sourceId, {
    status: String(source.status || "UNAVAILABLE"),
    as_of: source.as_of || source.retrieved_at || null,
    records: Number.isInteger(source.records) ? source.records : 0,
  }]));
  const countyCodes = new Set(Object.values(snapshot.zip_centroids).flatMap((item) => (Array.isArray(item.county_candidates) && item.county_candidates.length ? item.county_candidates.map((candidate) => String(candidate.county_fips || "")) : [String(item.county_fips || "")])).filter((value) => /^\d{5}$/.test(value)));
  const jurisdictionCodes = new Set([
    ...Object.values(snapshot.zip_centroids).map((item) => String(item.state || "")),
    ...snapshot.providers.map((item) => String(item.state || "")),
  ].filter((value) => /^[A-Z]{2}$/.test(value)));
  const nationalCounts = snapshot.counts && typeof snapshot.counts === "object" ? snapshot.counts : {};
  const datasetCounts = {
    jurisdictions: Number.isInteger(nationalCounts.states_covered) ? nationalCounts.states_covered : jurisdictionCodes.size,
    counties: countyCodes.size,
    zip_geographies: Number.isInteger(nationalCounts.zip_centroids) ? nationalCounts.zip_centroids : Object.keys(snapshot.zip_centroids).length,
    providers: Number.isInteger(nationalCounts.providers) ? nationalCounts.providers : snapshot.providers.length,
    providers_loaded: snapshot.providers.length,
    state_csbg_contacts: Number.isInteger(nationalCounts.state_csbg_contacts) ? nationalCounts.state_csbg_contacts : snapshot.providers.filter((provider) => provider.source_id === "acf-csbg-state-territory-contacts").length,
    sources: Object.keys(snapshot.sources || {}).length,
  };
  return { status: 200, body: {
    schema: "icare.community_providers.v1",
    status: "OBSERVED",
    generated_at: snapshot.generated_at || null,
    source_freshness: sourceFreshness,
    dataset_counts: datasetCounts,
    filters: { zip, radius, state: state || centroid?.state || null, network: network || null, service: service || null, q: q || null },
    geography: { status: hasCentroid ? "OBSERVED" : (providers.length ? "PARTIAL" : "UNAVAILABLE"), method: "CENSUS_ZCTA_CENTROID", state: centroid?.state || null, county: centroid?.county || null, county_fips: centroid?.county_fips || null, county_candidates: countyCandidates.map((item) => ({ state: item.state || null, county: item.county || null, county_fips: item.county_fips || null, land_overlap_ratio: item.land_overlap_ratio !== null && item.land_overlap_ratio !== undefined && Number.isFinite(Number(item.land_overlap_ratio)) ? Number(item.land_overlap_ratio) : null })), precision: centroid?.precision || "EXACT_ZIP_MATCH_ONLY", note: hasCentroid ? "ZIP Code Tabulation Areas approximate USPS ZIP geography; distances are straight-line estimates, not driving directions. County candidates are Census land-overlap relationships, not resident-address or legal service-jurisdiction determinations." : "No Census ZCTA centroid exists for this ZIP; only exact ZIP matches are returned and no distance is inferred." },
    total: providers.length, limit, offset,
    items: providers.slice(offset, offset + limit),
    local_referral_links: LOCAL_REFERRAL_LINKS,
    provider_availability_verified: false,
    eligibility_verified: false,
    notice: "Source-dataset match confirms inclusion in the cited public dataset only. Contact details and current services have not been independently confirmed. Availability and eligibility are unknown; call before travelling.",
  } };
}

export function selectProviderShardStates(state, radius = 25) {
  const origin = String(state || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(origin)) return [];
  const selected = new Set([origin]);
  const firstHop = STATE_NEIGHBORS[origin] || [];
  for (const neighbor of firstHop) selected.add(neighbor);
  if (radius >= 100) {
    for (const neighbor of firstHop) {
      for (const second of STATE_NEIGHBORS[neighbor] || []) selected.add(second);
    }
  }
  return [...selected].sort();
}

async function loadGzipJson(url, fetcher, now) {
  const cached = snapshotCache.get(url);
  if (cached && now - cached.at < CACHE_TTL_MS) return cached.data;
  const response = await fetcher(url, { headers: { Accept: "application/gzip" } });
  if (!response.ok) throw new Error("Provider data shard unavailable (HTTP " + response.status + ")");
  const compressed = await response.arrayBuffer();
  if (compressed.byteLength > MAX_COMPRESSED_BYTES) throw new Error("Provider data shard exceeds compressed byte limit");
  if (typeof DecompressionStream !== "function") throw new Error("Gzip decompression is unavailable in this runtime");
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
  const bytes = await new Response(stream).arrayBuffer();
  if (bytes.byteLength > MAX_UNCOMPRESSED_BYTES) throw new Error("Provider data shard exceeds uncompressed byte limit");
  const data = JSON.parse(new TextDecoder().decode(bytes));
  snapshotCache.set(url, { at: now, data });
  return data;
}

export async function loadCommunityProviderSnapshot(env = {}, fetcher = fetch, now = Date.now(), params = new URLSearchParams()) {
  const base = String(env.PUBLIC_SITE_URL || "https://tri-state-grant-matrix.pages.dev/").replace(/\/?$/, "/");
  const manifestUrl = new URL(PROVIDER_SNAPSHOT_PATH, base).href;
  let manifestEntry = snapshotCache.get(manifestUrl);
  let manifest;
  if (manifestEntry && now - manifestEntry.at < CACHE_TTL_MS) manifest = manifestEntry.data;
  else {
    const response = await fetcher(manifestUrl, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Provider manifest unavailable (HTTP " + response.status + ")");
    manifest = await response.json();
    if (manifest.schema !== "icare.community_providers.v1" || !manifest.provider_shards || !manifest.zip_centroids_artifact) {
      throw new Error("Provider manifest schema validation failed");
    }
    snapshotCache.set(manifestUrl, { at: now, data: manifest });
  }
  const centroidUrl = new URL(manifest.zip_centroids_artifact, base).href;
  const centroidData = await loadGzipJson(centroidUrl, fetcher, now);
  if (centroidData.schema !== "icare.community_zip_centroids.v1" || !centroidData.zip_centroids) {
    throw new Error("ZIP centroid artifact schema validation failed");
  }
  const zip = String(params.get("zip") || "");
  const centroid = centroidData.zip_centroids[zip] || null;
  const radius = Number(params.get("radius") || 25);
  const states = centroid?.state ? selectProviderShardStates(centroid.state, radius) : [];
  const shardEntries = await Promise.all(states.map(async (state) => {
    const path = manifest.provider_shards[state];
    if (!path) return null;
    const url = new URL(path, base).href;
    const shard = await loadGzipJson(url, fetcher, now);
    if (shard.schema !== "icare.community_provider_shard.v1" || shard.state !== state || !Array.isArray(shard.providers)) {
      throw new Error("Provider shard schema validation failed for " + state);
    }
    return shard;
  }));
  const providers = shardEntries.filter(Boolean).flatMap((shard) => shard.providers);
  return {
    ...manifest,
    zip_centroids: centroidData.zip_centroids,
    providers,
    loaded_provider_states: shardEntries.filter(Boolean).map((shard) => shard.state),
  };
}

const VERIFIED_INTAKE_STATUSES = new Set(["OPEN", "WAITLIST", "PAUSED", "CLOSED"]);
const VERIFIED_CAPACITY_STATUSES = new Set(["AVAILABLE", "LIMITED", "FULL", "UNKNOWN"]);
const VERIFIED_METHODS = new Set(["DIRECT_PROVIDER_CONTACT", "PROVIDER_API", "OFFICIAL_SOURCE"]);

function constantTimeTokenMatch(actual, expected) {
  if (typeof actual !== "string" || typeof expected !== "string" || actual.length !== expected.length || expected.length < 32) return false;
  let difference = 0;
  for (let index = 0; index < actual.length; index += 1) difference |= actual.charCodeAt(index) ^ expected.charCodeAt(index);
  return difference === 0;
}

export function applyVerifiedServiceStatuses(items, rows, now = new Date()) {
  const currentTime = now.getTime();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item.service_delivery) continue;
    item.availability_status = "UNKNOWN";
    item.service_delivery.availability = {
      status: "UNKNOWN",
      last_verified_at: null,
      valid_until: null,
      message: "No current service-specific verification is available.",
    };
    item.service_delivery.offerings = item.service_delivery.offerings.map((offering) => ({
      ...offering,
      availability: { status: "UNKNOWN", verified_at: null },
    }));
  }
  const byProvider = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const verifiedAt = Date.parse(row.verified_at);
    const expiresAt = Date.parse(row.expires_at);
    if (!row.provider_id || !row.service_code || !VERIFIED_INTAKE_STATUSES.has(row.intake_status) ||
        !VERIFIED_CAPACITY_STATUSES.has(row.capacity_status) || !VERIFIED_METHODS.has(row.verification_method) ||
        !Number.isFinite(verifiedAt) || !Number.isFinite(expiresAt) || expiresAt <= currentTime || verifiedAt > currentTime) continue;
    if (!byProvider.has(row.provider_id)) byProvider.set(row.provider_id, new Map());
    const serviceMap = byProvider.get(row.provider_id);
    if (!serviceMap.has(row.service_code) || Date.parse(serviceMap.get(row.service_code).verified_at) < verifiedAt) serviceMap.set(row.service_code, row);
  }
  for (const item of Array.isArray(items) ? items : []) {
    const serviceMap = byProvider.get(item.id);
    if (!serviceMap || !item.service_delivery) continue;
    let verifiedCount = 0;
    let latestVerifiedAt = null;
    let earliestExpiry = null;
    item.service_delivery.offerings = item.service_delivery.offerings.map((offering) => {
      const row = serviceMap.get(offering.code);
      if (!row) return { ...offering, availability: { status: "UNKNOWN", verified_at: null } };
      verifiedCount += 1;
      if (!latestVerifiedAt || Date.parse(row.verified_at) > Date.parse(latestVerifiedAt)) latestVerifiedAt = row.verified_at;
      if (!earliestExpiry || Date.parse(row.expires_at) < Date.parse(earliestExpiry)) earliestExpiry = row.expires_at;
      return {
        ...offering,
        availability: {
          status: row.intake_status,
          capacity: row.capacity_status,
          verified_at: row.verified_at,
          valid_until: row.expires_at,
          method: row.verification_method,
          evidence_url: row.evidence_url,
          evidence_summary: row.evidence_summary || null,
        },
      };
    });
    if (verifiedCount) {
      const total = item.service_delivery.offerings.length;
      item.service_delivery.availability = {
        status: verifiedCount === total ? "SERVICE_LEVEL_VERIFIED" : "PARTIALLY_VERIFIED",
        verified_services: verifiedCount,
        total_services: total,
        last_verified_at: latestVerifiedAt,
        valid_until: earliestExpiry,
        message: "Verification applies only to the named service and expires automatically. Other services, capacity and eligibility remain unconfirmed.",
      };
      item.availability_status = verifiedCount === total ? "SERVICE_LEVEL_VERIFIED" : "PARTIALLY_VERIFIED";
    }
  }
  return items;
}

async function loadVerifiedServiceStatuses(db, items, now = new Date()) {
  if (!db || typeof db.prepare !== "function" || !Array.isArray(items) || !items.length) return { status: "NOT_CONFIGURED", rows: [] };
  const ids = [...new Set(items.map((item) => item.id).filter(Boolean))].slice(0, 100);
  if (!ids.length) return { status: "NOT_CONFIGURED", rows: [] };
  const placeholders = ids.map(() => "?").join(",");
  const sql = "SELECT provider_id, service_code, intake_status, capacity_status, verification_method, evidence_url, evidence_summary, verified_at, expires_at FROM community_provider_service_status WHERE provider_id IN (" + placeholders + ") AND expires_at > ? ORDER BY verified_at DESC";
  try {
    const result = await db.prepare(sql).bind(...ids, now.toISOString()).all();
    return { status: "OBSERVED", rows: Array.isArray(result?.results) ? result.results : [] };
  } catch {
    return { status: "UNAVAILABLE", rows: [] };
  }
}

export async function handleCommunityProviderStatusReviewRequest(request, env = {}) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
  if (request.method !== "POST") return new Response(JSON.stringify({ detail: "Service-status reviews require POST" }), { status: 405, headers });
  if (request.headers.has("Origin")) return new Response(JSON.stringify({ detail: "Status reviews are server-to-server only" }), { status: 403, headers });
  const reviewerId = String(env.COMMUNITY_STATUS_REVIEWER_ID || "").trim();
  const reviewerRole = String(env.COMMUNITY_STATUS_REVIEW_ROLE || "").trim().toLowerCase();
  if (typeof env.COMMUNITY_STATUS_REVIEW_TOKEN !== "string" || env.COMMUNITY_STATUS_REVIEW_TOKEN.length < 32 ||
      !/^[A-Za-z0-9._:-]{2,80}$/.test(reviewerId) || !["service_verifier", "admin"].includes(reviewerRole) ||
      !env.GRANTS_DB || typeof env.GRANTS_DB.prepare !== "function" || typeof env.GRANTS_DB.batch !== "function") {
    return new Response(JSON.stringify({ detail: "Service-status review is not configured with a named server-side reviewer and role" }), { status: 503, headers });
  }
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!constantTimeTokenMatch(token, env.COMMUNITY_STATUS_REVIEW_TOKEN)) return new Response(JSON.stringify({ detail: "Unauthorized service-status reviewer" }), { status: 401, headers });
  if (!(request.headers.get("Content-Type") || "").toLowerCase().includes("application/json")) return new Response(JSON.stringify({ detail: "Content-Type must be application/json" }), { status: 415, headers });
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > 4096) return new Response(JSON.stringify({ detail: "Status-review payload exceeds 4 KB" }), { status: 413, headers });
  let raw = "";
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4096) { await reader.cancel(); return new Response(JSON.stringify({ detail: "Status-review payload exceeds 4 KB" }), { status: 413, headers }); }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  }
  let body;
  try { body = JSON.parse(raw); } catch { return new Response(JSON.stringify({ detail: "Request body must be valid JSON" }), { status: 400, headers }); }
  const providerId = String(body.provider_id || "").trim();
  const serviceCode = String(body.service_code || "").trim();
  const intakeStatus = String(body.intake_status || "").trim().toUpperCase();
  const capacityStatus = String(body.capacity_status || "UNKNOWN").trim().toUpperCase();
  const verificationMethod = String(body.verification_method || "").trim().toUpperCase();
  const evidenceSummary = String(body.evidence_summary || "").trim();
  const verifiedAt = Date.parse(body.verified_at);
  const expiresAt = Date.parse(body.expires_at);
  const now = Date.now();
  if (!/^[A-Za-z0-9:_-]{1,100}$/.test(providerId) || !Object.hasOwn(SERVICE_LABELS, serviceCode)) return new Response(JSON.stringify({ detail: "Provider or service identifier is invalid or not in the service taxonomy" }), { status: 400, headers });
  if (!VERIFIED_INTAKE_STATUSES.has(intakeStatus) || !VERIFIED_CAPACITY_STATUSES.has(capacityStatus) || !VERIFIED_METHODS.has(verificationMethod)) return new Response(JSON.stringify({ detail: "Unsupported intake, capacity or verification state" }), { status: 400, headers });
  if (evidenceSummary.length > 500 || Array.from(evidenceSummary).some((character) => character.charCodeAt(0) < 32)) return new Response(JSON.stringify({ detail: "Reviewer ID or evidence summary is invalid" }), { status: 400, headers });
  if (!Number.isFinite(verifiedAt) || !Number.isFinite(expiresAt) || verifiedAt > now || verifiedAt < now - 30 * 86400000 || expiresAt <= now || expiresAt > verifiedAt + 30 * 86400000) return new Response(JSON.stringify({ detail: "Verification must be current and expire within 30 days" }), { status: 400, headers });
  let evidence;
  try { evidence = new URL(String(body.evidence_url || "")); if (evidence.protocol !== "https:" || evidence.username || evidence.password || evidence.href.length > 1000) throw new Error("invalid"); }
  catch { return new Response(JSON.stringify({ detail: "Evidence URL must be a valid HTTPS link" }), { status: 400, headers }); }
  const statusId = crypto.randomUUID();
  const eventId = crypto.randomUUID();
  const verifiedIso = new Date(verifiedAt).toISOString();
  const expiresIso = new Date(expiresAt).toISOString();
  const event = {
    event_id: eventId, event_type: "COMMUNITY_PROVIDER_SERVICE_STATUS_VERIFIED",
    subject_id: providerId, actor_id: reviewerId, actor_role: reviewerRole,
    payload: { service_code: serviceCode, intake_status: intakeStatus, capacity_status: capacityStatus,
      verification_method: verificationMethod, evidence_url: evidence.href, evidence_summary: evidenceSummary || null,
      verified_at: verifiedIso, expires_at: expiresIso, status_record_id: statusId },
  };
  const eventJson = JSON.stringify(event);
  const eventHash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(eventJson))))
    .map((byte) => byte.toString(16).padStart(2, "0")).join("");
  try {
    await env.GRANTS_DB.batch([
      env.GRANTS_DB.prepare("INSERT INTO community_provider_service_status (id, provider_id, service_code, intake_status, capacity_status, verification_method, evidence_url, evidence_summary, verified_at, expires_at, reviewer_id, reviewer_role) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(
        statusId, providerId, serviceCode, intakeStatus, capacityStatus, verificationMethod, evidence.href, evidenceSummary || null,
        verifiedIso, expiresIso, reviewerId, reviewerRole
      ),
      env.GRANTS_DB.prepare("INSERT INTO community_provider_review_events (id, event_type, subject_id, actor_id, actor_role, event_json, event_sha256) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(
        eventId, event.event_type, providerId, reviewerId, reviewerRole, eventJson, eventHash
      ),
    ]);
  } catch {
    return new Response(JSON.stringify({ detail: "Status review could not be saved; apply the append-only audit migration and retry" }), { status: 503, headers });
  }
  return new Response(JSON.stringify({ status: "VERIFIED_SERVICE_STATUS_RECORDED", provider_id: providerId, service_code: serviceCode, intake_status: intakeStatus, capacity_status: capacityStatus, reviewer_id: reviewerId, reviewer_role: reviewerRole, expires_at: expiresIso, audit_event_id: eventId, audit_sha256: eventHash }), { status: 201, headers });
}

export async function handleCommunityProvidersRequest(request, env = {}, fetcher = fetch) {
  const origin = request.headers.get("Origin") || "";
  const allowed = new Set(["https://tri-state-grant-matrix.pages.dev", "https://atphobia22.github.io"]);
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "public, max-age=60, stale-while-revalidate=60",
    "x-content-type-options": "nosniff",
    "x-icare-community-version": "1.3.0",
    "referrer-policy": "strict-origin-when-cross-origin",
  };
  if (allowed.has(origin)) { headers["access-control-allow-origin"] = origin; headers.vary = "Origin"; }
  if (request.method === "OPTIONS") {
    headers["access-control-allow-methods"] = "GET, HEAD, OPTIONS";
    headers["access-control-allow-headers"] = "Content-Type";
    return new Response(null, { status: 204, headers });
  }
  if (!["GET", "HEAD"].includes(request.method)) return new Response(JSON.stringify({ detail: "Provider directory is read-only" }), { status: 405, headers });
  let snapshot = null;
  let loadError = null;
  const params = new URL(request.url).searchParams;
  const validation = searchCommunityProviders(params, null);
  if (validation.status === 400) return new Response(JSON.stringify(validation.body), { status: 400, headers });
  try { snapshot = await loadCommunityProviderSnapshot(env, fetcher, Date.now(), params); }
  catch (error) { loadError = error?.message || "Provider snapshot unavailable"; }
  let beaconIntegration = { status: "NOT_CONFIGURED", providers: [], excluded_unresolved_geography: 0 };
  if (snapshot && env.GRANTS_DB && typeof env.GRANTS_DB.prepare === "function") {
    const zipCentroid = snapshot.zip_centroids[params.get("zip")];
    const beaconStates = zipCentroid?.state ? selectProviderShardStates(zipCentroid.state, Number(params.get("radius") || 25)) : [];
    beaconIntegration = await loadApprovedCommunityBeacons(env.GRANTS_DB, snapshot, params.get("zip"), new Date(), beaconStates);
    snapshot.providers = [...snapshot.providers, ...beaconIntegration.providers];
  }
  const result = searchCommunityProviders(params, snapshot);
  const body = result.body;
  if (result.status === 200) {
    body.community_beacon_integration = {
      status: beaconIntegration.status,
      loaded: beaconIntegration.providers.length,
      excluded_unresolved_geography: beaconIntegration.excluded_unresolved_geography,
      publication_policy: "Only two-reviewer-approved, unexpired community Beacons are joined; contact, availability and eligibility remain unverified."
    };
  }
  if (result.status === 200 && snapshot) {
    const statusSnapshot = await loadVerifiedServiceStatuses(env.GRANTS_DB, body.items, new Date());
    applyVerifiedServiceStatuses(body.items, statusSnapshot.rows, new Date());
    body.service_status_verification = { status: statusSnapshot.status, note: "Only unexpired, authenticated reviewer observations are shown. Unverified services remain UNKNOWN." };
  }
  if (result.status === 200 && snapshot && body.geography?.status === "OBSERVED") {
    const centroid = snapshot.zip_centroids[params.get("zip")];
    body.housing_service_area = await lookupHudContinuum(centroid.lat, centroid.lon, fetcher);
  }
  if (loadError && result.status === 503) body.snapshot_error = loadError;
  return new Response(request.method === "HEAD" ? null : JSON.stringify(body), { status: result.status, headers });
}


export async function handleCommunityProviderCorrectionsRequest(request, env = {}) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  };
  const origin = request.headers.get("Origin") || "";
  const allowedOrigins = new Set(["https://tri-state-grant-matrix.pages.dev", "https://atphobia22.github.io"]);
  if (allowedOrigins.has(origin)) {
    headers["access-control-allow-origin"] = origin;
    headers.vary = "Origin";
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ detail: "Correction submissions require POST" }), { status: 405, headers });
  }
  if (!allowedOrigins.has(origin)) {
    return new Response(JSON.stringify({ detail: "Origin is not permitted" }), { status: 403, headers });
  }
  if (!env.GRANTS_DB || typeof env.GRANTS_DB.prepare !== "function") {
    return new Response(JSON.stringify({ detail: "Correction intake is not configured" }), { status: 503, headers });
  }
  if (!env.COMMUNITY_CORRECTION_LIMITER || typeof env.COMMUNITY_CORRECTION_LIMITER.limit !== "function") {
    return new Response(JSON.stringify({ detail: "Correction rate limiter is not configured" }), { status: 503, headers });
  }
  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return new Response(JSON.stringify({ detail: "Content-Type must be application/json" }), { status: 415, headers });
  }
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > 4096) return new Response(JSON.stringify({ detail: "Correction payload exceeds 4 KB" }), { status: 413, headers });
  let raw = "";
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4096) {
        await reader.cancel();
        return new Response(JSON.stringify({ detail: "Correction payload exceeds 4 KB" }), { status: 413, headers });
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  }
  let body;
  try { body = JSON.parse(raw); }
  catch { return new Response(JSON.stringify({ detail: "Request body must be valid JSON" }), { status: 400, headers }); }
  const providerId = String(body.provider_id || "").trim();
  const sourceId = String(body.source_id || "").trim();
  const correctionType = String(body.correction_type || "").trim().toUpperCase();
  const description = String(body.description || "").trim();
  const evidenceUrl = String(body.evidence_url || "").trim();
  const allowedTypes = new Set(["NAME", "ADDRESS", "PHONE", "WEBSITE", "SERVICE", "CLOSED", "DUPLICATE", "OTHER"]);
  if (!/^[A-Za-z0-9:_-]{1,100}$/.test(providerId) || !/^[A-Za-z0-9:_-]{1,100}$/.test(sourceId)) {
    return new Response(JSON.stringify({ detail: "Provider and source identifiers are invalid" }), { status: 400, headers });
  }
  if (!allowedTypes.has(correctionType)) {
    return new Response(JSON.stringify({ detail: "Unsupported correction type" }), { status: 400, headers });
  }
  if (description.length < 5 || description.length > 1000 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(description)) {
    return new Response(JSON.stringify({ detail: "Description must be 5-1000 printable characters" }), { status: 400, headers });
  }
  let evidence;
  try {
    evidence = new URL(evidenceUrl);
    if (evidence.protocol !== "https:" || evidence.username || evidence.password || evidenceUrl.length > 1000) throw new Error("invalid evidence URL");
  } catch {
    return new Response(JSON.stringify({ detail: "Evidence URL must be a valid HTTPS link" }), { status: 400, headers });
  }
  const clientKey = request.headers.get("CF-Connecting-IP") || "unknown-client";
  let rate;
  try { rate = await env.COMMUNITY_CORRECTION_LIMITER.limit({ key: clientKey }); }
  catch { return new Response(JSON.stringify({ detail: "Correction rate limiter unavailable" }), { status: 503, headers }); }
  if (!rate.success) return new Response(JSON.stringify({ detail: "Too many correction submissions; try again later" }), { status: 429, headers });
  const id = crypto.randomUUID();
  try {
    await env.GRANTS_DB.prepare(
      "INSERT INTO community_provider_corrections (id, provider_id, source_id, correction_type, evidence_url, description) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(id, providerId, sourceId, correctionType, evidence.href, description).run();
  } catch {
    return new Response(JSON.stringify({ detail: "Correction could not be saved; try again later" }), { status: 503, headers });
  }
  return new Response(JSON.stringify({
    status: "PENDING_HUMAN_REVIEW",
    message: "Correction received. The public directory will change only after independent review.",
    reference: id,
  }), { status: 202, headers });
}

export function resetCommunityProviderCacheForTests() { snapshotCache.clear(); hudCocCache.clear(); }
