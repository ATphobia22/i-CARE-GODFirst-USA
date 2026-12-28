import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../site/api-client.js", import.meta.url), "utf8");

function boot(config = {
  schema: "tristate.backend-config.v1",
  api_base_url: "https://tri-state-grants-api.atphobia22.workers.dev"
}) {
  const calls = [];
  const window = {};
  const fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url) === "./data/backend.json") {
      return { ok: true, status: 200, json: async () => config };
    }
    return {
      ok: true, status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ status: "ready", path: String(url) })
    };
  };
  vm.runInNewContext(source, { window, fetch, URL, Headers, Response, console });
  return { api: window.GODFirstApi, calls };
}

test("API client loads the single backend configuration before issuing requests", async () => {
  const { api, calls } = boot();
  const result = await api.get("/readyz");
  assert.equal(result.status, "ready");
  assert.equal(calls[0].url, "./data/backend.json");
  assert.equal(calls[1].url, "https://tri-state-grants-api.atphobia22.workers.dev/readyz");
  assert.equal(calls[1].init.cache, "no-store");
});

test("API client preserves query strings and request methods", async () => {
  const { api, calls } = boot();
  await api.request("/api/usa/IN/opportunities?limit=1", {
    method: "GET",
    headers: { "x-client": "dashboard" }
  });
  assert.equal(calls[1].url, "https://tri-state-grants-api.atphobia22.workers.dev/api/usa/IN/opportunities?limit=1");
  assert.equal(calls[1].init.headers.get("x-client"), "dashboard");
});

test("API client rejects cross-origin and protocol-relative routes", async () => {
  const { api } = boot();
  await assert.rejects(api.request("https://attacker.example/collect"), /same-origin API path/);
  await assert.rejects(api.request("//attacker.example/collect"), /same-origin API path/);
});

test("API client rejects malformed or insecure backend configuration", async () => {
  for (const config of [
    { schema: "wrong", api_base_url: "https://tri-state-grants-api.atphobia22.workers.dev" },
    { schema: "tristate.backend-config.v1", api_base_url: "http://tri-state-grants-api.atphobia22.workers.dev" },
    { schema: "tristate.backend-config.v1", api_base_url: "https://user:pass@example.com" },
    { schema: "tristate.backend-config.v1", api_base_url: "https://example.com/path" }
  ]) {
    const { api } = boot(config);
    await assert.rejects(api.get("/readyz"), /Invalid national API configuration/);
  }
});
