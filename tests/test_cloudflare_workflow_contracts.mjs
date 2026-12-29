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
const workerSecretSync = readFileSync(resolve(root, "cloudflare/scripts/sync-worker-secrets.mjs"), "utf8");
const workerSecretValidation = readFileSync(resolve(root, "cloudflare/scripts/worker-secrets.mjs"), "utf8");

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
  assert.ok(refreshJob.includes("if: ${{ github.event_name == 'push' && github.ref == 'refs/heads/main' && github.actor != 'github-actions[bot]' }}"));
  assert.ok(refreshJob.includes("permissions:\n      contents: write"));
  assert.ok(refreshJob.includes("git push origin HEAD:main"));
});

test("Worker bundle verification triggers when imported jurisdiction data changes", () => {
  assert.ok(cloudflareWorkflow.split("site/data/jurisdictions.json").length - 1 >= 2);
});


test("Worker deploy applies the ordered D1 migrations and deterministic seed before Wrangler CLI deployment", () => {
  const migration = workerWorkflow.indexOf("name: Apply remote D1 migrations and deterministic seed");
  const deploy = workerWorkflow.indexOf("name: Deploy Worker");
  assert.ok(migration >= 0 && deploy > migration);
  assert.ok(workerWorkflow.includes("npx wrangler d1 migrations apply GRANTS_DB --remote"));
  assert.ok(workerWorkflow.includes("npx wrangler d1 execute GRANTS_DB --remote --file=generated/seed.sql"));
  assert.ok(workerWorkflow.includes("run: npx wrangler deploy"));
  assert.ok(workerWorkflow.includes("CLOUDFLARE_API_TOKEN"));
  assert.ok(workerWorkflow.includes("CLOUDFLARE_ACCOUNT_ID"));
  assert.ok(workerWorkflow.includes("vars.CLOUDFLARE_DEPLOY_VIA_ACTIONS == 'true'"));
});

test("production deploy synchronizes reviewer secrets atomically and defaults submissions off", () => {
  const config = workerWorkflow.slice(workerWorkflow.indexOf("name: Configure D1-backed community workflow credentials safely"));
  assert.ok(config.includes("secrets.COMMUNITY_REVIEWER_ONE_TOKEN"));
  assert.ok(config.includes("secrets.COMMUNITY_REVIEWER_TWO_TOKEN"));
  assert.ok(config.includes("secrets.COMMUNITY_REVIEWER_ONE_ID"));
  assert.ok(config.includes("secrets.COMMUNITY_REVIEWER_TWO_ID"));
  assert.ok(config.includes("secrets.COMMUNITY_REVIEWER_ONE_JURISDICTIONS"));
  assert.ok(config.includes("secrets.COMMUNITY_REVIEWER_TWO_JURISDICTIONS"));
  assert.ok(workerSecretValidation.includes("if (any && !complete)"));
  assert.ok(workerSecretValidation.includes("one[0] === two[0]"));
  assert.ok(workerSecretValidation.includes("one[1] === two[1]"));
  assert.ok(workerSecretValidation.includes('COMMUNITY_SUBMISSIONS_ENABLED: "false"'));
  assert.ok(workerSecretValidation.includes('env.SUBMISSIONS_REQUESTED === "true"'));
  assert.ok(config.includes("node scripts/sync-worker-secrets.mjs"));
  assert.ok(workerSecretSync.includes('"secret", "bulk"'));
  assert.ok(workerSecretValidation.includes("buildWorkerSecretPayload"));
  assert.ok(workerSecretSync.includes("unlinkSync(file)"));
  assert.ok(config.includes("/api/community/health"));
});

test("Workers Builds deployment lane is followed by live Worker and D1 API verification", () => {
  const sync = workerWorkflow.slice(workerWorkflow.indexOf("  sync_worker_secrets:"), workerWorkflow.indexOf("  live_smoke:"));
  const smoke = workerWorkflow.slice(workerWorkflow.indexOf("  live_smoke:"));
  assert.ok(sync.includes("needs: verify"));
  assert.ok(sync.includes("CLOUDFLARE_API_TOKEN"));
  assert.ok(sync.includes("node scripts/sync-worker-secrets.mjs"));
  assert.ok(workerSecretSync.includes('"secret", "bulk"'));
  assert.ok(smoke.includes("needs: [verify, sync_worker_secrets]"));
  assert.ok(workerWorkflow.includes("  sync_worker_secrets:"));
  assert.ok(workerWorkflow.includes("vars.CLOUDFLARE_DEPLOY_VIA_ACTIONS != 'true'"));
  assert.ok(smoke.includes("vars.CLOUDFLARE_DEPLOY_VIA_ACTIONS != 'true'"));
  assert.ok(smoke.includes("healthz"));
  assert.ok(smoke.includes("readyz"));
  assert.ok(smoke.includes("version"));
  assert.ok(smoke.includes("api/usa/states"));
  assert.ok(smoke.includes("api/usa/research/ledger"));
  assert.ok(smoke.includes("api/community/health"));
  assert.ok(smoke.includes("api/community/beacons"));
  assert.ok(smoke.includes('ledger.get("eligibility_verified") is False') && smoke.includes('"eligibility_verified": False'));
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
