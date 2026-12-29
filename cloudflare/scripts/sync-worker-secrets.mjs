import { execFileSync } from "node:child_process";
import { unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildWorkerSecretPayload } from "./worker-secrets.mjs";

if (!process.env.CLOUDFLARE_API_TOKEN || !process.env.CLOUDFLARE_ACCOUNT_ID) {
  console.log("Cloudflare API credentials are not configured; Worker secret synchronization is skipped. Public read routes remain deployable and moderation remains fail-closed.");
  process.exit(0);
}

const values = buildWorkerSecretPayload(process.env);
const file = join(tmpdir(), "icare-worker-secrets-" + process.pid + ".json");
writeFileSync(file, JSON.stringify(values), { encoding: "utf8", mode: 0o600, flag: "wx" });

try {
  execFileSync("npx", ["wrangler", "secret", "bulk", file], {
    stdio: "inherit",
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" }
  });
  console.log(JSON.stringify({
    reviewer_configuration: values.COMMUNITY_REVIEWER_ONE_ID ? "configured" : "not-configured",
    submissions_enabled: values.COMMUNITY_SUBMISSIONS_ENABLED === "true"
  }));
} finally {
  unlinkSync(file);
}
