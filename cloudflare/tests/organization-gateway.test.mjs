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
