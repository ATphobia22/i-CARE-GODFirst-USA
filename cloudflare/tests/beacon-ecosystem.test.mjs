import assert from "node:assert/strict";
import test from "node:test";
import {
  BEACON_SOURCE_AUTHORITIES,
  INDIANA_BEACON_PACKAGE,
  transitionBeaconVerification,
  validateBeaconReferral,
  transitionReferral,
  handleBeaconEcosystemRequest
} from "../src/beacon-ecosystem.mjs";

test("source authority registry distinguishes official sources from partnerships", () => {
  assert.ok(BEACON_SOURCE_AUTHORITIES.some((source) => source.id === "usa-gov-benefit-finder"));
  assert.ok(BEACON_SOURCE_AUTHORITIES.every((source) => source.authority_type === "GOVERNMENT" || source.authority_type === "NONPROFIT_NETWORK"));
  assert.ok(INDIANA_BEACON_PACKAGE.resources.every((resource) => resource.partner_state === "NOT_PARTNERED"));
});

test("Indiana package preserves provider candidates as discovery-only until independently reviewed", () => {
  const candidates = INDIANA_BEACON_PACKAGE.resources.filter((resource) => resource.record_type === "PROVIDER_CANDIDATE");
  assert.ok(candidates.length > 0);
  assert.ok(candidates.every((resource) => resource.publication_state === "DISCOVERY_ONLY"));
  assert.ok(candidates.every((resource) => resource.verification_state === "NOT_VERIFIED"));
});

test("Beacon verification requires evidence and a distinct authorized human reviewer", () => {
  const current = { state: "PROVIDER_CONFIRMED", submitter_id: "submitter-1", reviewer_ids: ["reviewer-source"] };
  assert.equal(transitionBeaconVerification(current, { decision: "APPROVE_INDEPENDENT_REVIEW", actor_id: "reviewer-1", actor_role: "reviewer", evidence_url: "" }).ok, false);
  assert.equal(transitionBeaconVerification(current, { decision: "APPROVE_INDEPENDENT_REVIEW", actor_id: "submitter-1", actor_role: "reviewer", evidence_url: "https://agency.gov/service" }).ok, false);
  const approved = transitionBeaconVerification(current, { decision: "APPROVE_INDEPENDENT_REVIEW", actor_id: "reviewer-1", actor_role: "reviewer", evidence_url: "https://agency.gov/service" });
  assert.equal(approved.ok, true);
  assert.equal(approved.value.state, "INDEPENDENT_REVIEW_COMPLETE");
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
});

test("referral events enforce valid state transitions and partner identity", () => {
  const referral = { status: "SUBMITTED", partner_id: "partner-a" };
  assert.equal(transitionReferral(referral, { event: "ACCEPTED", partner_id: "partner-b", authorized: true }).ok, false);
  assert.equal(transitionReferral(referral, { event: "SERVICE_PROVIDED", partner_id: "partner-a", authorized: true }).ok, false);
  assert.equal(transitionReferral(referral, { event: "ACCEPTED", partner_id: "partner-a", authorized: true }).value.status, "ACCEPTED");
});

test("public Beacon endpoints expose the Indiana package without claiming partnerships", async () => {
  const response = await handleBeaconEcosystemRequest(new Request("https://worker.test/api/beacons/resources?state=IN"), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.state, "IN");
  assert.ok(body.resources.every((resource) => resource.partner_state === "NOT_PARTNERED"));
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
