import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const care = readFileSync(new URL("../../site/care.html", import.meta.url), "utf8");
const gateway = readFileSync(new URL("../../site/churches.html", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../../site/index.html", import.meta.url), "utf8");

test("public Care page uses qualitative reach reflection and does not display source totals", () => {
  assert.match(care, /id="cov-status"/);
  assert.doesNotMatch(care, /id="cov-count"|id="cov-nearest"/);
  for (const metric of ["808 entries", "620 human-verified", "2,112 source rows", "1,306 records", "61 beacons across 22 towns"]) {
    assert.equal(care.includes(metric), false);
  }
});

test("Church and Ministry Gateway is reachable from public navigation", () => {
  assert.match(care, /href="\\.\\/churches\\.html"/);
  assert.match(dashboard, /href="\\.\\/churches\\.html"/);
});

test("organization registration uses the configured national API client and explicit review disclosures", () => {
  assert.match(gateway, /GODFirstApi\\.request\\("\\/api\\/organizations\\/submissions"/);
  assert.match(gateway, /two distinct reviewers and a separate publisher/);
  assert.match(gateway, /Help is never conditioned on belief/);
  assert.match(gateway, /Do not enter a staff member's personal details/);
});
