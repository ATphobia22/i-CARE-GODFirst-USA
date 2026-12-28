import assert from "node:assert/strict";
import test from "node:test";
import { loadApprovedCommunityBeacons } from "../src/community-beacon-integration.mjs";

function database(rows) {
  let query = "";
  let args = [];
  return {
    get query() { return query; },
    get args() { return args; },
    prepare(sql) {
      query = sql;
      return {
        bind(...values) {
          args = values;
          return { async all() { return { results: rows }; } };
        }
      };
    }
  };
}

test("approved unexpired Beacons join national provider search with Census ZIP centroids", async () => {
  const item = {
    organization_name: "River Valley Food Network",
    website_url: "https://example.org",
    city: "Mount Vernon",
    facility_address: "100 Main Street",
    services: ["food", "utilities"],
    pillar: "love",
    public_contact_phone: "812-555-0100"
  };
  const db = database([{
    id: "beacon-1", jurisdiction_code: "IN", zip_code: "47620",
    item_json: JSON.stringify(item), published_at: "2026-12-27T12:00:00.000Z",
    expires_at: "2027-03-27T12:00:00.000Z"
  }]);
  const result = await loadApprovedCommunityBeacons(db, { zip_centroids: { "47620": { state: "IN", lat: 37.93, lon: -87.89, county: "Posey", county_fips: "18129" } } },
  "47620", new Date("2026-12-28T00:00:00.000Z"));
  assert.match(db.query, /jurisdiction_code IN/);
  assert.deepEqual(db.args, ["IN", "2026-12-28T00:00:00.000Z"]);
  assert.equal(result.status, "OBSERVED");
  assert.equal(result.providers.length, 1);
  assert.equal(result.providers[0].id, "community-beacon:beacon-1");
  assert.equal(result.providers[0].geocode_precision, "CENSUS_ZCTA_CENTROID");
  assert.equal(result.providers[0].availability_status, "UNKNOWN");
  assert.equal(result.providers[0].verification_status, "COMMUNITY_SUBMISSION_TWO_REVIEWER_APPROVED");
  assert.equal(result.providers[0].pillar, "love");
  assert.equal(result.providers[0].map_pin_status, "CENSUS_ZCTA_CENTROID_NOT_FACILITY_COORDINATE");
});

test("unresolved or jurisdiction-mismatched ZIP geography is never fabricated", async () => {
  const item = { organization_name: "Example", website_url: "https://example.org", services: ["food"] };
  const result = await loadApprovedCommunityBeacons(database([{
    id: "beacon-2", jurisdiction_code: "IN", zip_code: "99999",
    item_json: JSON.stringify(item), published_at: "2026-12-27T12:00:00.000Z",
    expires_at: "2027-03-27T00:00:00.000Z"
  }]), { zip_centroids: { "47620": { state: "IN", lat: 37, lon: -87 } } },
  "47620", new Date("2026-12-28T00:00:00.000Z"));
  assert.equal(result.providers.length, 0);
  assert.equal(result.excluded_unresolved_geography, 1);
});

test("D1 unavailability fails closed for community records without taking down source providers", async () => {
  const result = await loadApprovedCommunityBeacons(null, { zip_centroids: {} }, "47620");
  assert.equal(result.status, "NOT_CONFIGURED");
  assert.deepEqual(result.providers, []);
});
