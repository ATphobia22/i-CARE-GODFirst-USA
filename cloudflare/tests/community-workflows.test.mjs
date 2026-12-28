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
    organization_name: "Public Library", website_url: "https://library.gov", jurisdiction_code: "IN", zip_code: "47620",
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


class WorkflowD1 {
  constructor() {
    this.items = new Map();
    this.reviews = [];
    this.outbox = [];
  }
  prepare(sql) {
    const db = this;
    return {
      sql,
      bind(...args) {
        return {
          sql, args,
          async first() {
            if (sql.includes("FROM community_workflow_items WHERE id=?")) {
              const item = db.items.get(args[0]);
              if (!item) return null;
              if (sql.includes("SELECT review_status")) return { review_status: item.review_status };
              return item;
            }
            return null;
          },
          async all() {
            if (sql.includes("FROM community_workflow_items") && sql.includes("jurisdiction_code IN")) {
              const allowed = new Set(args);
              return { results: [...db.items.values()].filter((item) =>
                item.review_status === "PENDING_REVIEW" && allowed.has(item.jurisdiction_code)) };
            }
            if (sql.includes("FROM community_workflow_items") && sql.includes("item_type=?")) {
              return { results: [...db.items.values()].filter((item) =>
                item.item_type === args[0] && item.review_status === "APPROVED" &&
                (!item.expires_at || Date.parse(item.expires_at) > Date.now())) };
            }
            return { results: [] };
          },
          async run() { return { success: true }; }
        };
      }
    };
  }
  async batch(statements) {
    for (const statement of statements) {
      const { sql, args } = statement;
      if (sql.startsWith("INSERT INTO community_workflow_items")) {
        const [id,item_type,jurisdiction_code,zip_code,item_json,submitter_id] = args;
        this.items.set(id, { id,item_type,jurisdiction_code,zip_code,item_json,submitter_id,
          review_status:"PENDING_REVIEW",created_at:"2026-12-28T00:00:00.000Z",published_at:null,expires_at:null });
      } else if (sql.startsWith("INSERT INTO community_workflow_reviews")) {
        const [id,item_id,reviewer_id,reviewer_role,decision,evidence_url,notes] = args;
        if (this.reviews.some((row) => row.item_id === item_id && row.reviewer_id === reviewer_id)) {
          throw new Error("duplicate reviewer");
        }
        this.reviews.push({ id,item_id,reviewer_id,reviewer_role,decision,evidence_url,notes });
      } else if (sql.startsWith("UPDATE community_workflow_items")) {
        const item = this.items.get(args[args.length - 1]);
        const reviews = this.reviews.filter((row) => row.item_id === item.id);
        if (reviews.some((row) => row.decision === "REJECT")) item.review_status = "REJECTED";
        else if (reviews.filter((row) => row.decision === "APPROVE" && row.reviewer_role === "reviewer").length >= 2) {
          item.review_status = "APPROVED";
          item.published_at = "2026-12-28T00:00:00.000Z";
          item.expires_at = "2027-03-28T00:00:00.000Z";
        }
      } else if (sql.startsWith("INSERT OR IGNORE INTO community_beacon_sync_outbox")) {
        const itemId = args[1];
        const item = this.items.get(itemId);
        if (item?.review_status === "APPROVED") this.outbox.push({
          id:args[0],workflow_item_id:itemId,
          carriesIndependentEvidence:sql.includes("'review_evidence'") && sql.includes("evidence_url")
        });
      }
    }
  }
}

const enabledWorkflowEnv = (db, overrides = {}) => ({
  GRANTS_DB: db,
  COMMUNITY_SUBMISSIONS_ENABLED: "true",
  COMMUNITY_REVIEWER_ONE_TOKEN: "reviewer-one-secret-value-000000000000",
  COMMUNITY_REVIEWER_ONE_ID: "reviewer-one",
  COMMUNITY_REVIEWER_ONE_JURISDICTIONS: "IN",
  COMMUNITY_REVIEWER_TWO_TOKEN: "reviewer-two-secret-value-000000000000",
  COMMUNITY_REVIEWER_TWO_ID: "reviewer-two",
  COMMUNITY_REVIEWER_TWO_JURISDICTIONS: "IN",
  COMMUNITY_SUBMISSION_LIMITER: { async limit() { return { success:true }; } },
  ...overrides
});

async function submitBeacon(env, jurisdiction = "IN") {
  return handleCommunityWorkflowRequest(new Request("https://worker.test/api/community/submissions", {
    method:"POST", headers:{"content-type":"application/json"},
    body:JSON.stringify({
      organization_name:"Community Food Network", website_url:"https://example.org/",
      jurisdiction_code:jurisdiction, zip_code:jurisdiction === "IL" ? "62999" : "47620", services:["food","utilities"],
      public_contact_phone:"812-555-0100", public_contact_email:"referrals@example.org"
    })
  }),env);
}

async function reviewBeacon(env, itemId, token, decision = "APPROVE") {
  return handleCommunityWorkflowRequest(new Request("https://worker.test/api/community/reviews", {
    method:"POST", headers:{"content-type":"application/json",authorization:"Bearer "+token},
    body:JSON.stringify({item_id:itemId,decision,evidence_url:"https://example.org/verification",notes:"Official organization information reviewed."})
  }),env);
}

test("submitter identity cannot be used as reviewer identity", async () => {
  const db = new WorkflowD1();
  const initialEnv = enabledWorkflowEnv(db);
  const submitted = await submitBeacon(initialEnv);
  assert.equal(submitted.status,202);
  const submission = await submitted.json();
  const env = enabledWorkflowEnv(db,{
    COMMUNITY_REVIEWER_ONE_ID:submission.submitter_reference
  });
  const response = await reviewBeacon(env,submission.reference,env.COMMUNITY_REVIEWER_ONE_TOKEN);
  assert.equal(response.status,403);
});

test("two distinct reviewer approvals are required before Beacon publication", async () => {
  const db = new WorkflowD1();
  const env = enabledWorkflowEnv(db);
  const submitted = await submitBeacon(env);
  assert.equal(submitted.status,202);
  const { reference } = await submitted.json();
  const first = await reviewBeacon(env,reference,env.COMMUNITY_REVIEWER_ONE_TOKEN);
  assert.equal(first.status,201);
  assert.equal((await first.json()).status,"PENDING_REVIEW");
  const duplicate = await reviewBeacon(env,reference,env.COMMUNITY_REVIEWER_ONE_TOKEN);
  assert.equal(duplicate.status,409);
  const second = await reviewBeacon(env,reference,env.COMMUNITY_REVIEWER_TWO_TOKEN);
  assert.equal(second.status,201);
  assert.equal((await second.json()).status,"APPROVED");
  assert.equal(db.outbox.length,1);
  assert.equal(db.outbox[0].carriesIndependentEvidence,true);
});

test("administrator credentials cannot substitute for an independent reviewer approval", async () => {
  const db = new WorkflowD1();
  const env = enabledWorkflowEnv(db,{
    COMMUNITY_REVIEW_ADMIN_TOKEN:"community-admin-secret-value-000000000",
    COMMUNITY_REVIEW_ADMIN_ID:"community-admin",
    COMMUNITY_REVIEW_ADMIN_JURISDICTIONS:"IN"
  });
  const submitted = await submitBeacon(env);
  const { reference } = await submitted.json();
  const response = await reviewBeacon(env,reference,env.COMMUNITY_REVIEW_ADMIN_TOKEN);
  assert.equal(response.status,403);
});

test("service Beacon pillar and access safeguards are explicit", () => {
  const result = validateCommunityWorkflowItem("SERVICE_BEACON", {
    organization_name:"Community Church", website_url:"https://example.org",
    jurisdiction_code:"IN", services:["food"], pillar:"mercy"
  });
  assert.equal(result.ok,true);
  assert.equal(result.value.pillar,"mercy");
  assert.equal(result.value.faith_participation_policy,"VOLUNTARY_ONLY");
  assert.equal(result.value.service_access_policy,"NO_RELIGIOUS_TEST_OR_WORSHIP_REQUIREMENT");
});

test("sensitive resident fields are rejected regardless of camelCase or punctuation", () => {
  const result = validateCommunityWorkflowItem("SERVICE_BEACON", {
    organization_name:"Community Church", website_url:"https://example.org",
    jurisdiction_code:"IN", services:["food"], residentName:"Private person"
  });
  assert.equal(result.ok,false);
  assert.match(result.error,/personal|case|sensitive/i);
});


test("reviewer decisions are restricted to the reviewer's configured jurisdictions", async () => {
  const db = new WorkflowD1();
  const env = enabledWorkflowEnv(db, {
    COMMUNITY_REVIEWER_ONE_JURISDICTIONS: "IL",
    COMMUNITY_REVIEWER_TWO_JURISDICTIONS: "IN"
  });
  const submitted = await submitBeacon(env);
  assert.equal(submitted.status, 202);
  const { reference } = await submitted.json();
  const outOfScope = await reviewBeacon(env, reference, env.COMMUNITY_REVIEWER_ONE_TOKEN);
  assert.equal(outOfScope.status, 403);
  const inScope = await reviewBeacon(env, reference, env.COMMUNITY_REVIEWER_TWO_TOKEN);
  assert.equal(inScope.status, 201);
});


test("review queues return only submissions inside the authenticated reviewer jurisdiction scope", async () => {
  const db = new WorkflowD1();
  const env = enabledWorkflowEnv(db, {
    COMMUNITY_REVIEWER_ONE_JURISDICTIONS: "IL",
    COMMUNITY_REVIEWER_TWO_JURISDICTIONS: "IN"
  });
  assert.equal((await submitBeacon(env, "IN")).status, 202);
  assert.equal((await submitBeacon(env, "IL")).status, 202);

  const illinoisQueue = await handleCommunityWorkflowRequest(new Request(
    "https://worker.test/api/community/review-queue",
    { headers:{ authorization:"Bearer " + env.COMMUNITY_REVIEWER_ONE_TOKEN } }
  ), env);
  assert.equal(illinoisQueue.status, 200);
  const illinois = await illinoisQueue.json();
  assert.equal(illinois.items.length, 1);
  assert.equal(illinois.items[0].jurisdiction_code, "IL");

  const indianaQueue = await handleCommunityWorkflowRequest(new Request(
    "https://worker.test/api/community/review-queue",
    { headers:{ authorization:"Bearer " + env.COMMUNITY_REVIEWER_TWO_TOKEN } }
  ), env);
  assert.equal(indianaQueue.status, 200);
  const indiana = await indianaQueue.json();
  assert.equal(indiana.items.length, 1);
  assert.equal(indiana.items[0].jurisdiction_code, "IN");
});
