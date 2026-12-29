import test from "node:test";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { searchCommunityProviders, haversineMiles, lookupHudContinuum, resetCommunityProviderCacheForTests, handleCommunityProviderCorrectionsRequest, handleCommunityProviderStatusReviewRequest, applyVerifiedServiceStatuses, selectProviderShardStates, loadCommunityProviderSnapshot } from "../src/community-providers.mjs";

const snapshot = {
  schema: "icare.community_providers.v1",
  generated_at: "2026-12-27T00:00:00.000Z",
  sources: { imls_pls: { status: "OBSERVED", as_of: "FY2024" }, hrsa_health_centers: { status: "OBSERVED", as_of: "2026-09-02" } },
  zip_centroids: { "47620": { lat: 37.932, lon: -87.895, state: "IN", precision: "CENSUS_ZCTA_CENTROID", county: "Warrick County", county_fips: "18163", county_candidates: [{ state: "IN", county: "Warrick County", county_fips: "18163", land_overlap_ratio: 0.714286 }, { state: "IN", county: "Posey County", county_fips: "18129", land_overlap_ratio: 0.285714 }] } },
  providers: [
    { id: "imls:IN001", name: "Posey County Public Library", category: "library", state: "IN", zip: "47620", lat: 37.932, lon: -87.895, address: "100 Main St", city: "Mount Vernon", phone: "8125550100", source_url: "https://www.imls.gov/", source_id: "imls-pls-fy2024", verification_status: "SOURCE_DATASET_MATCH", contact_status: "NOT_INDEPENDENTLY_CONFIRMED", availability_status: "UNKNOWN", services: ["library-access", "digital-access"] },
    { id: "hrsa:IN002", name: "Community Health Center", category: "health-center", state: "IN", zip: "47620", lat: 38.0, lon: -87.9, address: "200 Oak St", city: "Mount Vernon", phone: "8125550101", source_url: "https://data.hrsa.gov/", source_id: "hrsa-health-centers", verification_status: "SOURCE_DATASET_MATCH", contact_status: "NOT_INDEPENDENTLY_CONFIRMED", availability_status: "UNKNOWN", services: ["primary-care"] },
    { id: "imls:IL001", name: "Far Library", category: "library", state: "IL", zip: "62901", lat: 37.0, lon: -89.0, address: "1 Far Rd", city: "Far City", phone: "", source_url: "https://www.imls.gov/", source_id: "imls-pls-fy2024", verification_status: "SOURCE_DATASET_MATCH", contact_status: "NOT_INDEPENDENTLY_CONFIRMED", availability_status: "UNKNOWN", services: ["library-access"] }
  ]
};

test("ZIP search returns nearby providers ordered by distance and service category", () => {
  const result = searchCommunityProviders(new URLSearchParams("zip=47620&radius=25"), snapshot);
  assert.equal(result.status, 200);
  assert.equal(result.body.total, 2);
  assert.equal(result.body.items[0].id, "imls:IN001");
  assert.equal(result.body.filters.zip, "47620");
  assert.equal(result.body.items[0].availability_status, "UNKNOWN");
  assert.equal(result.body.provider_availability_verified, false);
});

test("ZIP county-service matching checks every Census county overlap, not only the largest county", () => {
  const copy = {
    ...snapshot,
    providers: [...snapshot.providers, {
      id: "caa:posey", name: "Posey County Community Action", category: "community-action",
      state: "IN", zip: null, lat: null, lon: null, service_counties: ["Posey County"],
      source_url: "https://example.gov/", source_id: "test-caa", services: ["community-action"]
    }]
  };
  const result = searchCommunityProviders(new URLSearchParams("zip=47620&network=basic-needs"), copy);
  const provider = result.body.items.find((item) => item.id === "caa:posey");
  assert.ok(provider);
  assert.equal(provider.match_type, "COUNTY_SERVICE_AREA");
  assert.equal(provider.distance_miles, null);
  assert.deepEqual(result.body.geography.county_candidates.map((item) => item.county), ["Warrick County", "Posey County"]);
});

test("provider directory never promotes a partnership without signed and reviewed evidence", () => {
  const forged = {
    ...snapshot,
    providers: [
      { ...snapshot.providers[0], partner_state: "PARTNERED" },
      { ...snapshot.providers[1], partner_state: "PARTNERED", partnership_verified: true }
    ]
  };
  const result = searchCommunityProviders(new URLSearchParams("zip=47620"), forged);
  assert.equal(result.status, 200);
  assert.ok(result.body.items.every((item) => item.partner_state === "NOT_PARTNERED"));

  const verified = {
    ...snapshot,
    providers: [{
      ...snapshot.providers[0],
      partner_state: "PARTNERED",
      partnership_verified: true,
      partnership_agreement_id: "agreement-verified-001",
      partnership_verified_at: "2026-12-28T12:00:00.000Z",
      partnership_verified_by: "authorized-reviewer"
    }]
  };
  const verifiedResult = searchCommunityProviders(new URLSearchParams("zip=47620"), verified);
  assert.equal(verifiedResult.body.items[0].partner_state, "PARTNERED");
  assert.equal(verifiedResult.body.items[0].partnership_verified_by, "AUTHORIZED_REVIEWER");
  assert.equal(verifiedResult.body.items[0].partnership_verified_at, "2026-12-28T12:00:00.000Z");
});

test("service network filters map to provider service categories", () => {
  const result = searchCommunityProviders(new URLSearchParams("zip=47620&network=health-family"), snapshot);
  assert.equal(result.status, 200);
  assert.equal(result.body.total, 1);
  assert.equal(result.body.items[0].category, "health-center");
});

test("service-specific ZIP search returns only providers listing the requested service", () => {
  const result = searchCommunityProviders(new URLSearchParams("zip=47620&service=primary-care"), snapshot);
  assert.equal(result.status, 200);
  assert.equal(result.body.total, 1);
  assert.equal(result.body.items[0].id, "hrsa:IN002");
  assert.equal(result.body.filters.service, "primary-care");
});

test("unknown service filters are rejected instead of silently broadening the search", () => {
  const result = searchCommunityProviders(new URLSearchParams("zip=47620&service=unregistered-service"), snapshot);
  assert.equal(result.status, 400);
});

test("selected state must agree with the ZIP geography and constrains provider results", () => {
  const matching = searchCommunityProviders(new URLSearchParams("zip=47620&state=IN"), snapshot);
  assert.equal(matching.status, 200);
  assert.equal(matching.body.total, 2);
  assert.equal(matching.body.filters.state, "IN");
  const mismatch = searchCommunityProviders(new URLSearchParams("zip=47620&state=IL"), snapshot);
  assert.equal(mismatch.status, 400);
});

test("malformed state filters are rejected", () => {
  assert.equal(searchCommunityProviders(new URLSearchParams("zip=47620&state=Indiana"), snapshot).status, 400);
});

test("statewide Community Action association is included as a non-local referral fallback", () => {
  const copy = { ...snapshot, providers: [...snapshot.providers, {
    id: "ncap-state-association:IN", name: "Indiana Community Action Association",
    category: "community-action-state-association", state: "IN", service_states: ["IN"],
    source_url: "https://communityactionpartnership.com/wp-content/uploads/2026/11/State-Associations-Listing_112426.pdf",
    website: "https://www.incap.org", phone: "317-638-7947",
    services: ["community-action-network-referral", "csbg-state-office-referral"]
  }] };
  const result = searchCommunityProviders(new URLSearchParams("zip=47620&network=basic-needs"), copy);
  const association = result.body.items.find(item => item.id === "ncap-state-association:IN");
  assert.ok(association);
  assert.equal(association.match_type, "STATEWIDE_REFERRAL");
  assert.equal(association.availability_status, "UNKNOWN");
  assert.match(association.service_delivery.referral_instructions, /statewide Community Action association/i);
});

test("provider search publishes normalized national counts and source freshness", () => {
  const result = searchCommunityProviders(new URLSearchParams("zip=47620"), snapshot);
  assert.equal(result.body.schema, "icare.community_providers.v1");
  assert.deepEqual(Object.keys(result.body.dataset_counts).sort(), ["counties", "jurisdictions", "providers", "providers_loaded", "sources", "state_csbg_contacts", "zip_geographies"]);
  assert.equal(result.body.dataset_counts.providers, snapshot.providers.length);
  assert.equal(result.body.dataset_counts.providers_loaded, snapshot.providers.length);
  assert.ok(result.body.dataset_counts.jurisdictions >= 1);
  assert.equal(result.body.dataset_counts.counties, new Set(Object.values(snapshot.zip_centroids).flatMap(item => (item.county_candidates || [{ county_fips: item.county_fips }]).map(candidate => String(candidate.county_fips || ""))).filter(value => /^\d{5}$/.test(value))).size);
  for (const source of Object.values(result.body.source_freshness)) {
    assert.equal(typeof source.status, "string");
    assert.ok(Object.hasOwn(source, "as_of"));
    assert.ok(Number.isInteger(source.records));
  }
});

test("invalid ZIP, radius and query are rejected", () => {
  assert.equal(searchCommunityProviders(new URLSearchParams("zip=123"), snapshot).status, 400);
  assert.equal(searchCommunityProviders(new URLSearchParams("zip=47620&radius=999"), snapshot).status, 400);
  assert.equal(searchCommunityProviders(new URLSearchParams("zip=47620&q=" + "x".repeat(121)), snapshot).status, 400);
});

test("unknown ZIP returns referral pathways and an explicit unavailable geocode", () => {
  const result = searchCommunityProviders(new URLSearchParams("zip=99999"), snapshot);
  assert.equal(result.status, 200);
  assert.equal(result.body.total, 0);
  assert.equal(result.body.geography.status, "UNAVAILABLE");
  assert.ok(result.body.local_referral_links.some((x) => x.id === "211"));
});

test("all-results ZIP lookup preserves both source classes when no network filter is selected", () => {
  const result = searchCommunityProviders(new URLSearchParams("zip=47620"), snapshot);
  assert.deepEqual(new Set(result.body.items.map((x) => x.category)), new Set(["library", "health-center"]));
});

test("source records never become independently verified or available by inference", () => {
  const result = searchCommunityProviders(new URLSearchParams("zip=47620"), snapshot);
  assert.ok(result.body.items.every((x) => x.verification_status === "SOURCE_DATASET_MATCH"));
  assert.ok(result.body.items.every((x) => x.contact_status === "NOT_INDEPENDENTLY_CONFIRMED"));
  assert.ok(result.body.items.every((x) => x.availability_status === "UNKNOWN"));
  assert.ok(result.body.items.every((x) => x.eligibility_status === "NOT_ASSESSED"));
});

test("ZIP without a Census centroid still returns exact ZIP provider matches without invented distance", () => {
  const copy = { ...snapshot, zip_centroids: {} };
  const result = searchCommunityProviders(new URLSearchParams("zip=47620"), copy);
  assert.equal(result.body.geography.status, "PARTIAL");
  assert.equal(result.body.total, 2);
  assert.equal(result.body.items[0].distance_miles, null);
});

test("HUD geography lookup returns the official CoC polygon match for a ZIP centroid", async () => {
  resetCommunityProviderCacheForTests();
  let requested = "";
  const result = await lookupHudContinuum(37.932, -87.895, async (url) => {
    requested = url;
    return new Response(JSON.stringify({ features: [{ attributes: { COCNUM: "IN-502", COCNAME: "Indiana Balance of State", ST_1: "IN", STATE_NAME: "Indiana", Geo_Type: "Balance of State" } }] }), { status: 200 });
  });
  assert.equal(result.status, "OBSERVED");
  assert.equal(result.coc_number, "IN-502");
  assert.equal(result.as_of, "FY2024");
  assert.match(requested, /geometryType=esriGeometryPoint/);
  assert.match(requested, /returnGeometry=false/);
});

test("HUD geography service failures remain unavailable rather than inventing a CoC", async () => {
  resetCommunityProviderCacheForTests();
  const result = await lookupHudContinuum(37.932, -87.895, async () => new Response("unavailable", { status: 503 }));
  assert.equal(result.status, "UNAVAILABLE");
  assert.equal(result.coc_number, undefined);
});

test("county service-area providers are returned even when the office is outside the selected radius", () => {
  const copy = { ...snapshot, providers: [...snapshot.providers, {
    id: "caa:IN:POSEY", name: "Posey County Community Action", category: "community-action",
    state: "IN", zip: "47591", lat: 37.9, lon: -87.1, address: "111 Main St", city: "Posey",
    county: "Posey County", service_counties: ["Posey County"], phone: "8125550111",
    source_url: "https://www.incap.org/energy-assistance/", source_id: "incaa-indiana-eap-directory",
    services: ["community-action", "energy-assistance-referral"]
  }]};
  copy.zip_centroids["47620"].county = "Posey County";
  const result = searchCommunityProviders(new URLSearchParams("zip=47620&radius=5&network=basic-needs"), copy);
  assert.equal(result.body.total, 1);
  assert.equal(result.body.items[0].match_type, "COUNTY_SERVICE_AREA");
});

test("housing-stability filter returns HUD public housing authorities", () => {
  const copy = { ...snapshot, providers: [...snapshot.providers, {
    id: "hud-pha:IN001", name: "Local Public Housing Authority", category: "housing-authority",
    state: "IN", zip: "47620", lat: 37.932, lon: -87.895, address: "10 Housing Way",
    city: "Mount Vernon", county: "Posey County", phone: "8125550102",
    source_url: "https://www.hud.gov/contactus/public-housing-contacts/",
    source_id: "hud-public-housing-authorities", services: ["public-housing-referral"]
  }]};
  const result = searchCommunityProviders(new URLSearchParams("zip=47620&network=housing-stability"), copy);
  assert.equal(result.body.total, 1);
  assert.equal(result.body.items[0].category, "housing-authority");
});

test("verified service status applies only to its named offering and expires to unknown", () => {
  const items = [{
    id: "acf-csbg:IN",
    availability_status: "UNKNOWN",
    service_delivery: {
      offerings: [{ code: "csbg-state-office-referral" }, { code: "community-action-network-referral" }],
      availability: { status: "UNKNOWN" }
    }
  }];
  const now = new Date("2026-12-27T12:00:00.000Z");
  const rows = [{
    provider_id: "acf-csbg:IN", service_code: "csbg-state-office-referral",
    intake_status: "OPEN", capacity_status: "LIMITED", verification_method: "DIRECT_PROVIDER_CONTACT",
    evidence_url: "https://www.in.gov/ihcda/", evidence_summary: "State office confirmed current routing contact.",
    verified_at: "2026-12-27T10:00:00.000Z", expires_at: "2027-01-10T10:00:00.000Z"
  }];
  applyVerifiedServiceStatuses(items, rows, now);
  assert.equal(items[0].availability_status, "PARTIALLY_VERIFIED");
  assert.equal(items[0].service_delivery.offerings[0].availability.status, "OPEN");
  assert.equal(items[0].service_delivery.offerings[1].availability.status, "UNKNOWN");
  assert.equal(items[0].service_delivery.availability.status, "PARTIALLY_VERIFIED");
  applyVerifiedServiceStatuses(items, rows, new Date("2027-01-11T10:00:00.000Z"));
  assert.equal(items[0].service_delivery.offerings[0].availability.status, "UNKNOWN");
  assert.equal(items[0].availability_status, "UNKNOWN");
});

test("status review endpoint requires a server token and persists a bounded verified observation", async () => {
  const inserts = [];
  const token = "test-review-token-with-at-least-32-characters";
  const env = {
    COMMUNITY_STATUS_REVIEW_TOKEN: token, COMMUNITY_STATUS_REVIEWER_ID: "verified-reviewer-01",
    COMMUNITY_STATUS_REVIEW_ROLE: "service_verifier",
    GRANTS_DB: {
      prepare(sql) { return { bind(...args) { return { sql, args }; } }; },
      async batch(statements) { inserts.push(...statements); return statements.map(() => ({ success: true })); }
    }
  };
  const verifiedAt = new Date(Date.now() - 60_000);
  const expiresAt = new Date(Date.now() + 7 * 86400000);
  const body = {
    provider_id: "acf-csbg:IN", service_code: "csbg-state-office-referral",
    intake_status: "OPEN", capacity_status: "LIMITED", verification_method: "DIRECT_PROVIDER_CONTACT",
    evidence_url: "https://www.in.gov/ihcda/", evidence_summary: "State office confirmed the current routing contact.",
    verified_at: verifiedAt.toISOString(), expires_at: expiresAt.toISOString(), reviewer_id: "forged-client-reviewer"
  };
  const unauthorized = await handleCommunityProviderStatusReviewRequest(new Request("https://api.example/api/community/providers/status-review", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer wrong-token" }, body: JSON.stringify(body)
  }), env);
  assert.equal(unauthorized.status, 401);
  const request = new Request("https://api.example/api/community/providers/status-review", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body)
  });
  const response = await handleCommunityProviderStatusReviewRequest(request, env);
  const result = await response.json();
  assert.equal(response.status, 201);
  assert.equal(result.status, "VERIFIED_SERVICE_STATUS_RECORDED");
  assert.equal(inserts.length, 2);
  assert.match(inserts[0].sql, /INSERT INTO community_provider_service_status/);
  assert.equal(inserts[0].args[1], "acf-csbg:IN");
  assert.equal(inserts[0].args[10], "verified-reviewer-01");
  assert.equal(inserts[0].args[11], "service_verifier");
  assert.match(inserts[1].sql, /INSERT INTO community_provider_review_events/);
  assert.equal(inserts[1].args[3], "verified-reviewer-01");
  assert.equal(result.reviewer_id, "verified-reviewer-01");
  assert.equal(result.reviewer_role, "service_verifier");
  assert.match(result.audit_sha256, /^[a-f0-9]{64}$/);
});

test("status review endpoint rejects browser origins, expired evidence and insecure evidence URLs", async () => {
  const token = "test-review-token-with-at-least-32-characters";
  const env = { COMMUNITY_STATUS_REVIEW_TOKEN: token, COMMUNITY_STATUS_REVIEWER_ID: "reviewer-01", COMMUNITY_STATUS_REVIEW_ROLE: "service_verifier", GRANTS_DB: { prepare() { throw new Error("must not write"); }, batch() { throw new Error("must not write"); } } };
  const verifiedAt = new Date(Date.now() - 60_000);
  const expiresAt = new Date(Date.now() + 86400000);
  const body = {
    provider_id: "acf-csbg:IN", service_code: "csbg-state-office-referral",
    intake_status: "OPEN", capacity_status: "UNKNOWN", verification_method: "DIRECT_PROVIDER_CONTACT",
    evidence_url: "https://www.in.gov/ihcda/", verified_at: verifiedAt.toISOString(),
    expires_at: expiresAt.toISOString(), reviewer_id: "review-team-01"
  };
  const origin = await handleCommunityProviderStatusReviewRequest(new Request("https://api.example/status", {
    method: "POST", headers: { Origin: "https://tri-state-grant-matrix.pages.dev", "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body)
  }), env);
  assert.equal(origin.status, 403);
  const badUrl = await handleCommunityProviderStatusReviewRequest(new Request("https://api.example/status", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ ...body, evidence_url: "http://example.com" })
  }), env);
  assert.equal(badUrl.status, 400);
});

test("provider correction intake persists a minimal record for human review", async () => {
  const inserts = [];
  const env = {
    GRANTS_DB: { prepare(sql) { return { bind(...args) { return { async run() { inserts.push({ sql, args }); } }; } }; } },
    COMMUNITY_CORRECTION_LIMITER: { async limit() { return { success: true }; } }
  };
  const request = new Request("https://api.example/api/community/providers/corrections", {
    method: "POST",
    headers: { Origin: "https://tri-state-grant-matrix.pages.dev", "Content-Type": "application/json" },
    body: JSON.stringify({
      provider_id: "hud-pha:IN001", source_id: "hud-public-housing-authorities",
      correction_type: "PHONE", evidence_url: "https://www.hud.gov/contactus/public-housing-contacts/",
      description: "The published phone number is no longer in service."
    })
  });
  const response = await handleCommunityProviderCorrectionsRequest(request, env);
  const body = await response.json();
  assert.equal(response.status, 202);
  assert.equal(body.status, "PENDING_HUMAN_REVIEW");
  assert.equal(inserts.length, 1);
  assert.match(inserts[0].sql, /INSERT INTO community_provider_corrections/);
  assert.equal(inserts[0].args[1], "hud-pha:IN001");
});

test("provider correction intake rejects insecure evidence URLs and rate-limited submissions", async () => {
  const env = {
    GRANTS_DB: { prepare() { throw new Error("must not write"); } },
    COMMUNITY_CORRECTION_LIMITER: { async limit() { return { success: false }; } }
  };
  const request = new Request("https://api.example/api/community/providers/corrections", {
    method: "POST",
    headers: { Origin: "https://tri-state-grant-matrix.pages.dev", "Content-Type": "application/json" },
    body: JSON.stringify({
      provider_id: "x:1", source_id: "x", correction_type: "OTHER",
      evidence_url: "http://example.com", description: "This evidence URL is insecure."
    })
  });
  const invalid = await handleCommunityProviderCorrectionsRequest(request, env);
  assert.equal(invalid.status, 400);
  const limitedRequest = new Request("https://api.example/api/community/providers/corrections", {
    method: "POST",
    headers: { Origin: "https://tri-state-grant-matrix.pages.dev", "Content-Type": "application/json" },
    body: JSON.stringify({
      provider_id: "x:1", source_id: "x", correction_type: "OTHER",
      evidence_url: "https://example.com", description: "This listing is incorrect."
    })
  });
  const limited = await handleCommunityProviderCorrectionsRequest(limitedRequest, env);
  assert.equal(limited.status, 429);
});

test("provider correction intake rejects untrusted origins and missing infrastructure", async () => {
  const payload = JSON.stringify({ provider_id: "x:1", source_id: "x", correction_type: "OTHER", evidence_url: "https://example.com", description: "This listing is incorrect." });
  const originRequest = new Request("https://api.example/api/community/providers/corrections", { method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, body: payload });
  assert.equal((await handleCommunityProviderCorrectionsRequest(originRequest, {})).status, 403);
  const noDatabase = new Request("https://api.example/api/community/providers/corrections", { method: "POST", headers: { Origin: "https://tri-state-grant-matrix.pages.dev", "Content-Type": "application/json" }, body: payload });
  assert.equal((await handleCommunityProviderCorrectionsRequest(noDatabase, { COMMUNITY_CORRECTION_LIMITER: { async limit() { return { success: true }; } } })).status, 503);
});


test("provider result includes source-backed service offerings, contact channels and an explicit live-availability state", () => {
  const copy = { ...snapshot, providers: [...snapshot.providers, {
    id: "acf-csbg:IN", name: "Indiana CSBG State Program Office",
    category: "community-action-state-office", state: "IN", service_states: ["IN"],
    phone: "317-234-7143", email: "csbg@ihcda.in.gov",
    website: "https://www.in.gov/ihcda/", source_url: "https://acf.gov/ocs/data/map/csbg-map-state-and-territory-grantee-contact-information",
    source_id: "acf-csbg-state-territory-contacts",
    services: ["csbg-state-office-referral", "community-action-network-referral"],
    referral_instructions: "Ask which eligible local agency serves your county."
  }]};
  const result = searchCommunityProviders(new URLSearchParams("zip=47620&network=basic-needs"), copy);
  const office = result.body.items.find((item) => item.id === "acf-csbg:IN");
  assert.ok(office);
  assert.equal(office.service_delivery.contact.phone, "317-234-7143");
  assert.equal(office.service_delivery.contact.email, "csbg@ihcda.in.gov");
  assert.equal(office.service_delivery.availability.status, "UNKNOWN");
  assert.equal(office.service_delivery.availability.last_verified_at, null);
  assert.equal(office.service_delivery.eligibility.status, "NOT_ASSESSED");
  assert.equal(office.service_delivery.offerings[0].label, "State or territory CSBG program routing");
  assert.equal(office.service_delivery.referral_instructions, "Ask which eligible local agency serves your county.");
});
test("statewide CSBG office referral is returned for a ZIP in its state", () => {
  const copy = { ...snapshot, providers: [...snapshot.providers, {
    id: "nascsp-csbg:IN", name: "Indiana CSBG State Contact", category: "community-action-state-office",
    state: "IN", service_states: ["IN"], zip: null, lat: null, lon: null,
    source_url: "https://nascsp.org/state-contacts/indiana/", source_id: "nascsp-state-csbg-contacts",
    services: ["csbg-state-office-referral"]
  }]};
  const result = searchCommunityProviders(new URLSearchParams("zip=47620&network=basic-needs"), copy);
  assert.ok(result.body.items.some((x) => x.id === "nascsp-csbg:IN" && x.match_type === "STATEWIDE_REFERRAL"));
});

test("provider shard selection includes neighboring states and expands for 100-mile searches", () => {
  const local = selectProviderShardStates("IN", 25);
  assert.ok(local.includes("IN"));
  assert.ok(local.includes("IL"));
  assert.ok(local.includes("MI"));
  const wide = selectProviderShardStates("IN", 100);
  assert.ok(wide.length > local.length);
  assert.ok(wide.includes("WI"));
});

test("ZIP provider snapshot loader fetches centroid index and only available adjacent state shards", async () => {
  resetCommunityProviderCacheForTests();
  const manifest = {
    schema: "icare.community_providers.v1",
    generated_at: "2026-12-27T00:00:00.000Z",
    sources: {},
    zip_centroids_artifact: "data/community/zip-centroids.json.gz",
    provider_shards: {
      IN: "data/community/providers-by-state/IN.json.gz",
      IL: "data/community/providers-by-state/IL.json.gz",
      CA: "data/community/providers-by-state/CA.json.gz"
    }
  };
  const zipData = { schema: "icare.community_zip_centroids.v1", zip_centroids: { "47620": { lat: 37.932, lon: -87.895, state: "IN", county: "Posey County", precision: "CENSUS_ZCTA_CENTROID" } } };
  const shard = (state, id) => ({ schema: "icare.community_provider_shard.v1", state, providers: [{ id, name: state + " provider", category: "library", state, zip: "47620", lat: 37.932, lon: -87.895, source_url: "https://example.gov/", source_id: "test", services: [] }] });
  const files = new Map([
    ["https://site.example/data/community/providers-manifest.json", new Response(JSON.stringify(manifest))],
    ["https://site.example/data/community/zip-centroids.json.gz", new Response(gzipSync(Buffer.from(JSON.stringify(zipData))))],
    ["https://site.example/data/community/providers-by-state/IN.json.gz", new Response(gzipSync(Buffer.from(JSON.stringify(shard("IN", "in:1")))))],
    ["https://site.example/data/community/providers-by-state/IL.json.gz", new Response(gzipSync(Buffer.from(JSON.stringify(shard("IL", "il:1")))))]
  ]);
  const fetched = [];
  const fetcher = async (url) => {
    fetched.push(url);
    return files.get(url) || new Response("not found", { status: 404 });
  };
  const snapshot = await loadCommunityProviderSnapshot({ PUBLIC_SITE_URL: "https://site.example/" }, fetcher, Date.now(), new URLSearchParams("zip=47620&radius=25"));
  assert.deepEqual(snapshot.providers.map((x) => x.id).sort(), ["il:1", "in:1"]);
  assert.ok(fetched.some((url) => url.endsWith("IN.json.gz")));
  assert.ok(fetched.some((url) => url.endsWith("IL.json.gz")));
  assert.equal(fetched.some((url) => url.endsWith("CA.json.gz")), false);
});

test("distance calculation uses great-circle distance in miles", () => {
  assert.ok(Math.abs(haversineMiles(0, 0, 0, 1) - 69.093) < 0.2);
});


test("national provider count comes from the manifest, not only ZIP-selected shards", () => {
  const copy = {
    ...snapshot,
    counts: { providers: 43358, states_covered: 56, zip_centroids: 33791, state_csbg_contacts: 56 }
  };
  const result = searchCommunityProviders(new URLSearchParams("zip=47620"), copy);
  assert.equal(result.status, 200);
  assert.equal(result.body.dataset_counts.providers, 43358);
  assert.equal(result.body.dataset_counts.providers_loaded, snapshot.providers.length);
  assert.equal(result.body.dataset_counts.state_csbg_contacts, 56);
  assert.equal(result.body.dataset_counts.jurisdictions, 56);
  assert.equal(result.body.dataset_counts.zip_geographies, 33791);
});
