"use strict";
/* Public read-only backend adapter. All network requests share GODFirstApi. */
(function () {
  let status = "Static audited snapshot";
  const api = window.GODFirstApi;
  const configReady = api ? api.configuration().catch(() => null) : Promise.resolve(null);
  const staticFetch = path => fetch(path, { cache: "no-store" });
  const label = message => {
    status = message;
    const element = document.getElementById("backend-status");
    if (element) element.textContent = message;
  };

  async function apiGet(path) {
    if (!api) {
      label("Shared API client unavailable — showing saved official-source snapshot");
      return null;
    }
    await configReady;
    try {
      return await api.get(path, { signal: AbortSignal.timeout(7000) });
    } catch {
      label("Worker API unavailable — showing saved official-source snapshot");
      return null;
    }
  }

  window.grantBackend = Object.freeze({
    get mode() { return status; },
    async getCatalog() {
      const data = await apiGet("/v1/catalog");
      if (data?.counties?.length === 9 && data.programs?.length >= 100) {
        label("Live Cloudflare Worker/D1 catalog connected · eligibility requires agency review");
        return { ok: true, json: async () => data };
      }
      label("Static audited catalog · live Worker/D1 API not connected");
      return staticFetch("./data/catalog.json");
    },
    async getAudit() {
      const data = await apiGet("/v1/audits/latest?limit=250");
      if (Array.isArray(data?.checks) && data.checks.length) {
        const links = {}, changes = [];
        for (const item of [...data.checks].reverse()) {
          links[item.url] = {
            status: item.state,
            http_status: item.http_status,
            checked_at: item.checked_at,
            fingerprint: item.content_sha256
          };
          if (item.changed || ["MISSING", "BLOCKED", "UNAVAILABLE", "REDIRECT", "PARTIAL"].includes(item.state)) {
            changes.push({
              type: item.changed ? "CONTENT_CHANGED_REVIEW_REQUIRED" : "SOURCE_ACCESS_REVIEW_REQUIRED",
              url: item.url,
              note: "Backend state: " + item.state
            });
          }
        }
        return {
          ok: true,
          json: async () => ({
            schema: "tristate.audit.backend.v1",
            last_run: data.last_run?.completed_at || "",
            links,
            changes,
            note: "Backend HTTP audit does not verify eligibility"
          })
        };
      }
      return staticFetch("./data/audit.json");
    },
    async getDiscovery() {
      const data = await apiGet("/v1/discover?limit=200");
      if (!Array.isArray(data?.items) || !data.items.length) return null;
      return data.items
        .filter(item =>
          /^grantsgov:\d+$/.test(String(item.id)) &&
          /^https:\/\/www\.grants\.gov\/search-results-detail\/\d+$/.test(String(item.source_url || ""))
        )
        .map(item => ({
          id: String(item.id).split(":")[1],
          title: item.title,
          agencyName: item.agency,
          closeDate: item.closes_at || null,
          checked: item.last_seen_at,
          source_url: item.source_url
        }));
    }
  });

  document.addEventListener("DOMContentLoaded", () => label(status));
})();
