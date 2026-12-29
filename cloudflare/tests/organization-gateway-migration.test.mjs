import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

test("Lighthouse organization gateway migration is append-only and separates public organization facts from resident records", () => {
  const migration = readFileSync(new URL("../migrations/0013_lighthouse_organization_gateway.sql", import.meta.url), "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS lighthouse_organization_submissions/);
  assert.match(migration, /access_token_hash TEXT NOT NULL/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS lighthouse_organization_reviews/);
  assert.match(migration, /UNIQUE\(submission_id,reviewer_id,decision\)/);
  assert.match(migration, /lighthouse_organization_events_no_update/);
  assert.match(migration, /lighthouse_organization_events_no_delete/);
  assert.match(migration, /lighthouse_organization_reviews_no_update/);
  assert.match(migration, /lighthouse_organization_reviews_no_delete/);
  assert.match(migration, /REQUEST_CONFIRMATION/);
  assert.match(migration, /REJECT/);
  assert.match(migration, /RETIRE/);
});
