import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const workflow = readFileSync(resolve(root, ".github/workflows/site-smoke.yml"), "utf8");
const pythonStart = workflow.indexOf("  python:");
const refreshStart = workflow.indexOf("  refresh-generated-data:");

test("site verification workflow has read-only default repository permissions", () => {
  assert.match(workflow, /^permissions:\\s*\\n  contents: read$/m);
});

test("pull-request verification cannot push generated files to main", () => {
  assert.ok(pythonStart >= 0);
  const pythonJob = workflow.slice(pythonStart, refreshStart > pythonStart ? refreshStart : undefined);
  assert.doesNotMatch(pythonJob, /permissions:\\s*\\n\\s+contents:\\s*write/);
  assert.match(pythonJob, /Check generated outputs on pull requests/);
  assert.match(pythonJob, /github\\.event_name == 'pull_request'/);
  assert.doesNotMatch(pythonJob, /git push origin HEAD:main/);
});

test("generated data writes are isolated to the main-branch refresh job", () => {
  assert.ok(refreshStart > pythonStart);
  const refreshJob = workflow.slice(refreshStart);
  assert.match(refreshJob, /if:\\s*\\$\\{\\{\\s*github\\.event_name == 'push' && github\\.ref == 'refs\\/heads\\/main'\\s*\\}\\}/);
  assert.match(refreshJob, /permissions:\\s*\\n\\s+contents: write/);
  assert.match(refreshJob, /git push origin HEAD:main/);
});
