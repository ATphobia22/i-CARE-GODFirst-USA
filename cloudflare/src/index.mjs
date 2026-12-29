// Cloudflare Workers + D1 entry point — i-CARE GODFirst Edition API v2.4.0.
import catalog from "../../site/data/catalog.json" with { type: "json" };
import jurisdictions from "../../site/data/jurisdictions.json" with { type: "json" };
import archive from "../../site/data/public-record-sources.json" with { type: "json" };
import { createHandler, importPublishedAudits } from "./handler.mjs";
import { handleCommunityRequest } from "./community.mjs";
import { handleCommunityWorkflowRequest } from "./community-workflows.mjs";
import { handleStewardRequest } from "./steward-help.mjs";
import { handleBeaconEcosystemRequest, expireBeaconRecords } from "./beacon-ecosystem.mjs";
import { handleOrganizationGatewayRequest, expireOrganizationSubmissions } from "./organization-gateway.mjs";
import { handleSemanticReasonRequest } from "./semantic-reason.mjs";

const handler = createHandler({ catalog, archive, jurisdictions });

async function dispatch(request, env, ctx) {
  const pathname = new URL(request.url).pathname;
  const semantic = await handleSemanticReasonRequest(request);
  if (semantic) {
    if (request.method === "HEAD") return new Response(null, { status: semantic.status, headers: semantic.headers });
    return semantic;
  }
  const organizations = await handleOrganizationGatewayRequest(request, env);
  if (organizations) {
    if (request.method === "HEAD") return new Response(null, { status: organizations.status, headers: organizations.headers });
    return organizations;
  }
  const beacon = await handleBeaconEcosystemRequest(request, env);
  if (beacon) {
    if (request.method === "HEAD") return new Response(null, { status: beacon.status, headers: beacon.headers });
    return beacon;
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

export const handle = dispatch;
export { importPublishedAudits };

export default {
  fetch(request, env, ctx) {
    return dispatch(request, env, ctx);
  },
  scheduled(controller, env, ctx) {
    handler.scheduled(controller, env, ctx);
    if (ctx?.waitUntil) {
      ctx.waitUntil(expireBeaconRecords(env).then((result) => {
        console.log(JSON.stringify({ event: "beacon_expiry_run", ...result }));
      }).catch((error) => {
        console.error(JSON.stringify({ event: "beacon_expiry_failed", error: error?.name || "Error" }));
      }));
      ctx.waitUntil(expireOrganizationSubmissions(env).then((result) => {
        console.log(JSON.stringify({ event: "lighthouse_organization_expiry_run", ...result }));
      }).catch((error) => {
        console.error(JSON.stringify({ event: "lighthouse_organization_expiry_failed", error: error?.name || "Error" }));
      }));
    }
  },
};
