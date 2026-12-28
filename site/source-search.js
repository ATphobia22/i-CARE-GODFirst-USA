import { rankShard } from "./source-search-core.mjs";

const byId = (id) => document.getElementById(id);
const state = { index: null, cache: new Map(), running: false };

async function json(url) {
  const response = await fetch(url, { cache: "force-cache" });
  if (!response.ok) throw new Error("Static search artifact unavailable: " + url + " (" + response.status + ")");
  return response.json();
}

function setStatus(message, kind = "info") {
  const node = byId("source-search-status");
  node.textContent = message;
  node.dataset.kind = kind;
}

function makeOption(value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  return option;
}

function renderResults(results) {
  const container = byId("source-search-results");
  container.replaceChildren();
  if (!results.length) {
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.textContent = "No matching official-source records. Try a broader phrase or another jurisdiction.";
    container.append(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  for (const result of results) {
    const article = document.createElement("article");
    article.className = "source-result";
    const heading = document.createElement("h2");
    const link = document.createElement("a");
    let url;
    try { url = new URL(result.url); } catch { continue; }
    if (url.protocol !== "https:") continue;
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = result.name || result.id;
    heading.append(link);
    const meta = document.createElement("p");
    meta.className = "source-result-meta";
    meta.textContent = [
      result.jurisdiction_code,
      String(result.category || "source").replaceAll("_", " "),
      result.level || "listed",
      "relevance " + result.score.toFixed(3)
    ].join(" · ");
    const identity = document.createElement("p");
    identity.className = "source-result-id";
    identity.textContent = result.id;
    article.append(heading, meta, identity);
    fragment.append(article);
  }
  container.append(fragment);
}

async function runSearch() {
  if (state.running) return;
  const query = byId("source-search-query").value.trim();
  const jurisdiction = byId("source-search-jurisdiction").value;
  if (query.length < 2) {
    setStatus("Enter at least two characters to search the national source index.", "warning");
    byId("source-search-results").replaceChildren();
    return;
  }
  state.running = true;
  byId("source-search-submit").disabled = true;
  try {
    const codes = jurisdiction === "ALL"
      ? state.index.shards
      : jurisdiction === "FEDERAL"
        ? ["FEDERAL"]
        : ["FEDERAL", jurisdiction];
    const uniqueCodes = [...new Set(codes)];
    setStatus("Loading " + uniqueCodes.length + " static source shard(s) from Cloudflare Pages…");
    const shards = await Promise.all(uniqueCodes.map(async (code) => {
      if (!state.cache.has(code)) {
        const pending = json("./data/search/" + encodeURIComponent(code) + ".json")
          .catch((error) => {
            state.cache.delete(code);
            throw error;
          });
        state.cache.set(code, pending);
      }
      return state.cache.get(code);
    }));
    const ranked = shards.flatMap((shard) => rankShard(shard, query, { limit: 100, minimumScore: 0.015 }));
    ranked.sort((a, b) => b.score - a.score ||
      a.jurisdiction_code.localeCompare(b.jurisdiction_code) ||
      a.name.localeCompare(b.name));
    const results = ranked.slice(0, 50);
    renderResults(results);
    const model = [...new Set(shards.map((shard) => shard.model))].join(", ");
    setStatus(results.length + " relevant source record(s) · " + uniqueCodes.length +
      " shard(s) · " + state.index.docs + " indexed records · " + model +
      ". Search ranks source identity and relevance; it does not establish eligibility.", "success");
    const url = new URL(location.href);
    url.searchParams.set("q", query);
    url.searchParams.set("jurisdiction", jurisdiction);
    history.replaceState(null, "", url);
  } catch (error) {
    renderResults([]);
    setStatus(error.message || "National source search is unavailable.", "error");
  } finally {
    state.running = false;
    byId("source-search-submit").disabled = false;
  }
}

async function initialize() {
  try {
    state.index = await json("./data/search/index.json");
    if (state.index.schema !== "icare.search-index.v1" || !Array.isArray(state.index.shards)) {
      throw new Error("National source search index manifest is invalid.");
    }
    const select = byId("source-search-jurisdiction");
    select.replaceChildren(makeOption("ALL", "All U.S. jurisdictions"));
    select.append(makeOption("FEDERAL", "Federal sources"));
    for (const code of state.index.shards.filter((item) => item !== "FEDERAL").sort()) {
      select.append(makeOption(code, code + " sources"));
    }
    const params = new URLSearchParams(location.search);
    const requestedJurisdiction = params.get("jurisdiction") || "ALL";
    if ([...select.options].some((option) => option.value === requestedJurisdiction)) {
      select.value = requestedJurisdiction;
    }
    byId("source-search-query").value = params.get("q") || "";
    setStatus(state.index.docs + " indexed source records across " +
      state.index.shards.length + " federal/state shards. Select a jurisdiction or search all.");
    if (byId("source-search-query").value.length >= 2) await runSearch();
  } catch (error) {
    setStatus(error.message || "National source search index is unavailable.", "error");
  }
}

byId("source-search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  runSearch();
});
initialize();
