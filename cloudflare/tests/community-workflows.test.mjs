import assert from "node:assert/strict";
import test from "node:test";
import { validateCommunityWorkflowItem, handleCommunityWorkflowRequest } from "../src/community-workflows.mjs";

test("service Beacon submissions require an HTTPS source and jurisdiction", () => {
  const valid = validateCommunityWorkflowItem("SERVICE_BEACON", {
    organization_name: "Community Food Network",
    organization_type: "nonprofit",
    website_url: "https://example.org/",
    jurisdiction_code: "IN",
    zip_code: "47620",
    services: ["food", "utilities"],
    description: "Publicly listed food and utility referral services."
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.value.review_status, "PENDING_REVIEW");
  assert.equal(valid.value.verification_status, "SUBMITTED_NOT_VERIFIED");
  assert.equal(validateCommunityWorkflowItem("SERVICE_BEACON", {
    organization_name: "Community Food Network", website_url: "http://example.org", jurisdiction_code: "IN"
  }).ok, false);
});

test("submission rejects beneficiary and case data instead of storing it", () => {
  const result = validateCommunityWorkflowItem("SERVICE_BEACON", {
    organization_name: "Community Food Network", website_url: "https://example.org",
    jurisdiction_code: "IN", resident_name: "A person", case_notes: "Private details"
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /personal|case|sensitive/i);
});

test("public facility opt-in requires an explicit representative attestation", () => {
  const incomplete = validateCommunityWorkflowItem("PUBLIC_FACILITY_OPT_IN", {
    organization_name: "Public Library", website_url: "https://library.gov", jurisdiction_code: "IN"
  });
  assert.equal(incomplete.ok, false);
  const complete = validateCommunityWorkflowItem("PUBLIC_FACILITY_OPT_IN", {
    organization_name: "Public Library", website_url: "https://library.gov", jurisdiction_code: "IN",
    facility_address: "100 Main Street", facility_opt_in: true,
    authority_attestation: "I am authorized to request this public listing."
  });
  assert.equal(complete.ok, true);
});

test("service-gap surveys are structured and do not accept free-text case narratives", () => {
  const result = validateCommunityWorkflowItem("SERVICE_GAP_SURVEY", {
    jurisdiction_code: "IN", zip_code: "47620", service_category: "housing",
    gap_level: "HIGH", source_method: "COMMUNITY_SURVEY"
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.item_type, "SERVICE_GAP_SURVEY");
  assert.equal(validateCommunityWorkflowItem("SERVICE_GAP_SURVEY", {
    jurisdiction_code: "IN", zip_code: "47620", service_category: "housing",
    gap_level: "HIGH", source_method: "COMMUNITY_SURVEY", narrative: "My private situation"
  }).ok, false);
});

test("Crisis Watch requires source provenance and never accepts numerical scores", () => {
  const result = validateCommunityWorkflowItem("CRISIS_WATCH", {
    jurisdiction_code: "IN", source_id: "fema-disaster", source_url: "https://www.fema.gov/example",
    title: "Public emergency notice", summary: "Official public notice for residents.",
    published_at: "2026-12-27T12:00:00.000Z"
  });
  assert.equal(result.ok, true);
  assert.equal("score" in result.value, false);
  assert.equal(validateCommunityWorkflowItem("CRISIS_WATCH", {
    jurisdiction_code: "IN", source_id: "fema-disaster", source_url: "https://www.fema.gov/example",
    title: "Public emergency notice", summary: "Official public notice.", score: 88
  }).ok, false);
});

test("workflow endpoints fail closed when D1 or reviewer secrets are unavailable", async () => {
  const submit = await handleCommunityWorkflowRequest(new Request("https://worker.test/api/community/submissions", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ organization_name: "Food Network", website_url: "https://example.org", jurisdiction_code: "IN", services: ["food"] })
  }), {});
  assert.equal(submit.status, 503);
  const queue = await handleCommunityWorkflowRequest(new Request("https://worker.test/api/community/review-queue"), {});
  assert.equal(queue.status, 503);
});


test("community Beacon and facility routes are wired through the Worker entry point", async () => {
  const { handle } = await import("../src/index.mjs");
  const beacons = await handle(new Request("https://worker.test/api/community/beacons"), {});
  assert.equal(beacons.status, 503);
  const body = await beacons.json();
  assert.match(body.detail, /not configured/i);
});


test("submissions remain disabled by default and require two independent reviewer credentials", async () => {
  const request = new Request("https://worker.test/api/community/submissions", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ organization_name: "Food Network", website_url: "https://example.org", jurisdiction_code: "IN", zip_code: "47620", services: ["food"] })
  });
  const disabled = await handleCommunityWorkflowRequest(request.clone(), {});
  assert.equal(disabled.status, 503);
  const oneReviewer = await handleCommunityWorkflowRequest(request.clone(), {
    COMMUNITY_SUBMISSIONS_ENABLED: "true",
    COMMUNITY_REVIEWER_ONE_TOKEN: "a".repeat(40),
    COMMUNITY_REVIEWER_ONE_ID: "reviewer-a",
    GRANTS_DB: { prepare() { throw new Error("submission must not reach storage"); } }
  });
  assert.equal(oneReviewer.status, 503);
});

test("reviewer configuration rejects shared credentials and duplicate reviewer identities", async () => {
  const request = new Request("https://worker.test/api/community/review-queue");
  const response = await handleCommunityWorkflowRequest(request, {
    COMMUNITY_REVIEWER_ONE_TOKEN: "a".repeat(40),
    COMMUNITY_REVIEWER_TWO_TOKEN: "a".repeat(40),
    COMMUNITY_REVIEWER_ONE_ID: "reviewer-a",
    COMMUNITY_REVIEWER_TWO_ID: "reviewer-b"
  });
  assert.equal(response.status, 503);
  const duplicateIdentity = await handleCommunityWorkflowRequest(request, {
    COMMUNITY_REVIEWER_ONE_TOKEN: "a".repeat(40),
    COMMUNITY_REVIEWER_TWO_TOKEN: "b".repeat(40),
    COMMUNITY_REVIEWER_ONE_ID: "reviewer-a",
    COMMUNITY_REVIEWER_TWO_ID: "reviewer-a"
  });
  assert.equal(duplicateIdentity.status, 503);
});

test("nested personal identifiers and free-text narrative fields are rejected", () => {
  const nested = validateCommunityWorkflowItem("SERVICE_BEACON", {
    organization_name: "Community Food Network", website_url: "https://example.org",
    jurisdiction_code: "IN", zip_code: "47620", metadata: { resident: { full_name: "Private Person" } }
  });
  assert.equal(nested.ok, false);
  const narrative = validateCommunityWorkflowItem("SERVICE_BEACON", {
    organization_name: "Community Food Network", website_url: "https://example.org",
    jurisdiction_code: "IN", zip_code: "47620", contact: { personal_email: "person@example.org" }
  });
  assert.equal(narrative.ok, false);
});
