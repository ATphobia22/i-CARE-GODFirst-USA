import test from "node:test";
import assert from "node:assert/strict";
import { COMMUNITY_NETWORKS, COMMUNITY_RESOURCES, searchCommunityResources, handleCommunityRequest, COMMUNITY_VERSION } from "../src/community.mjs";

test("community catalog has five connected networks and unique HTTPS references", () => {
  assert.equal(COMMUNITY_NETWORKS.length, 5);
  assert.equal(new Set(COMMUNITY_NETWORKS.map((x) => x.id)).size, 5);
  assert.ok(COMMUNITY_RESOURCES.length >= 20);
  assert.equal(new Set(COMMUNITY_RESOURCES.map((x) => x.id)).size, COMMUNITY_RESOURCES.length);
  for (const item of COMMUNITY_RESOURCES) {
    assert.ok(COMMUNITY_NETWORKS.some((n) => n.id === item.network));
    assert.equal(new URL(item.url).protocol, "https:");
    assert.equal(item.eligibility_status, "NOT_ASSESSED");
    assert.equal(item.last_verified_at, null);
  }
});

test("resource search filters by service network and text without asserting eligibility", () => {
  const result = searchCommunityResources(new URLSearchParams("network=housing-stability&q=HUD"));
  assert.equal(result.status, 200);
  assert.ok(result.body.total >= 2);
  assert.ok(result.body.items.every((x) => x.network === "housing-stability"));
  assert.ok(result.body.items.every((x) => x.eligibility_status === "NOT_ASSESSED"));
  assert.equal(result.body.eligibility_verified, false);
});

test("ZIP and state context returns referral entry points, not invented local providers", () => {
  const result = searchCommunityResources(new URLSearchParams("zip=47620&state=IN"));
  assert.equal(result.status, 200);
  assert.equal(result.body.filters.zip, "47620");
  assert.equal(result.body.state_context.name, "Indiana");
  assert.equal(result.body.local_provider_records, "NOT_YET_PUBLISHED");
  assert.ok(result.body.local_referral_links.some((x) => x.id === "211"));
});

test("behavioral health, workforce and reentry pathways are represented", () => {
  const all = searchCommunityResources(new URLSearchParams());
  const ids = new Set(all.body.items.map((x) => x.id));
  assert.ok(ids.has("samhsa-find-treatment"));
  assert.ok(ids.has("careeronestop"));
  assert.ok(ids.has("bja-reentry"));
  assert.ok(all.body.items.every((x) => x.eligibility_status === "NOT_ASSESSED"));
  assert.ok(all.body.items.every((x) => x.verification_status === "REFERENCE_ONLY"));
});

test("state-scoped resource records appear only for their state", () => {
  const indiana = searchCommunityResources(new URLSearchParams("state=IN&network=basic-needs"));
  assert.ok(indiana.body.items.some((x) => x.id === "indiana-csbg"));
  assert.ok(indiana.body.local_referral_links.some((x) => x.id === "indiana-csbg"));
  const ohio = searchCommunityResources(new URLSearchParams("state=OH&network=basic-needs"));
  assert.equal(ohio.body.items.some((x) => x.id === "indiana-csbg"), false);
  assert.equal(ohio.body.local_referral_links.some((x) => x.id === "indiana-csbg"), false);
});

test("invalid ZIP, state, network and pagination are rejected", () => {
  assert.equal(searchCommunityResources(new URLSearchParams("zip=123")).status, 400);
  assert.equal(searchCommunityResources(new URLSearchParams("state=ZZ")).status, 400);
  assert.equal(searchCommunityResources(new URLSearchParams("network=not-real")).status, 400);
  assert.equal(searchCommunityResources(new URLSearchParams("limit=101")).status, 400);
  assert.equal(searchCommunityResources(new URLSearchParams("q=" + "x".repeat(121))).status, 400);
});

test("resource endpoint is read-only and supports API aliases", async () => {
  const good = await handleCommunityRequest(new Request("https://worker.test/api/community/resources?network=basic-needs"));
  assert.equal(good.status, 200);
  assert.equal(good.headers.get("x-icare-community-version"), COMMUNITY_VERSION);
  const body = await good.json();
  assert.ok(body.items.length > 0);
  const denied = await handleCommunityRequest(new Request("https://worker.test/api/community/resources", { method: "POST" }));
  assert.equal(denied.status, 405);
  const alias = await handleCommunityRequest(new Request("https://worker.test/v1/community/networks"));
  assert.equal(alias.status, 200);
  const networks = await alias.json();
  assert.equal(networks.total, 5);
});

test("CORS is restricted to the published i-CARE origins", async () => {
  const allowed = await handleCommunityRequest(new Request("https://worker.test/api/community/health", { headers: { Origin: "https://tri-state-grant-matrix.pages.dev" } }));
  assert.equal(allowed.headers.get("access-control-allow-origin"), "https://tri-state-grant-matrix.pages.dev");
  const denied = await handleCommunityRequest(new Request("https://worker.test/api/community/health", { headers: { Origin: "https://attacker.example" } }));
  assert.equal(denied.headers.get("access-control-allow-origin"), null);
});

test("active service Beacon, facility opt-in, review and Crisis Watch routes are wired", async () => {
  const paths = ["/api/community/submissions","/api/community/facility-opt-in","/api/community/service-gap-surveys","/api/community/crisis-watch/ingest","/api/community/review-queue","/api/community/reviews","/api/community/beacons","/api/community/facilities","/api/community/crisis-watch","/api/community/service-gaps"];
  for (const path of paths) {
    const method = path.endsWith("/review-queue") || path.endsWith("/beacons") || path.endsWith("/facilities") || path === "/api/community/crisis-watch" || path.endsWith("/service-gaps") ? "GET" : "POST";
    const response = await handleCommunityRequest(new Request("https://worker.test" + path, { method }), {});
    assert.notEqual(response, null, path + " must be routed by the active Worker");
  }
});
