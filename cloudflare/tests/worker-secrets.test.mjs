import test from "node:test";
import assert from "node:assert/strict";
import { buildWorkerSecretPayload } from "../scripts/worker-secrets.mjs";

const base = {
  REVIEWER_ONE_TOKEN: "one-".padEnd(40, "a"),
  REVIEWER_TWO_TOKEN: "two-".padEnd(40, "b"),
  REVIEWER_ONE_ID: "reviewer-one",
  REVIEWER_TWO_ID: "reviewer-two",
  REVIEWER_ONE_JURISDICTIONS: "GA,AL",
  REVIEWER_TWO_JURISDICTIONS: "TN,NC",
  SUBMISSIONS_REQUESTED: "true"
};

test("community submissions default off when no independent reviewer credentials exist", () => {
  assert.deepEqual(buildWorkerSecretPayload({}), {
    COMMUNITY_SUBMISSIONS_ENABLED: "false"
  });
});

test("complete independent reviewer credentials enable submissions only when explicitly requested", () => {
  const secrets = buildWorkerSecretPayload(base);
  assert.equal(secrets.COMMUNITY_SUBMISSIONS_ENABLED, "true");
  assert.equal(secrets.COMMUNITY_REVIEWER_ONE_ID, "reviewer-one");
  assert.equal(secrets.COMMUNITY_REVIEWER_TWO_ID, "reviewer-two");
  assert.equal(secrets.COMMUNITY_REVIEWER_ONE_JURISDICTIONS, "GA,AL");
  assert.equal(secrets.COMMUNITY_REVIEWER_TWO_JURISDICTIONS, "TN,NC");
  assert.equal(secrets.COMMUNITY_REVIEWER_ONE_TOKEN, base.REVIEWER_ONE_TOKEN);
  assert.equal(secrets.COMMUNITY_REVIEWER_TWO_TOKEN, base.REVIEWER_TWO_TOKEN);
});

test("reviewer credentials may be provisioned while public submissions remain disabled", () => {
  const secrets = buildWorkerSecretPayload({ ...base, SUBMISSIONS_REQUESTED: "false" });
  assert.equal(secrets.COMMUNITY_SUBMISSIONS_ENABLED, "false");
  assert.equal(secrets.COMMUNITY_REVIEWER_ONE_TOKEN, base.REVIEWER_ONE_TOKEN);
});

test("partial reviewer configuration is rejected", () => {
  assert.throws(() => buildWorkerSecretPayload({
    REVIEWER_ONE_TOKEN: base.REVIEWER_ONE_TOKEN,
    REVIEWER_ONE_ID: base.REVIEWER_ONE_ID
  }), /configured together/);
});

test("duplicate reviewer identities or tokens are rejected", () => {
  assert.throws(() => buildWorkerSecretPayload({ ...base, REVIEWER_TWO_TOKEN: base.REVIEWER_ONE_TOKEN }), /distinct/);
  assert.throws(() => buildWorkerSecretPayload({ ...base, REVIEWER_TWO_ID: base.REVIEWER_ONE_ID }), /distinct/);
});

test("invalid reviewer jurisdiction scopes are rejected", () => {
  assert.throws(() => buildWorkerSecretPayload({ ...base, REVIEWER_ONE_JURISDICTIONS: "GA,XX" }), /jurisdiction scopes/);
  assert.throws(() => buildWorkerSecretPayload({ ...base, REVIEWER_TWO_JURISDICTIONS: "TN,TN" }), /jurisdiction scopes/);
});

test("optional review administrator must be distinct and jurisdiction scoped", () => {
  const secrets = buildWorkerSecretPayload({
    ...base,
    REVIEW_ADMIN_TOKEN: "admin-".padEnd(40, "c"),
    REVIEW_ADMIN_ID: "review-admin",
    REVIEW_ADMIN_JURISDICTIONS: "GA,TN"
  });
  assert.equal(secrets.COMMUNITY_REVIEW_ADMIN_ID, "review-admin");
  assert.equal(secrets.COMMUNITY_REVIEW_ADMIN_JURISDICTIONS, "GA,TN");
  assert.equal(secrets.COMMUNITY_SUBMISSIONS_ENABLED, "true");
  assert.throws(() => buildWorkerSecretPayload({
    ...base,
    REVIEW_ADMIN_TOKEN: base.REVIEWER_ONE_TOKEN,
    REVIEW_ADMIN_ID: "review-admin",
    REVIEW_ADMIN_JURISDICTIONS: "GA"
  }), /distinct/);
});

test("federal connector secrets are synchronized only when supplied and validated",()=>{
 const values=buildWorkerSecretPayload({DATA_GOV_API_KEY:"data-key-123",NOAA_CDO_TOKEN:"noaa-token-123",SAM_API_KEY:"sam-key-123",CENSUS_API_KEY:"census-key-123",USGS_API_KEY:"usgs-key-123",SYNC_ADMIN_TOKEN:"sync-admin-token-12345678901234567890"});
 assert.equal(values.DATA_GOV_API_KEY,"data-key-123");assert.equal(values.NOAA_CDO_TOKEN,"noaa-token-123");assert.equal(values.SAM_API_KEY,"sam-key-123");assert.equal(values.CENSUS_API_KEY,"census-key-123");assert.equal(values.USGS_API_KEY,"usgs-key-123");assert.equal(values.SYNC_ADMIN_TOKEN,"sync-admin-token-12345678901234567890");
 assert.equal(buildWorkerSecretPayload({}).DATA_GOV_API_KEY,undefined);
 assert.throws(()=>buildWorkerSecretPayload({SYNC_ADMIN_TOKEN:"short"}),/at least 32/);
 assert.throws(()=>buildWorkerSecretPayload({SAM_API_KEY:" "}),/trimmed secret/);
});
