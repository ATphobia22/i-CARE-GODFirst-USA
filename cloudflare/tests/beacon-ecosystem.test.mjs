import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  BEACON_SOURCE_AUTHORITIES,
  INDIANA_BEACON_PACKAGE,
  NATIONAL_STATE_DIRECTORY,
  validateNationalStateDirectory,
  transitionBeaconVerification,
  validateBeaconReferral,
  transitionReferral,
  handleBeaconEcosystemRequest,
  expireBeaconRecords
} from "../src/beacon-ecosystem.mjs";

test("source authority registry distinguishes official sources from partnerships", () => {
  assert.ok(BEACON_SOURCE_AUTHORITIES.some((source) => source.id === "usa-gov-benefit-finder"));
  assert.ok(BEACON_SOURCE_AUTHORITIES.every((source) => source.authority_type === "GOVERNMENT" || source.authority_type === "NONPROFIT_NETWORK"));
  assert.ok(INDIANA_BEACON_PACKAGE.resources.every((resource) => resource.partner_state === "NOT_PARTNERED"));
  const sourceIds = new Set(BEACON_SOURCE_AUTHORITIES.map((source) => source.id));
  assert.ok(INDIANA_BEACON_PACKAGE.resources.every((resource) => !resource.source_id || sourceIds.has(resource.source_id)));
});

test("source authority registry conforms to its strict JSON Schema and has unique dataset lineage", () => {
  const registry = JSON.parse(readFileSync(new URL("../../site/data/community/national-beacon-sources.json", import.meta.url), "utf8"));
  const schema = JSON.parse(readFileSync(new URL("../../schemas/hsds/national-beacon-sources.schema.json", import.meta.url), "utf8"));
  assert.equal(registry.schema_version, schema.properties.schema_version.const);
  assert.ok(registry.sources.length > 0);
  const ids = new Set();
  const datasetKeys = new Set();
  for (const source of registry.sources) {
    assert.ok(!ids.has(source.id), "duplicate source id: " + source.id);
    ids.add(source.id);
    assert.ok(source.url.startsWith("https://"));
    assert.equal(source.partner_state, "NOT_PARTNERED");
    assert.ok(schema.properties.sources.items.properties.authority_type.enum.includes(source.authority_type));
    assert.ok(schema.properties.sources.items.properties.source_status.enum.includes(source.source_status));
    if (source.dataset_key) {
      assert.ok(!datasetKeys.has(source.dataset_key), "duplicate dataset key: " + source.dataset_key);
      datasetKeys.add(source.dataset_key);
    }
  }
});

test("Indiana package preserves provider candidates as discovery-only until independently reviewed", () => {
  const candidates = INDIANA_BEACON_PACKAGE.resources.filter((resource) => resource.record_type === "PROVIDER_CANDIDATE");
  assert.ok(candidates.length > 0);
  assert.ok(candidates.every((resource) => resource.publication_state === "DISCOVERY_ONLY"));
  assert.ok(candidates.every((resource) => resource.verification_state === "NOT_VERIFIED"));
});

test("Beacon verification requires evidence and a distinct authorized human reviewer", () => {
  const current = { state: "PROVIDER_CONFIRMED", submitter_id: "submitter-1", reviewer_ids: ["reviewer-source", "reviewer-provider"] };
  assert.equal(transitionBeaconVerification(current, { decision: "APPROVE_INDEPENDENT_REVIEW", actor_id: "publisher-1", actor_role: "publisher", evidence_url: "" }).ok, false);
  assert.equal(transitionBeaconVerification(current, { decision: "APPROVE_INDEPENDENT_REVIEW", actor_id: "submitter-1", actor_role: "publisher", evidence_url: "https://agency.gov/service" }).ok, false);
  const approved = transitionBeaconVerification(current, { decision: "APPROVE_INDEPENDENT_REVIEW", actor_id: "publisher-1", actor_role: "publisher", evidence_url: "https://agency.gov/service" });
  assert.equal(approved.ok, true);
  assert.equal(approved.value.state, "INDEPENDENT_REVIEW_COMPLETE");
});

test("independent review requires two distinct prior reviewer identities before publication", () => {
  const oneReviewer = transitionBeaconVerification(
    { state: "PROVIDER_CONFIRMED", submitter_id: "submitter-1", reviewer_ids: [] },
    { decision: "APPROVE_INDEPENDENT_REVIEW", actor_id: "reviewer-1", actor_role: "reviewer", evidence_url: "https://agency.gov/service" }
  );
  assert.equal(oneReviewer.ok, false);
  const readyToPublish = transitionBeaconVerification(
    { state: "INDEPENDENT_REVIEW_COMPLETE", submitter_id: "submitter-1", reviewer_ids: ["reviewer-1", "reviewer-2"] },
    { decision: "PUBLISH", actor_id: "publisher-1", actor_role: "publisher", evidence_url: "https://agency.gov/service" }
  );
  assert.equal(readyToPublish.ok, true);
  assert.equal(readyToPublish.value.state, "PUBLISHED");
});

test("Beacon verification cannot skip provider confirmation or source verification", () => {
  const result = transitionBeaconVerification(
    { state: "SUBMITTED", submitter_id: "submitter-1" },
    { decision: "PUBLISH", actor_id: "reviewer-1", actor_role: "reviewer", evidence_url: "https://agency.gov/service" }
  );
  assert.equal(result.ok, false);
});

test("referral creation requires explicit consent and rejects resident case data", () => {
  const base = { resource_id: "in-211", jurisdiction_code: "IN", need_category: "housing" };
  assert.equal(validateBeaconReferral(base).ok, false);
  assert.equal(validateBeaconReferral({ ...base, consent: { granted: true, scope: "REFERRAL_METADATA", granted_at: "2026-12-28T12:00:00.000Z" } }).ok, true);
  assert.equal(validateBeaconReferral({ ...base, consent: { granted: true, scope: "REFERRAL_METADATA", granted_at: "2026-12-28T12:00:00.000Z" }, resident_name: "Private Person" }).ok, false);
  assert.equal(validateBeaconReferral({ ...base, consent: { granted: true, scope: "REFERRAL_METADATA", granted_at: "2026-12-28T12:00:00.000Z", notes: "private case details" } }).ok, false);
  assert.equal(validateBeaconReferral({
    resource_id: "in-township-assistance",
    jurisdiction_code: "IN",
    need_category: "utilities",
    consent: { granted: true, scope: "REFERRAL_METADATA", granted_at: "2026-12-28T12:00:00.000Z" }
  }).ok, false);
});

test("referral events enforce valid state transitions and partner identity", () => {
  const referral = { status: "SUBMITTED", partner_id: "partner-a" };
  assert.equal(transitionReferral(referral, { event: "ACCEPTED", partner_id: "partner-b", authorized: true }).ok, false);
  assert.equal(transitionReferral(referral, { event: "SERVICE_PROVIDED", partner_id: "partner-a", authorized: true }).ok, false);
  assert.equal(transitionReferral(referral, { event: "ACCEPTED", partner_id: "partner-a", authorized: true }).value.status, "ACCEPTED");
  assert.equal(transitionReferral({ status: "PREPARED", partner_id: null }, { event: "WITHDRAWN", actor_type: "resident", authorized: true, token_verified: false }).ok, false);
  assert.equal(transitionReferral({ status: "PREPARED", partner_id: null }, { event: "WITHDRAWN", actor_type: "resident", authorized: true, token_verified: true }).value.status, "WITHDRAWN");
});

test("HSDS profile schema and D1 migration define organization, service, location, verification, and referral contracts", () => {
  const schema = JSON.parse(readFileSync(new URL("../../site/data/community/icare-hsds-profile.schema.json", import.meta.url), "utf8"));
  const migration = readFileSync(new URL("../migrations/0011_national_beacon_ecosystem.sql", import.meta.url), "utf8");
  const sourceSyncMigration = readFileSync(new URL("../migrations/0012_national_resource_source_sync.sql", import.meta.url), "utf8");
  const wrangler = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  assert.ok(schema.$defs.organization);
  assert.ok(schema.$defs.service);
  assert.ok(schema.$defs.location);
  assert.equal(schema.properties.hsds_version.const, "3.3.1");
  assert.ok(schema.$defs.provenanceMetadata.required.includes("source_id"));
  assert.match(migration, /CREATE TABLE IF NOT EXISTS beacon_verification_cases/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS beacon_referrals/);
  assert.match(migration, /beacon_referral_events_no_update/);
  assert.match(sourceSyncMigration, /CREATE TABLE IF NOT EXISTS beacon_source_sync_state/);
  assert.match(sourceSyncMigration, /beacon_source_sync_events_no_update/);
  assert.ok(wrangler.ratelimits.some((binding) => binding.name === "BEACON_REFERRAL_LIMITER"));
});


test("verification case creation stores an approved public record shape behind an admin gate", async () => {
  const statements = [];
  const db = {
    prepare(sql) { return { bind(...args) { return { sql, args }; } }; },
    async batch(batch) { statements.push(...batch); return batch.map(() => ({ meta: { changes: 1 } })); }
  };
  const response = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/verifications", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + "a".repeat(40) },
    body: JSON.stringify({
      resource_id: "new-food-resource",
      jurisdiction_code: "IN",
      submitter_id: "submission-reference-42",
      record: {
        id: "new-food-resource",
        name: "Community Food Resource",
        source_url: "https://example.org/services",
        record_type: "PROVIDER_CANDIDATE",
        need_categories: ["food"],
        geography: { state: "IN", state_fips: "18", coverage: "UNCONFIRMED" },
      }
    })
  }), { GRANTS_DB: db, BEACON_VERIFICATION_ADMIN_TOKEN: "a".repeat(40), BEACON_VERIFICATION_ADMIN_ID: "admin-1" });
  assert.equal(response.status, 201);
  assert.equal(statements.length, 2);
  assert.ok(statements[0].sql.includes("record_json"));
});


test("verification API requires two distinct reviewers and permits a separate publisher to approve then publish", async () => {
  const state = {
    case: { id: "123e4567-e89b-12d3-a456-426614174001", resource_id: "verified-resource", jurisdiction_code: "IN", submitter_id: "submission-1", state: "SUBMITTED" },
    reviews: [],
    events: []
  };
  const db = {
    prepare(sql) {
      return { bind(...args) {
        return {
          async first() { return state.case; },
          async all() { return { results: state.reviews.filter((review) => review.reviewer_role === "reviewer").map((review) => ({ reviewer_id: review.reviewer_id })) }; },
          sql, args
        };
      } };
    },
    async batch(statements) {
      const insert = statements[0];
      const update = statements[1];
      const event = statements[2];
      const a = insert.args;
      const duplicateReviewer = a[3] === "reviewer" && state.reviews.some((review) => review.reviewer_role === "reviewer" && review.reviewer_id === a[2]);
      const inserted = state.case.state === a[9] && !duplicateReviewer;
      if (inserted) state.reviews.push({ id: a[0], case_id: a[1], reviewer_id: a[2], reviewer_role: a[3], decision: a[4] });
      const u = update.args;
      const updated = inserted && state.case.id === u[6] && state.case.state === u[7] && state.reviews.some((review) => review.id === u[8]);
      if (updated) state.case.state = u[0];
      const e = event.args;
      const eventInserted = updated && state.case.state === e[10];
      if (eventInserted) state.events.push({ from_state: e[2], to_state: e[3], actor_id: e[4] });
      return [
        { meta: { changes: inserted ? 1 : 0 } },
        { meta: { changes: updated ? 1 : 0 } },
        { meta: { changes: eventInserted ? 1 : 0 } }
      ];
    }
  };
  const env = {
    GRANTS_DB: db,
    BEACON_VERIFICATION_REVIEWER_ONE_TOKEN: "r1".repeat(24),
    BEACON_VERIFICATION_REVIEWER_ONE_ID: "reviewer-1",
    BEACON_VERIFICATION_REVIEWER_ONE_JURISDICTIONS: "IN",
    BEACON_VERIFICATION_REVIEWER_TWO_TOKEN: "r2".repeat(24),
    BEACON_VERIFICATION_REVIEWER_TWO_ID: "reviewer-2",
    BEACON_VERIFICATION_REVIEWER_TWO_JURISDICTIONS: "IN",
    BEACON_VERIFICATION_PUBLISHER_TOKEN: "pub".repeat(16),
    BEACON_VERIFICATION_PUBLISHER_ID: "publisher-1",
    BEACON_VERIFICATION_PUBLISHER_JURISDICTIONS: "IN"
  };
  const route = "https://worker.test/api/beacons/verifications/" + state.case.id + "/events";
  async function submit(token, decision) {
    return handleBeaconEcosystemRequest(new Request(route, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + token },
      body: JSON.stringify({ decision, evidence_url: "https://agency.gov/evidence" })
    }), env);
  }
  assert.equal((await submit(env.BEACON_VERIFICATION_REVIEWER_ONE_TOKEN, "VERIFY_SOURCE")).status, 201);
  assert.equal((await submit(env.BEACON_VERIFICATION_REVIEWER_TWO_TOKEN, "CONFIRM_PROVIDER")).status, 201);
  assert.equal((await submit(env.BEACON_VERIFICATION_PUBLISHER_TOKEN, "APPROVE_INDEPENDENT_REVIEW")).status, 201);
  assert.equal((await submit(env.BEACON_VERIFICATION_PUBLISHER_TOKEN, "PUBLISH")).status, 201);
  assert.equal(state.case.state, "PUBLISHED");
  assert.equal(state.reviews.filter((review) => review.reviewer_role === "reviewer").length, 2);
  assert.equal(state.reviews.filter((review) => review.reviewer_role === "publisher").length, 2);
});

test("verification administration and partner handoff remain disabled without explicit credentials", async () => {
  const create = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/verifications", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ resource_id: "new-resource", jurisdiction_code: "IN", submitter_id: "submission-123", record: {
      id: "new-resource", name: "Community Resource", source_url: "https://example.org/", need_categories: ["food"]
    } })
  }), {});
  assert.equal(create.status, 503);
  const partner = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/referrals/123e4567-e89b-12d3-a456-426614174000/events", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "ACCEPTED" })
  }), {});
  assert.equal(partner.status, 503);
});

test("public Beacon endpoints expose the Indiana package without claiming partnerships", async () => {
  const response = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/resources?state=IN"), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.state, "IN");
  assert.ok(body.resources.every((resource) => resource.partner_state === "NOT_PARTNERED"));
  const versioned = await handleBeaconEcosystemRequest(new Request("https://worker.test/v1/beacons/resources?state=IN"), {});
  assert.equal(versioned.status, 200);
});

test("referral creation persists only consented metadata and defaults to resident direct contact", async () => {
  const statements = [];
  const db = {
    prepare(sql) { return { bind(...args) { return { sql, args }; } }; },
    async batch(batch) { statements.push(...batch); return batch.map(() => ({ meta: { changes: 1 } })); }
  };
  const request = new Request("https://worker.test/api/beacons/referrals", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({
      resource_id: "in-211", jurisdiction_code: "IN", need_category: "housing",
      consent: { granted: true, scope: "REFERRAL_METADATA", granted_at: "2026-12-28T12:00:00.000Z" }
    })
  });
  const response = await handleBeaconEcosystemRequest(request, { GRANTS_DB: db, BEACON_REFERRAL_LIMITER: { async limit() { return { success: true }; } } });
  assert.equal(response.status, 202);
  const body = await response.json();
  assert.equal(body.handoff_mode, "RESIDENT_DIRECT_CONTACT");
  assert.equal(body.partner_transmission, "NOT_TRANSMITTED");
  assert.match(body.withdrawal_token, /^[a-f0-9]{64}$/);
  assert.equal(statements[0].args[7], createHash("sha256").update(body.withdrawal_token).digest("hex"));
  assert.notEqual(statements[0].args[7], body.withdrawal_token);
  assert.equal(statements.length, 2);
  assert.ok(!JSON.stringify(statements).includes("resident_name"));
});

test("resident can withdraw a referral using its one-time token without partner access", async () => {
  const token = "a".repeat(64);
  const hash = createHash("sha256").update(token).digest("hex");
  const current = { id: "123e4567-e89b-12d3-a456-426614174000", partner_id: null, status: "PREPARED", resident_token_hash: hash };
  const db = {
    prepare(sql) {
      return { bind() { return { async first() { return current; } }; } };
    },
    async batch(statements) { return statements.map(() => ({ meta: { changes: 1 } })); }
  };
  const response = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/referrals/" + current.id + "/withdraw", {
    method: "POST", headers: { authorization: "Bearer " + token }
  }), { GRANTS_DB: db });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "WITHDRAWN");
});


test("scheduled expiry closes stale referral intents and withdraws expired published Beacons from public status", async () => {
  const batches = [];
  const db = {
    prepare(sql) {
      return { bind() {
        return {
          async all() {
            if (sql.includes("FROM beacon_referrals")) return { results: [{ id: "referral-1", status: "PREPARED" }] };
            if (sql.includes("FROM beacon_verification_cases")) return { results: [{ id: "verification-1", state: "PUBLISHED" }] };
            return { results: [] };
          }
        };
      } };
    },
    async batch(statements) {
      batches.push(statements);
      return statements.map(() => ({ meta: { changes: 1 } }));
    }
  };
  const result = await expireBeaconRecords({ GRANTS_DB: db }, new Date("2027-01-01T00:00:00.000Z"));
  assert.deepEqual(result, { skipped: false, expired_referrals: 1, expired_verifications: 1 });
  assert.equal(batches.flat().length, 4);
});

test("referral write endpoint fails closed without D1 and never transmits to an unconfigured partner", async () => {
  const request = new Request("https://worker.test/api/beacons/referrals", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      resource_id: "in-211",
      jurisdiction_code: "IN",
      need_category: "housing",
      consent: { granted: true, scope: "REFERRAL_METADATA", granted_at: "2026-12-28T12:00:00.000Z" }
    })
  });
  const response = await handleBeaconEcosystemRequest(request, {});
  assert.equal(response.status, 503);
});


test("national state directory covers all 50 states and routes ended federal programs away from active listings", async () => {
  assert.equal(validateNationalStateDirectory(NATIONAL_STATE_DIRECTORY).ok, true);
  assert.equal(NATIONAL_STATE_DIRECTORY.states.length, 50);
  assert.equal(new Set(NATIONAL_STATE_DIRECTORY.states.map((state) => state.code)).size, 50);
  assert.ok(NATIONAL_STATE_DIRECTORY.states.every((state) => state.housing_finance_agency?.url?.startsWith("https://")));
  assert.ok(NATIONAL_STATE_DIRECTORY.master_sources.some((source) => source.id === "acf-liheap-state-territory-directory"));
  assert.ok(NATIONAL_STATE_DIRECTORY.program_status.some((program) => program.id === "snap" && program.status === "ACTIVE"));
  assert.ok(NATIONAL_STATE_DIRECTORY.program_status.some((program) => program.id === "acp" && program.status === "ENDED"));
  assert.ok(NATIONAL_STATE_DIRECTORY.program_status.some((program) => program.id === "lihwap" && program.status === "ENDED_FEDERAL_FUNDING"));
  assert.ok(NATIONAL_STATE_DIRECTORY.program_status.some((program) => program.id === "era2" && program.status === "ENDED"));

  const response = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/states"), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.states.length, 50);
});


test("national directory schema, state master links, and source integration gates are internally consistent", () => {
  const schema = JSON.parse(readFileSync(new URL("../../schemas/hsds/national-state-resource-index.schema.json", import.meta.url), "utf8"));
  const index = JSON.parse(readFileSync(new URL("../../site/data/community/national-state-resource-index.json", import.meta.url), "utf8"));
  assert.equal(schema.properties.coverage.properties.states.const, "ALL_50_STATES");
  assert.equal(index.states.length, 50);
  assert.equal(new Set(index.states.map((state) => state.fips)).size, 50);
  assert.ok(index.states.every((state) => state.housing_finance_agency.partner_state === "NOT_PARTNERED"));
  assert.ok(index.states.every((state) => state.local_211_api_access === "AUTHORIZATION_REQUIRED"));
  assert.ok(index.integrations.find((integration) => integration.id === "211-ndp").status.includes("PENDING"));
  assert.ok(index.integrations.find((integration) => integration.id === "careeronestop-state-resources").status.includes("PENDING"));
  assert.ok(index.program_status.filter((program) => ["acp", "lihwap", "era2"].includes(program.id)).every((program) => program.publish_as_active === false));
});

test("national directory exposes state, integration, and program lifecycle routes without public KPI counts", async () => {
  const statesResponse = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/states"), {});
  const states = await statesResponse.json();
  assert.equal(states.coverage.states, "ALL_50_STATES");
  assert.equal(states.states.length, 50);
  const stateDetailResponse = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/states?code=IN"), {});
  assert.equal((await stateDetailResponse.json()).state.code, "IN");
  const integrationsResponse = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/integrations"), {});
  const integrations = await integrationsResponse.json();
  assert.ok(integrations.integrations.some((item) => item.id === "211-ndp"));
  const programsResponse = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/program-status"), {});
  const programs = await programsResponse.json();
  assert.equal(programs.programs.find((item) => item.id === "acp").status, "ENDED");
});

test("Indiana pilot resources retain national benefit navigation and provider lookup metadata", async () => {
  const response = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/resources?state=IN"), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.partner_state, "NOT_PARTNERED");
  assert.equal(body.master_directories.snap, "https://www.fns.usda.gov/snap/state-directory");
  assert.equal(body.master_directories.medicaid_chip, "https://www.medicaid.gov/about-us/where-can-people-get-help-medicaid-chip");
  assert.equal(body.master_directories.housing_finance_agency.name, "Indiana Housing and Community Development Authority");
  assert.equal(body.local_provider_lookup.integration_id, "national-provider-snapshot");
});

test("source sync status requires the D1 migration and returns only safe operational metadata", async () => {
  const response = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/sync-status"), {});
  assert.equal(response.status, 503);
  const db = {
    prepare(sql) {
      return { async all() { return { results: [{ source_id: "211-ndp", sync_mode: "AUTHORIZED_API_DELTA", state: "AWAITING_AUTHORIZATION", last_attempt_at: null, last_success_at: null, next_review_at: null, updated_at: "2026-12-28" }] }; } };
    }
  };
  const connected = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/sync-status"), { GRANTS_DB: db });
  assert.equal(connected.status, 200);
  const body = await connected.json();
  assert.equal(body.sources[0].source_id, "211-ndp");
  assert.equal(Object.hasOwn(body.sources[0], "last_cursor"), false);
});

test("source sync migration uses append-only audit and idempotent source initialization", () => {
  const migration = readFileSync(new URL("../migrations/0012_national_resource_source_sync.sql", import.meta.url), "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS beacon_source_sync_state/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS beacon_source_sync_events/);
  assert.match(migration, /beacon_source_sync_events_no_update/);
  assert.match(migration, /ON CONFLICT\(source_id\) DO NOTHING/);
  const d1TrackedSources = BEACON_SOURCE_AUTHORITIES.filter((source) => source.refresh_policy !== "STATIC_PAGES_SNAPSHOT_WEEKLY");
  for (const source of d1TrackedSources) assert.ok(migration.includes("('" + source.id + "'"), "missing D1 sync state for " + source.id);
  const staticSnapshotSources = BEACON_SOURCE_AUTHORITIES.filter((source) => source.refresh_policy === "STATIC_PAGES_SNAPSHOT_WEEKLY");
  assert.ok(staticSnapshotSources.length >= 8);
  for (const source of staticSnapshotSources) assert.equal(migration.includes("('" + source.id + "'"), false, "static snapshot source must not be duplicated in D1: " + source.id);
});


test("Indiana package adds authoritative WIC, 988 and VOAD navigation without implying i-CARE partnerships", () => {
  const wic = INDIANA_BEACON_PACKAGE.resources.find((resource) => resource.id === "in-wic");
  const crisis = INDIANA_BEACON_PACKAGE.resources.find((resource) => resource.id === "in-988-indiana");
  const voad = INDIANA_BEACON_PACKAGE.resources.find((resource) => resource.id === "in-voad");
  assert.ok(wic && wic.source_id === "in-wic");
  assert.equal(wic.contact.phone, "1-800-522-0874");
  assert.ok(crisis && crisis.source_id === "in-988-indiana");
  assert.ok(crisis.directory_entries.some((entry) => entry.name === "Crisis Center, Inc."));
  assert.ok(crisis.directory_entries.some((entry) => entry.name === "A Better Way, Inc."));
  assert.ok(crisis.directory_entries.some((entry) => entry.name === "Mental Health America of Indiana"));
  assert.ok(voad && voad.source_id === "in-voad-directory");
  assert.ok([wic, crisis, voad].every((resource) => resource.partner_state === "NOT_PARTNERED"));
});


test("unrevalidated state LIHEAP candidates cannot be submitted as referral targets", () => {
  const result = validateBeaconReferral({
    resource_id: "state-liheap-candidate:AL",
    jurisdiction_code: "AL",
    need_category: "energy_assistance",
    consent: { granted: true, scope: "REFERRAL_METADATA", granted_at: "2026-12-28T12:00:00.000Z" }
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /not in the published discovery package/i);
});

test("crisis entry points cannot be queued as ordinary referrals", () => {
  const result = validateBeaconReferral({
    resource_id: "in-988-indiana",
    jurisdiction_code: "IN",
    need_category: "mental_health_crisis",
    consent: { granted: true, scope: "REFERRAL_METADATA", granted_at: "2026-12-28T12:00:00.000Z" }
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /contact 988 directly/i);
});


test("national faith-based and specialist networks are source-listed, unpartnered, and not treated as live referral integrations", () => {
  const ids = new Set(BEACON_SOURCE_AUTHORITIES.map((source) => source.id));
  for (const id of ["careportal-network","catholic-charities-usa","salvation-army-locator","svdp-usa","lutheran-services-america","convoy-of-hope","samaritans-purse-us-disaster-relief","american-red-cross-disaster-relief","national-domestic-violence-hotline","eldercare-locator","immigration-legal-services-directory","nfcc-counseling"]) {
    assert.ok(ids.has(id), id);
  }
  assert.ok(BEACON_SOURCE_AUTHORITIES.filter((source) => ids.has(source.id)).every((source) => source.partner_state === "NOT_PARTNERED"));
  assert.ok(NATIONAL_STATE_DIRECTORY.integrations.find((item) => item.id === "uniteus-network").status.includes("PENDING"));
  assert.ok(NATIONAL_STATE_DIRECTORY.integrations.find((item) => item.id === "findhelp-directory").status.includes("CONTRACT"));
});


test("national resource API exposes all-state master directories and the existing ZIP provider lookup contract", async () => {
  const response = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/resources?state=AL"), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.state, "AL");
  assert.equal(body.state_name, "Alabama");
  assert.equal(body.package_status, "NATIONAL_NAVIGATION_ONLY");
  assert.equal(body.master_directories.snap, "https://www.fns.usda.gov/snap/state-directory");
  assert.equal(body.master_directories.medicaid_chip, "https://www.medicaid.gov/about-us/where-can-people-get-help-medicaid-chip");
  assert.equal(body.master_directories.housing_finance_agency.name, "Alabama Housing Finance Authority");
  assert.equal(body.local_provider_lookup.endpoint, "/api/community/providers");
  assert.equal(body.local_provider_lookup.integration_id, "national-provider-snapshot");
  assert.deepEqual(body.local_provider_lookup.required_query, ["zip"]);
  assert.equal(body.local_provider_lookup.eligibility_verified, false);
  assert.equal(body.local_provider_lookup.provider_availability_verified, false);
});

test("territory resource navigation returns official master-directory links without inventing local providers", async () => {
  const response = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/resources?state=PR"), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.state, "PR");
  assert.equal(body.state_name, "Puerto Rico");
  assert.equal(body.package_status, "NATIONAL_NAVIGATION_ONLY");
  assert.equal(body.master_directories.benefits, "https://www.usa.gov/state-social-services");
  assert.equal(body.local_provider_records, "ZIP_REQUIRED_FOR_LOCATION_SEARCH");
});


test("every state and territory resource route returns scoped navigation without partnership claims", async () => {
  for (const jurisdiction of [...NATIONAL_STATE_DIRECTORY.states, ...NATIONAL_STATE_DIRECTORY.territories]) {
    const response = await handleBeaconEcosystemRequest(
      new Request("https://worker.test/api/beacons/resources?state=" + jurisdiction.code),
      {}
    );
    assert.equal(response.status, 200, jurisdiction.code);
    const body = await response.json();
    assert.equal(body.state, jurisdiction.code);
    assert.equal(body.state_name, jurisdiction.name);
    assert.equal(body.local_provider_lookup.endpoint, "/api/community/providers");
    assert.equal(body.local_provider_lookup.integration_id, "national-provider-snapshot");
    assert.equal(typeof body.master_directories, "object");
    assert.ok(Object.keys(body.master_directories).length > 0);
    assert.equal(body.local_provider_lookup.state_filter, jurisdiction.code);
    assert.equal(body.provider_record_coverage, "PARTIAL_NATIONAL_PROVIDER_SNAPSHOT_CATEGORY_GAPS");
    assert.equal(body.partner_state, "NOT_PARTNERED");
    assert.equal(body.liheap_program.verification_state, "REVALIDATION_REQUIRED");
    assert.equal(body.master_directories.liheap_state_candidate.jurisdiction_code, jurisdiction.code);
    assert.ok(body.resources.every((resource) => resource.partner_state === "NOT_PARTNERED"));
  }
  const unsupported = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/resources?state=ZZ"), {});
  assert.equal(unsupported.status, 404);
});


test("all state and territory LIHEAP candidates are explicitly gated until URL, phone and program-year revalidation", () => {
  const jurisdictions = [...NATIONAL_STATE_DIRECTORY.states, ...NATIONAL_STATE_DIRECTORY.territories];
  assert.equal(jurisdictions.length, 56);
  for (const jurisdiction of jurisdictions) {
    const candidate = jurisdiction.liheap_program;
    assert.ok(candidate, "missing LIHEAP candidate for " + jurisdiction.code);
    assert.equal(candidate.jurisdiction_code, jurisdiction.code);
    assert.equal(candidate.source_provenance, "USER_SUPPLIED_RESEARCH");
    assert.equal(candidate.source_status, "USER_SUPPLIED_CANDIDATE");
    assert.equal(candidate.verification_state, "REVALIDATION_REQUIRED");
    assert.equal(candidate.publication_state, "DISCOVERY_ONLY");
    assert.equal(candidate.partner_state, "NOT_PARTNERED");
    assert.equal(candidate.service_availability, "PROGRAM_YEAR_AND_LOCAL_INTAKE_NOT_VERIFIED");
    if (candidate.url?.startsWith("http://")) assert.equal(candidate.url_security, "TLS_REDIRECT_NOT_VERIFIED");
    if (candidate.url?.startsWith("https://")) assert.equal(candidate.url_security, "HTTPS_SCHEME_NOT_REVALIDATED");
    if (!candidate.url) assert.equal(candidate.url_security, "NOT_PUBLISHED_IN_SUPPLIED_DIRECTORY");
  }
});

test("state resource response exposes LIHEAP candidate with explicit revalidation gate", async () => {
  const response = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/resources?state=IN"), {});
  const body = await response.json();
  assert.equal(body.liheap_program.url, "https://www.in.gov/ihcda/homeowners-and-renters/low-income-home-energy-assistance-program-liheap/");
  assert.equal(body.liheap_program.phone, "1-800-872-0371");
  assert.equal(body.liheap_program.verification_state, "REVALIDATION_REQUIRED");
  assert.equal(body.master_directories.liheap_state_candidate.verification_state, "REVALIDATION_REQUIRED");
});

test("national directory rejects a fabricated jurisdiction code even when record counts remain unchanged", () => {
  const altered = structuredClone(NATIONAL_STATE_DIRECTORY);
  altered.states.find((state) => state.code === "TX").code = "XX";
  const result = validateNationalStateDirectory(altered);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /complete 50-state postal-code set/i.test(error)));
});

test("national directory validator rejects LIHEAP candidates promoted without revalidation", () => {
  const unsafe = structuredClone(NATIONAL_STATE_DIRECTORY);
  unsafe.states[0].liheap_program.verification_state = "INDEPENDENT_REVIEW_COMPLETE";
  unsafe.states[0].liheap_program.publication_state = "HUMAN_VERIFIED";
  assert.equal(validateNationalStateDirectory(unsafe).ok, false);
  const unsafeTls = structuredClone(NATIONAL_STATE_DIRECTORY);
  const httpCandidate = unsafeTls.states.find((state) => state.liheap_program.url?.startsWith("http://"));
  if (httpCandidate) httpCandidate.liheap_program.url_security = "HTTPS_SCHEME_NOT_REVALIDATED";
  assert.equal(validateNationalStateDirectory(unsafeTls).ok, false);
});

test("national directory requires every territory and every authoritative master source", () => {
  const missingTerritory = structuredClone(NATIONAL_STATE_DIRECTORY);
  missingTerritory.coverage.territories = missingTerritory.coverage.territories.filter((code) => code !== "PR");
  assert.equal(validateNationalStateDirectory(missingTerritory).ok, false);
  const missingTerritoryRecord = structuredClone(NATIONAL_STATE_DIRECTORY);
  missingTerritoryRecord.territories = missingTerritoryRecord.territories.filter((territory) => territory.code !== "PR");
  assert.equal(validateNationalStateDirectory(missingTerritoryRecord).ok, false);
  const missingSource = structuredClone(NATIONAL_STATE_DIRECTORY);
  missingSource.master_sources = missingSource.master_sources.filter((source) => source.id !== "acf-liheap-state-territory-directory");
  assert.equal(validateNationalStateDirectory(missingSource).ok, false);
});


test("national JSON Schema enumerates the exact 50 states and six territory codes", () => {
  const schema = JSON.parse(readFileSync(new URL("../../schemas/hsds/national-state-resource-index.schema.json", import.meta.url), "utf8"));
  const expectedStates = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ").sort();
  const expectedTerritories = ["AS", "DC", "GU", "MP", "PR", "VI"];
  assert.deepEqual([...schema.properties.states.items.properties.code.enum].sort(), expectedStates);
  assert.deepEqual([...schema.properties.coverage.properties.territories.items.enum].sort(), expectedTerritories);
});


test("state resource lookup validates ZIP input before delegating to the national provider directory", async () => {
  const response = await handleBeaconEcosystemRequest(
    new Request("https://worker.test/api/beacons/resources?state=AL&zip=1234"),
    {}
  );
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.match(body.detail, /ZIP must contain exactly five digits/i);
});


test("every observed national provider dataset is represented in the source-authority registry", () => {
  const manifest = JSON.parse(readFileSync(new URL("../../site/data/community/providers-manifest.json", import.meta.url), "utf8"));
  const datasetKeys = new Set(BEACON_SOURCE_AUTHORITIES.map((source) => source.dataset_key).filter(Boolean));
  const observed = Object.entries(manifest.sources).filter(([, source]) => String(source.status || "").startsWith("OBSERVED"));
  assert.ok(observed.length > 0);
  for (const [key] of observed) assert.ok(datasetKeys.has(key), "missing source-authority entry for " + key);
});


test("provider snapshot manifest covers every state, U.S. territory, and named freely associated geography", () => {
  const manifest = JSON.parse(readFileSync(new URL("../../site/data/community/providers-manifest.json", import.meta.url), "utf8"));
  const codes = new Set(Object.keys(manifest.provider_shards));
  const states = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
  const additional = ["AS", "DC", "GU", "MP", "PR", "VI", "FM", "MH", "PW"];
  for (const code of [...states, ...additional]) assert.ok(codes.has(code), "missing provider shard " + code);
});

test("state baselines distinguish partial national provider coverage from unharvested records", () => {
  assert.ok(NATIONAL_STATE_DIRECTORY.states.every((state) =>
    state.state_specific_provider_records === "PARTIAL_NATIONAL_PROVIDER_SNAPSHOT_CATEGORY_GAPS"
  ));
  assert.ok(NATIONAL_STATE_DIRECTORY.states.every((state) =>
    state.local_211_api_access === "AUTHORIZATION_REQUIRED"
  ));
});

test("national index declares the published static provider snapshot and its data-source lineage", () => {
  const integration = NATIONAL_STATE_DIRECTORY.integrations.find((item) => item.id === "national-provider-snapshot");
  assert.ok(integration);
  assert.equal(integration.protocol, "STATIC_JSON_GZIP_AND_ZIP_SEARCH");
  assert.equal(integration.auth, "PUBLIC");
  assert.equal(integration.status, "PUBLISHED_STATIC_SNAPSHOT");
  assert.ok(integration.data_sources.includes("imls_pls"));
  assert.ok(integration.data_sources.includes("census_zcta"));
  assert.ok(integration.data_sources.includes("acf_csbg_state_territory_contacts"));
  assert.ok(integration.data_sources.includes("ncap_local_community_action_agencies"));
  assert.deepEqual(integration.additional_jurisdictions, ["FM", "MH", "PW"]);
  assert.equal(integration.additional_jurisdictions_endpoint, "/api/community/providers?zip={ZIP}&state={STATE}");
  assert.ok(integration.limitations.includes("PROVIDER_AVAILABILITY_UNKNOWN"));
});
