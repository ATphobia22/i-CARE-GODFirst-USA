(() => {
  "use strict";

  const CONFIG_PATH = "./data/backend.json";
  const CONFIG_SCHEMA = "tristate.backend-config.v1";
  let configuration = null;

  async function loadConfiguration() {
    if (!configuration) {
      configuration = fetch(CONFIG_PATH, { cache: "no-store", headers: { Accept: "application/json" } })
        .then(async (response) => {
          if (!response.ok) throw new Error("National API configuration unavailable (" + response.status + ")");
          const config = await response.json();
          if (!config || config.schema !== CONFIG_SCHEMA ||
              typeof config.api_base_url !== "string") {
            throw new Error("Invalid national API configuration");
          }
          let base;
          try { base = new URL(config.api_base_url); }
          catch { throw new Error("Invalid national API configuration"); }
          if (base.protocol !== "https:" || base.username || base.password ||
              base.search || base.hash || base.pathname !== "/" ||
              base.hostname.endsWith(".pages.dev") ||
              base.hostname.endsWith(".github.io")) {
            throw new Error("Invalid national API configuration");
          }
          return Object.freeze({ baseUrl: base.origin });
        })
        .catch((error) => {
          configuration = null;
          throw error;
        });
    }
    return configuration;
  }

  function routeUrl(baseUrl, path) {
    if (typeof path !== "string" || !path.startsWith("/") ||
        path.startsWith("//") || path.includes("\\") ||
        /[\u0000-\u001f]/.test(path)) {
      throw new TypeError("A same-origin API path beginning with / is required");
    }
    const target = new URL(path, baseUrl);
    if (target.origin !== baseUrl || target.username || target.password) {
      throw new TypeError("A same-origin API path is required");
    }
    return target.href;
  }

  async function url(path) {
    const config = await loadConfiguration();
    return routeUrl(config.baseUrl, path);
  }

  async function request(path, init = {}) {
    const target = await url(path);
    const headers = new Headers(init.headers || {});
    if (!headers.has("Accept")) headers.set("Accept", "application/json");
    return fetch(target, {
      ...init,
      headers,
      cache: init.cache || "no-store",
      redirect: "error"
    });
  }

  async function get(path, init = {}) {
    const response = await request(path, { ...init, method: "GET" });
    if (!response.ok) {
      let detail = "";
      try {
        const body = await response.clone().json();
        detail = typeof body.detail === "string" ? ": " + body.detail : "";
      } catch {}
      throw new Error("National API request failed (" + response.status + ")" + detail);
    }
    return response.json();
  }

  window.GODFirstApi = Object.freeze({
    configuration: loadConfiguration,
    url,
    request,
    get,
    health: () => get("/healthz"),
    readiness: () => get("/readyz"),
    version: () => get("/version"),
    discoveries: () => get("/v1/interoperability/discoveries?limit=30"),
    communityContext: (state) => {
      if (typeof state !== "string" || !/^[A-Z]{2}$/.test(state)) throw new TypeError("A two-letter state code is required");
      return get("/v1/interoperability/context?state=" + encodeURIComponent(state));
    }
  });
})();
