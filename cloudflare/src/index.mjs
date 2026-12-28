// Cloudflare Workers + D1 entry point — i-CARE GODFirst Edition API v2.4.0.
import catalog from "../../site/data/catalog.json" with { type: "json" };
import jurisdictions from "../../site/data/jurisdictions.json" with { type: "json" };
import archive from "../../site/data/public-record-sources.json" with { type: "json" };
import { createHandler, importPublishedAudits } from "./handler.mjs";
import { handleCommunityRequest } from "./community.mjs";
import { handleCommunityWorkflowRequest } from "./community-workflows.mjs";
import { flushCommunityBeaconOutbox } from "./community-beacon-sync.mjs";

const handler = createHandler({ catalog, archive, jurisdictions });

async function dispatch(request, env, ctx) {
  const pathname = new URL(request.url).pathname;
  if (/^\/(?:api|v1)\/community(?:\/|$)/.test(pathname)) {
    const workflow = await handleCommunityWorkflowRequest(request, env);
    if (workflow) {
      if ((pathname === "/api/community/reviews" || pathname === "/v1/community/reviews") &&
          workflow.status === 201 && ctx?.waitUntil) {
        ctx.waitUntil(flushCommunityBeaconOutbox(env).catch((error) => {
          console.error(JSON.stringify({ event: "community_beacon_sync_failed", error: error?.name || "Error" }));
        }));
      }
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
    handler.scheduled(controller, env, ctx);
    ctx.waitUntil(flushCommunityBeaconOutbox(env).catch((error) => {
      console.error(JSON.stringify({ event: "community_beacon_sync_failed", error: error?.name || "Error" }));
    }));
  },
};
