import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const workflow = readFileSync(resolve(root, ".github/workflows/site-smoke.yml"), "utf8");
const cloudflareWorkflow = readFileSync(resolve(root, ".github/workflows/cloudflare.yml"), "utf8");
const workerWorkflow = cloudflareWorkflow;
const wranglerConfig = readFileSync(resolve(root, "cloudflare/wrangler.jsonc"), "utf8");
const cloudflareRunbook = readFileSync(resolve(root, "docs/enterprise/CLOUDFLARE-FREE-TIER-RUNBOOK.md"), "utf8");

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


test("Worker deploy applies D1 schema and seed before official Wrangler Action v4", () => {
  const migration = workerWorkflow.indexOf("name: Apply remote D1 migrations");
  const seed = workerWorkflow.indexOf("name: Generate and apply deterministic D1 seed");
  const deploy = workerWorkflow.indexOf("uses: cloudflare/wrangler-action@v4");
  assert.ok(migration >= 0 && seed > migration && deploy > seed);
  assert.ok(workerWorkflow.includes("command: deploy"));
  assert.ok(workerWorkflow.includes("workingDirectory: cloudflare"));
  assert.ok(workerWorkflow.includes("apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}"));
  assert.ok(workerWorkflow.includes("accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}"));
});

test("Worker observability redacts query strings before logs and traces are stored", () => {
  assert.ok(wranglerConfig.includes('"redact_query_string": true'));
  assert.ok(wranglerConfig.includes('"logs": {'));
  assert.ok(wranglerConfig.includes('"traces": {'));
});

test("main-only generated data persistence waits for both frontend and Python checks", () => {
  const refreshStart = workflow.indexOf("  refresh-generated-data:");
  const refreshJob = workflow.slice(refreshStart);
  assert.ok(refreshJob.includes("needs: [frontend, python]"));
});

test("Cloudflare runbook records free-tier ceilings, data contracts and live checks", () => {
  assert.ok(cloudflareRunbook.includes("100,000 requests/day"));
  assert.ok(cloudflareRunbook.includes("5 million rows read/day"));
  assert.ok(cloudflareRunbook.includes("100,000 rows written/day"));
  assert.ok(cloudflareRunbook.includes("/api/community/health"));
  assert.ok(cloudflareRunbook.includes("/api/usa/counties?state_fips=18"));
  assert.ok(cloudflareRunbook.includes("providers_loaded"));
  assert.ok(cloudflareRunbook.includes("CLOUDFLARE_DEPLOY_VIA_ACTIONS=true"));
});
