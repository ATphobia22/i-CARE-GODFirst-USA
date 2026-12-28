import assert from "node:assert/strict";
import test from "node:test";
import { flushCommunityBeaconOutbox } from "../src/community-beacon-sync.mjs";

function fakeDatabase(rows) {
  const updates = [];
  return {
    updates,
    prepare(sql) {
      const statement = {
        sql,
        async first() { return { count: rows.filter((row) => row.status === "PENDING").length }; },
        bind(...args) {
          return {
            sql, args,
            async all() { return { results: rows }; },
            async first() { return { count: rows.filter((row) => row.status === "PENDING").length }; },
            async run() { updates.push({ sql, args }); return { success: true }; }
          };
        }
      };
      return statement;
    }
  };
}

test("Beacon outbox is inert until national API endpoint and shared secret are configured", async () => {
  const result = await flushCommunityBeaconOutbox({ GRANTS_DB: fakeDatabase([]) });
  assert.deepEqual(result, { status:"NOT_CONFIGURED", delivered:0, pending:null });
});

test("Beacon outbox delivers records and marks the event sent", async () => {
  const db = fakeDatabase([{
    id:"outbox-1", workflow_item_id:"beacon-1", attempts:0,
    payload_json:JSON.stringify({ workflow_id:"beacon-1", approval_status:"APPROVED" })
  }]);
  let captured;
  const result = await flushCommunityBeaconOutbox({
    GRANTS_DB:db, NATIONAL_PROVIDER_API_URL:"https://api.example.org/",
    COMMUNITY_BEACON_SYNC_TOKEN:"s".repeat(48)
  }, async (url, options) => {
    captured={url,options};
    return new Response(JSON.stringify({status:"PUBLISHED"}),{status:200});
  }, new Date("2026-12-28T12:00:00.000Z"));
  assert.equal(result.delivered,1);
  assert.equal(captured.url,"https://api.example.org/v1/internal/community/beacons");
  assert.equal(captured.options.headers["x-community-beacon-sync-token"],"s".repeat(48));
  assert.match(db.updates[0].sql,/status='SENT'/);
  assert.equal(db.updates[0].args[1],"outbox-1");
});

test("transient national API failures are retried with bounded exponential backoff", async () => {
  const db = fakeDatabase([{
    id:"outbox-2", workflow_item_id:"beacon-2", attempts:2,
    payload_json:JSON.stringify({workflow_id:"beacon-2",approval_status:"APPROVED"})
  }]);
  const result = await flushCommunityBeaconOutbox({
    GRANTS_DB:db, NATIONAL_PROVIDER_API_URL:"https://api.example.org/",
    COMMUNITY_BEACON_SYNC_TOKEN:"s".repeat(48)
  }, async () => new Response("unavailable",{status:503}), new Date("2026-12-28T12:00:00.000Z"));
  assert.equal(result.delivered,0);
  assert.match(db.updates[0].sql,/attempts=\?,next_attempt_at/);
  assert.equal(db.updates[0].args[0],3);
  assert.equal(db.updates[0].args[1],"2026-12-28T12:08:00.000Z");
});
