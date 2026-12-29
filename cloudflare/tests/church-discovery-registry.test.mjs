import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const registry = JSON.parse(readFileSync(new URL("../../site/data/national/sources/church-discovery.json", import.meta.url), "utf8"));

test("church discovery source registry covers all 50 states plus DC and Puerto Rico without claiming a church census", () => {
  assert.equal(registry.schema, "icare.church_discovery_sources.v1");
  assert.equal(registry.state_coverage.length, 52);
  assert.ok(registry.state_coverage.some((state) => state.code === "DC"));
  assert.ok(registry.state_coverage.some((state) => state.code === "PR"));
  assert.equal(new Set(registry.state_coverage.map((state) => state.code)).size, 52);
  assert.equal(registry.state_coverage.some((state) => state.code === "IN"), true);
  const sourceIds = new Set(registry.national_sources.map((source) => source.id));
  for (const state of registry.state_coverage) {
    assert.ok(Array.isArray(state.discovery_source_ids) && state.discovery_source_ids.length > 0);
    for (const sourceId of state.discovery_source_ids) assert.ok(sourceIds.has(sourceId));
    assert.match(state.url, /^https:\/\//);
    assert.equal(state.source_role, "LEGAL_ENTITY_CORROBORATION_ONLY");
    assert.equal(state.proves_active_congregation, false);
    assert.equal(state.bulk_access_authorized, false);
  }
  assert.equal(registry.completeness_claim, "NO_AUTHORITATIVE_UNIFIED_NATIONAL_CHURCH_REGISTER");
});

test("national discovery sources are attributed, tradition-aware, and permission-gated", () => {
  assert.ok(registry.national_sources.length >= 40);
  const traditions = new Set(registry.national_sources.flatMap((source) => source.traditions));
  for (const tradition of ["catholic", "orthodox", "baptist", "methodist", "lutheran", "episcopal", "jewish", "muslim", "buddhist", "hindu", "sikh", "bahai", "universalist", "independent", "latter_day_saint", "adventist", "presbyterian", "nazarene", "disciples_of_christ", "african_methodist_episcopal", "ame_zion", "quaker", "church_of_god", "jain"]) {
    assert.ok(traditions.has(tradition), `missing discovery coverage for ${tradition}`);
  }
  assert.ok(registry.national_sources.filter((source) => source.source_role === "CONGREGATION_DISCOVERY").length >= 20);
  assert.ok(registry.national_sources.filter((source) => source.source_role === "DENOMINATIONAL_NETWORK_ROUTING").length >= 2);
  for (const source of registry.national_sources) {
    assert.match(source.url, /^https:\/\//);
    assert.ok(source.owner);
    assert.ok(["CONGREGATION_DISCOVERY","DENOMINATIONAL_NETWORK_ROUTING","LEGAL_ENTITY_ORGANIZATION_CORROBORATION","TRIBAL_GOVERNMENT_ROUTING","GEOSPATIAL_DISCOVERY_LEAD","AGGREGATE_COVERAGE_CONTEXT"].includes(source.source_role));
    assert.ok(source.geographic_scope);
    assert.ok(source.limitations);
    assert.ok(source.access_mode);
    assert.ok(source.refresh_policy);
    assert.equal(source.bulk_access_authorized, false);
  }
});

test("church source records are never published as verified provider Beacons by discovery alone", () => {
  assert.equal(registry.discovery_policy.auto_publish_beacons, false);
  assert.equal(registry.discovery_policy.auto_create_map_pins, false);
  assert.equal(registry.discovery_policy.require_human_verification, true);
  assert.equal(registry.discovery_policy.require_organization_opt_in_for_service_claims, true);
  assert.equal(registry.discovery_policy.include_personal_contacts, false);
  assert.equal(registry.discovery_policy.include_sacred_or_private_sites, false);
});
