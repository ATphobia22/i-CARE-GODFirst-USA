// Cloudflare Workers + D1 entry point — i-CARE GODFirst Edition API v2.4.0.
import catalog from "../../site/data/catalog.json" with { type: "json" };
import jurisdictions from "../../site/data/jurisdictions.json" with { type: "json" };
import archive from "../../site/data/public-record-sources.json" with { type: "json" };
import { createHandler, importPublishedAudits } from "./handler.mjs";
import { handleCommunityRequest } from "./community.mjs";
import { handleCommunityWorkflowRequest } from "./community-workflows.mjs";
import { handleStewardRequest } from "./steward-help.mjs";
import { handleBeaconEcosystemRequest, expireBeaconRecords } from "./beacon-ecosystem.mjs";
import { handleInteroperabilityRequest, runInteroperabilityScheduledRefresh, runNwsNationalAlertRefresh } from "./interoperability.mjs";

const handler = createHandler({ catalog, archive, jurisdictions });

async function dispatch(request, env, ctx) {
  const pathname = new URL(request.url).pathname;
  const beacon = await handleBeaconEcosystemRequest(request, env);
  if (beacon) {
    if (request.method === "HEAD") return new Response(null, { status: beacon.status, headers: beacon.headers });
    return beacon;
  }
  if (pathname.startsWith("/v1/interoperability/")) {
    const origin = request.headers.get("Origin");
    const allowed = String(env.PUBLIC_ORIGIN || "").split(",").map((value) => value.trim()).filter(Boolean);
    const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": request.method === "GET" ? "public, max-age=60" : "no-store", "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Authorization, Content-Type" });
    if (origin && allowed.includes(origin)) headers.set("Access-Control-Allow-Origin", origin);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const result = await handleInteroperabilityRequest({ request, env });
    if (result) return new Response(request.method === "HEAD" ? null : JSON.stringify(result.body), { status: result.status, headers });
  }
  const steward = await handleStewardRequest(request, env);
  if (steward) return steward;
  if (/^\/(?:api|v1)\/community(?:\/|$)/.test(pathname)) {
    const workflow = await handleCommunityWorkflowRequest(request, env);
    if (workflow) {
      if (request.method === "HEAD") return new Response(null, { status: workflow.status, headers: workflow.headers });
      return workflow;
    }
    const community = await handleCommunityRequest(request, env);
    if (community) {
      if (request.method === "HEAD") return new Response(null, { status: community.status, headers: community.headers });
      return community;
    }
  }
  return handler.fetch(request, env, ctx);
}

// Back-compat exports for the existing test suite (tests/api.test.mjs).
export const handle = dispatch;
export { importPublishedAudits };

export default {
  fetch(request, env, ctx) {
    return dispatch(request, env, ctx);
  },
  scheduled(controller, env, ctx) {
    if (controller.cron === "*/15 * * * *") {
      ctx.waitUntil(runNwsNationalAlertRefresh(env).then((result) => console.log(JSON.stringify({ event: "nws_national_alert_refresh", ...result }))).catch((error) => console.error(JSON.stringify({ event: "nws_national_alert_refresh_failed", error: error?.name || "Error" }))));
      ctx.waitUntil(expireBeaconRecords(env).then((result) => console.log(JSON.stringify({ event: "beacon_expiry_run", ...result }))).catch((error) => console.error(JSON.stringify({ event: "beacon_expiry_failed", error: error?.name || "Error" }))));
      return;
    }
    handler.scheduled(controller, env, ctx);
    ctx.waitUntil(runInteroperabilityScheduledRefresh(env).then((result) => console.log(JSON.stringify({ event: "interoperability_scheduled_refresh", ...result }))).catch((error) => console.error(JSON.stringify({ event: "interoperability_scheduled_refresh_failed", error: error?.name || "Error" }))));
    ctx.waitUntil(expireBeaconRecords(env).then((result) => console.log(JSON.stringify({ event: "beacon_expiry_run", ...result }))).catch((error) => console.error(JSON.stringify({ event: "beacon_expiry_failed", error: error?.name || "Error" }))));
  },
};
