// Tests for steward-help + document-validation using a MOCK AI binding.
// A mock proves handler logic only (routing, guardrails, fallback,
// budget/cache gates) — it proves nothing about the live model. Live
// verification is the deployed endpoint check recorded in
// docs/enterprise/RESEARCH-DEEPSEEK-FILERISE-FEED-2026-12-28.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleStewardRequest, staticClassify, estimateNeurons, STEWARD_MODEL } from "../src/steward-help.mjs";
import { validateDocumentMetadata, authorizeDocumentOperation } from "../src/document-validation.mjs";

const post = (path, body) => new Request(`https://api.example${path}`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});
const mockAI = (response) => ({ AI: { run: async (model) => {
  assert.equal(model, STEWARD_MODEL);
  assert.ok(!model.includes("deepseek"), "paid DeepSeek must never be used");
  return { response };
} } });

test("static classifier routes grant and crisis questions", () => {
  assert.equal(staticClassify("How do I apply for a grant?"), "find_grants");
  assert.equal(staticClassify("someone is in crisis and may hurt themselves"), "crisis_support");
  assert.equal(staticClassify("do we qualify, are we eligible?"), "eligibility_question");
});

test("mock AI classification returns canned guidance, never eligibility", async () => {
  const res = await handleStewardRequest(
    post("/api/steward/help", { question: "where is food help near us" }),
    mockAI('{"category":"beacons_help"}'),
  );
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.category, "beacons_help");
  assert.equal(body.eligibility_verified, false);
  assert.equal(body.evidence_label, "DERIVED");
  assert.equal(body.ai.used, true);
});

test("AI output outside taxonomy falls back to static", async () => {
  const res = await handleStewardRequest(
    post("/api/steward/help", { question: "grant funding for our town" }),
    mockAI('{"category":"you_are_eligible"}'),
  );
  const body = await res.json();
  assert.equal(body.category, "find_grants");
  assert.equal(body.ai.used, false);
  assert.equal(body.ai.fallback, "static_keyword_classifier");
});

test("missing AI binding fails open to static, model UNAVAILABLE", async () => {
  const res = await handleStewardRequest(post("/api/steward/help", { question: "when is the deadline due" }), {});
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.category, "deadlines_dates");
  assert.equal(body.ai.model, "UNAVAILABLE");
});

test("AI throwing (over free quota) fails open to static", async () => {
  const env = { AI: { run: async () => { throw new Error("quota"); } } };
  const res = await handleStewardRequest(post("/api/steward/help", { question: "how does this work, what is icare" }), env);
  const body = await res.json();
  assert.equal(body.ai.used, false);
  assert.equal(body.ai.reason, "ai_unavailable_or_over_free_quota");
});

test("input caps and beneficiary protections", async () => {
  const long = await handleStewardRequest(post("/api/steward/help", { question: "x".repeat(801) }), {});
  assert.equal(long.status, 400);
  const ssn = await handleStewardRequest(post("/api/steward/help", { question: "my ssn is 123-45-6789 grant" }), {});
  assert.equal(ssn.status, 400);
});

test("neuron estimate is small against the 10,000/day free allocation", () => {
  assert.ok(estimateNeurons(800) < 10);
});

test("document metadata validation: good, traversal, double-ext, share expiry", () => {
  assert.equal(validateDocumentMetadata({ filename: "budget.pdf", content_type: "application/pdf", size_bytes: 1234 }).ok, true);
  assert.equal(validateDocumentMetadata({ filename: "../etc/passwd.pdf", content_type: "application/pdf", size_bytes: 1 }).ok, false);
  assert.equal(validateDocumentMetadata({ filename: "invoice.exe.pdf", content_type: "application/pdf", size_bytes: 1 }).ok, false);
  assert.equal(validateDocumentMetadata({ filename: "a.pdf", content_type: "text/html", size_bytes: 1 }).ok, false);
  assert.equal(validateDocumentMetadata({ filename: "a.pdf", content_type: "application/pdf", size_bytes: 999999999 }).ok, false);
  const far = new Date(Date.now() + 90 * 86400000).toISOString();
  assert.equal(validateDocumentMetadata({ filename: "a.pdf", content_type: "application/pdf", size_bytes: 1, share_expires_at: far }).ok, false);
});

test("authorization consistency: every operation checked", () => {
  assert.equal(authorizeDocumentOperation("download", ["read"]).ok, true);
  assert.equal(authorizeDocumentOperation("delete", ["read"]).ok, false);
  assert.equal(authorizeDocumentOperation("move", ["read", "create"]).ok, false);
  assert.equal(authorizeDocumentOperation("move", ["read", "create", "manage"]).ok, true);
  assert.equal(authorizeDocumentOperation("share", ["read", "manage"]).ok, false);
  assert.equal(authorizeDocumentOperation("bogus", ["read"]).ok, false);
});
