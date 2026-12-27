import { LOCAL_REFERRAL_LINKS } from "./community-provider-constants.mjs";

export const PROVIDER_SNAPSHOT_PATH = "data/community/providers.json.gz";
const MAX_COMPRESSED_BYTES = 12 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 48 * 1024 * 1024;
const CACHE_TTL_MS = 15 * 60 * 1000;
const snapshotCache = new Map();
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

const NETWORK_CATEGORIES = Object.freeze({
  "basic-needs": new Set(["community-action", "social-service"]),
  "housing-stability": new Set(["housing-provider", "continuum-of-care", "housing-authority"]),
  "education-digital": new Set(["library"]),
  "employment-restoration": new Set(["workforce-provider", "reentry-provider"]),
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
    phone: provider.phone || null,
    website: provider.website && /^https:\/\//i.test(provider.website) ? provider.website : null,
    lat: validCoordinate(lat, -90, 90) ? lat : null,
    lon: validCoordinate(lon, -180, 180) ? lon : null,
    geocode_precision: provider.geocode_precision || "UNAVAILABLE",
    source_id: provider.source_id,
    source_url: url.href,
    source_as_of: provider.source_as_of || null,
    services: Array.isArray(provider.services) ? provider.services : [],
    verification_status: "SOURCE_DATASET_MATCH",
    contact_status: "NOT_INDEPENDENTLY_CONFIRMED",
    availability_status: "UNKNOWN",
    eligibility_status: "NOT_ASSESSED",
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
  const limit = params.has("limit") ? Number(params.get("limit")) : 50;
  const offset = params.has("offset") ? Number(params.get("offset")) : 0;
  if (!/^\d{5}$/.test(zip)) return { status: 400, body: { detail: "ZIP must contain exactly five digits" } };
  if (!Number.isFinite(radius) || ![5, 10, 25, 50, 100].includes(radius)) return { status: 400, body: { detail: "Radius must be 5, 10, 25, 50 or 100 miles" } };
  if (q.length > 120) return { status: 400, body: { detail: "Search query exceeds 120 characters" } };
  if (network && !NETWORK_CATEGORIES[network]) return { status: 400, body: { detail: "Unknown service network" } };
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
  const providers = [];
  for (const raw of snapshot.providers) {
    const provider = normalizeProvider(raw);
    if (!provider) continue;
    if (network && !NETWORK_CATEGORIES[network].has(provider.category)) continue;
    if (q && !(provider.name + " " + (provider.city || "") + " " + (provider.county || "") + " " + provider.services.join(" ")).toLowerCase().includes(q)) continue;
    let distance = null;
    if (hasCentroid && provider.lat !== null && provider.lon !== null) distance = haversineMiles(centroid.lat, centroid.lon, provider.lat, provider.lon);
    else if (provider.zip === zip) distance = 0;
    const countyMatch = Boolean(centroid?.county && provider.service_counties.includes(centroid.county));
    if ((distance !== null && distance <= radius) || countyMatch) providers.push({ ...provider, distance_miles: hasCentroid && distance !== null ? Math.round(distance * 10) / 10 : null, match_type: countyMatch ? "COUNTY_SERVICE_AREA" : (provider.zip === zip ? "EXACT_ZIP" : "RADIUS") });
  }
  providers.sort((a, b) => a.distance_miles - b.distance_miles || a.name.localeCompare(b.name));
  return { status: 200, body: {
    schema: "icare.community_providers.v1",
    status: "OBSERVED",
    generated_at: snapshot.generated_at || null,
    source_freshness: snapshot.sources || {},
    filters: { zip, radius, network: network || null, q: q || null },
    geography: { status: hasCentroid ? "OBSERVED" : (providers.length ? "PARTIAL" : "UNAVAILABLE"), method: "CENSUS_ZCTA_CENTROID", state: centroid?.state || null, county: centroid?.county || null, county_fips: centroid?.county_fips || null, precision: centroid?.precision || "EXACT_ZIP_MATCH_ONLY", note: hasCentroid ? "ZIP Code Tabulation Areas approximate USPS ZIP geography; distances are straight-line estimates, not driving directions." : "No Census ZCTA centroid exists for this ZIP; only exact ZIP matches are returned and no distance is inferred." },
    total: providers.length, limit, offset,
    items: providers.slice(offset, offset + limit),
    local_referral_links: LOCAL_REFERRAL_LINKS,
    provider_availability_verified: false,
    eligibility_verified: false,
    notice: "Source-dataset match confirms inclusion in the cited public dataset only. Contact details and current services have not been independently confirmed. Availability and eligibility are unknown; call before travelling.",
  } };
}

export async function loadCommunityProviderSnapshot(env = {}, fetcher = fetch, now = Date.now()) {
  const base = String(env.PUBLIC_SITE_URL || "https://tri-state-grant-matrix.pages.dev/").replace(/\/?$/, "/");
  const url = new URL(PROVIDER_SNAPSHOT_PATH, base).href;
  const cached = snapshotCache.get(url);
  if (cached && now - cached.at < CACHE_TTL_MS) return cached.data;
  const response = await fetcher(url, { headers: { Accept: "application/gzip" } });
  if (!response.ok) throw new Error("Provider snapshot unavailable (HTTP " + response.status + ")");
  const compressed = await response.arrayBuffer();
  if (compressed.byteLength > MAX_COMPRESSED_BYTES) throw new Error("Provider snapshot exceeds compressed byte limit");
  if (typeof DecompressionStream !== "function") throw new Error("Gzip decompression is unavailable in this runtime");
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
  const bytes = await new Response(stream).arrayBuffer();
  if (bytes.byteLength > MAX_UNCOMPRESSED_BYTES) throw new Error("Provider snapshot exceeds uncompressed byte limit");
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (data.schema !== "icare.community_providers.v1" || !Array.isArray(data.providers) || !data.zip_centroids) {
    throw new Error("Provider snapshot schema validation failed");
  }
  snapshotCache.set(url, { at: now, data });
  return data;
}

export async function handleCommunityProvidersRequest(request, env = {}, fetcher = fetch) {
  const origin = request.headers.get("Origin") || "";
  const allowed = new Set(["https://tri-state-grant-matrix.pages.dev", "https://atphobia22.github.io"]);
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "public, max-age=300, stale-while-revalidate=900",
    "x-content-type-options": "nosniff",
    "x-icare-community-version": "1.1.0",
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
  try { snapshot = await loadCommunityProviderSnapshot(env, fetcher); }
  catch (error) { loadError = error?.message || "Provider snapshot unavailable"; }
  const params = new URL(request.url).searchParams;
  const result = searchCommunityProviders(params, snapshot);
  const body = result.body;
  if (result.status === 200 && snapshot && body.geography?.status === "OBSERVED") {
    const centroid = snapshot.zip_centroids[params.get("zip")];
    body.housing_service_area = await lookupHudContinuum(centroid.lat, centroid.lon, fetcher);
  }
  if (loadError && result.status === 503) body.snapshot_error = loadError;
  return new Response(request.method === "HEAD" ? null : JSON.stringify(body), { status: result.status, headers });
}

export function resetCommunityProviderCacheForTests() { snapshotCache.clear(); hudCocCache.clear(); }
