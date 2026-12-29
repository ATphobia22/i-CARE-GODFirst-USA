import assert from "node:assert/strict";
import test from "node:test";
import {
  handleOrganizationGatewayRequest,
  transitionOrganizationSubmission,
  validateOrganizationSubmission
} from "../src/organization-gateway.mjs";

const valid = {
  organization_name: "Grace Community Pantry",
  organization_type: "CHURCH",
  website: "https://example.org/",
  public_email: "help@example.org",
  public_phone: "+18125550123",
  public_address: "100 Main Street",
  city: "Mount Vernon",
  jurisdiction_code: "IN",
  postal_code: "47620",
  service_categories: ["FOOD", "FAMILY_SUPPORT"],
  service_area: "Posey County",
  public_description: "Community food and family support information.",
  public_listing_consent: true,
  accuracy_attestation: true,
  no_beneficiary_data: true
};

test("organization registration accepts public organization facts and excludes person-level fields", () => {
  assert.equal(validateOrganizationSubmission(valid).ok, true);
  assert.equal(validateOrganizationSubmission({ ...valid, contact_person: "Jane Doe" }).ok, false);
  assert.equal(validateOrganizationSubmission({ ...valid, public_listing_consent: false }).ok, false);
  assert.equal(validateOrganizationSubmission({ ...valid, website: "http://example.org" }).ok, false);
});

test("organization review requires two distinct reviewers and a separate publisher", () => {
  const base = { id: "org-1", status: "SUBMITTED" };
  const first = transitionOrganizationSubmission(base, {
    reviewer_role: "reviewer", reviewer_id: "reviewer-1", decision: "VERIFY_SOURCE",
    evidence_url: "https://example.org/about", evidence_summary: "Official identity confirmed."
  });
  assert.equal(first.value.status, "SOURCE_VERIFIED");
  const sameReviewer = transitionOrganizationSubmission({ ...base, status: "SOURCE_VERIFIED" }, {
    reviewer_role: "reviewer", reviewer_id: "reviewer-1", decision: "CONFIRM_PROVIDER",
    evidence_url: "https://example.org/services", evidence_summary: "Provider details confirmed."
  }, [{ reviewer_id: "reviewer-1", reviewer_role: "reviewer", decision: "VERIFY_SOURCE" }]);
  assert.equal(sameReviewer.ok, false);
  const second = transitionOrganizationSubmission({ ...base, status: "SOURCE_VERIFIED" }, {
    reviewer_role: "reviewer", reviewer_id: "reviewer-2", decision: "CONFIRM_PROVIDER",
    evidence_url: "https://example.org/services", evidence_summary: "Provider details confirmed."
  }, [{ reviewer_id: "reviewer-1", reviewer_role: "reviewer", decision: "VERIFY_SOURCE" }]);
  assert.equal(second.value.status, "PROVIDER_CONFIRMED");
  const publisher = transitionOrganizationSubmission({ ...base, status: "PROVIDER_CONFIRMED" }, {
    reviewer_role: "publisher", reviewer_id: "publisher-1", decision: "APPROVE_INDEPENDENT_REVIEW",
    evidence_url: "https://example.org/contact", evidence_summary: "Independent review approved."
  }, [
    { reviewer_id: "reviewer-1", reviewer_role: "reviewer", decision: "VERIFY_SOURCE" },
    { reviewer_id: "reviewer-2", reviewer_role: "reviewer", decision: "CONFIRM_PROVIDER" }
  ]);
  assert.equal(publisher.value.status, "INDEPENDENT_REVIEW_COMPLETE");
});

test("publisher cannot publish before independent approval", () => {
  const result = transitionOrganizationSubmission({ id: "org-1", status: "INDEPENDENT_REVIEW_COMPLETE" }, {
    reviewer_role: "publisher", reviewer_id: "publisher-1", decision: "PUBLISH",
    evidence_url: "https://example.org", evidence_summary: "Ready."
  }, [
    { reviewer_id: "reviewer-1", reviewer_role: "reviewer", decision: "VERIFY_SOURCE" },
    { reviewer_id: "reviewer-2", reviewer_role: "reviewer", decision: "CONFIRM_PROVIDER" }
  ]);
  assert.equal(result.ok, false);
});

test("organization API returns a controlled 503 until D1 is configured", async () => {
  const response = await handleOrganizationGatewayRequest(new Request("https://worker.test/api/organizations"), {});
  assert.equal(response.status, 503);
});

test("review queue requires a configured reviewer credential and returns only authorized pending submissions", async () => {
  const db = { lastSql: "", prepare(sql) { this.lastSql = sql; return { bind() { return { async all() { return { results: [] }; } }; } }; } };
  const env = {
    GRANTS_DB: db,
    BEACON_VERIFICATION_REVIEWER_ONE_TOKEN: "reviewer-one-token-with-more-than-32-characters",
    BEACON_VERIFICATION_REVIEWER_ONE_ID: "reviewer-one",
    BEACON_VERIFICATION_REVIEWER_ONE_JURISDICTIONS: "IN,IL",
    BEACON_VERIFICATION_REVIEWER_TWO_TOKEN: "reviewer-two-token-with-more-than-32-characters",
    BEACON_VERIFICATION_REVIEWER_TWO_ID: "reviewer-two",
    BEACON_VERIFICATION_REVIEWER_TWO_JURISDICTIONS: "IN,IL",
    BEACON_VERIFICATION_PUBLISHER_TOKEN: "publisher-token-with-more-than-32-characters",
    BEACON_VERIFICATION_PUBLISHER_ID: "publisher-one",
    BEACON_VERIFICATION_PUBLISHER_JURISDICTIONS: "IN,IL"
  };
  const denied = await handleOrganizationGatewayRequest(new Request("https://worker.test/api/organizations/review-queue"), env);
  assert.equal(denied.status, 401);
  const allowed = await handleOrganizationGatewayRequest(new Request("https://worker.test/api/organizations/review-queue", {
    headers: { Authorization: "Bearer " + env.BEACON_VERIFICATION_REVIEWER_ONE_TOKEN }
  }), env);
  assert.equal(allowed.status, 200);
  const body = await allowed.json();
  assert.equal(body.reviewer_role, "reviewer");
  assert.deepEqual(body.jurisdiction_scope, ["IN", "IL"]);
  assert.deepEqual(body.submissions, []);
  assert.match(db.lastSql || "", /ORDER BY CASE status/);
});

test("reviewers can request updated confirmation and publishers can reject or retire only after independent review", () => {
  const prior = [
    { reviewer_id: "reviewer-1", reviewer_role: "reviewer", decision: "VERIFY_SOURCE" },
    { reviewer_id: "reviewer-2", reviewer_role: "reviewer", decision: "CONFIRM_PROVIDER" }
  ];
  const request = transitionOrganizationSubmission({ id: "org-2", status: "PUBLISHED" }, {
    reviewer_role: "reviewer", reviewer_id: "reviewer-1", decision: "REQUEST_CONFIRMATION",
    evidence_url: "https://example.org/contact", evidence_summary: "Current contact details require confirmation."
  }, prior);
  assert.equal(request.value.status, "NEEDS_CONFIRMATION");
  const rejected = transitionOrganizationSubmission({ id: "org-2", status: "PROVIDER_CONFIRMED" }, {
    reviewer_role: "publisher", reviewer_id: "publisher-1", decision: "REJECT",
    evidence_url: "https://example.org/about", evidence_summary: "The organization identity could not be validated."
  }, prior);
  assert.equal(rejected.value.status, "REJECTED");
  const retired = transitionOrganizationSubmission({ id: "org-2", status: "PUBLISHED" }, {
    reviewer_role: "publisher", reviewer_id: "publisher-1", decision: "RETIRE",
    evidence_url: "https://example.org/contact", evidence_summary: "Organization requested removal from the public directory."
  }, prior);
  assert.equal(retired.value.status, "RETIRED");
  const invalidReject = transitionOrganizationSubmission({ id: "org-2", status: "PROVIDER_CONFIRMED" }, {
    reviewer_role: "publisher", reviewer_id: "publisher-1", decision: "REJECT",
    evidence_url: "https://example.org/about", evidence_summary: "Not enough reviews."
  }, prior.slice(0, 1));
  assert.equal(invalidReject.ok, false);
});
