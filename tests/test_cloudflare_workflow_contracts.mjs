import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const workflow = readFileSync(resolve(root, ".github/workflows/site-smoke.yml"), "utf8");
const cloudflareWorkflow = readFileSync(resolve(root, ".github/workflows/cloudflare.yml"), "utf8");

test("site verification workflow defaults to read-only repository permissions", () => {
  assert.ok(workflow.includes("permissions:\n  contents: read"));
});

test("pull-request verification cannot push generated files to main", () => {
  const pythonStart = workflow.indexOf("  python:");
  const refreshStart = workflow.indexOf("  refresh-generated-data:");
  assert.ok(pythonStart >= 0);
  assert.ok(refreshStart > pythonStart);
  const pythonJob = workflow.slice(pythonStart, refreshStart);
  assert.ok(!pythonJob.includes("contents: write"));
  assert.ok(pythonJob.includes("Check generated outputs on pull requests"));
  assert.ok(pythonJob.includes("if: ${{ github.event_name == 'pull_request' }}"));
  assert.ok(!pythonJob.includes("git push origin HEAD:main"));
});

test("generated data writes are isolated to the main-branch refresh job", () => {
  const refreshStart = workflow.indexOf("  refresh-generated-data:");
  assert.ok(refreshStart >= 0);
  const refreshJob = workflow.slice(refreshStart);
  assert.ok(refreshJob.includes("if: ${{ github.event_name == 'push' && github.ref == 'refs/heads/main' }}"));
  assert.ok(refreshJob.includes("permissions:\n      contents: write"));
  assert.ok(refreshJob.includes("git push origin HEAD:main"));
});

test("Worker bundle verification triggers when imported jurisdiction data changes", () => {
  assert.ok(cloudflareWorkflow.split("site/data/jurisdictions.json").length - 1 >= 2);
});
