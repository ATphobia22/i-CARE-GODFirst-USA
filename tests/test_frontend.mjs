import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const page = readFileSync(resolve(root, "site/catalog.html"), "utf8");
const communityPage = readFileSync(resolve(root, "site/community.html"), "utf8");
const dashboardPage = readFileSync(resolve(root, "site/index.html"), "utf8");
const catalog = JSON.parse(readFileSync(resolve(root, "site/data/catalog.json"), "utf8"));
const audit = JSON.parse(readFileSync(resolve(root, "site/data/audit.json"), "utf8"));
const serviceWorker = readFileSync(resolve(root, "site/service-worker.js"), "utf8");
const commandSource = readFileSync(resolve(root, "site/command-center.js"), "utf8");
const commandCss = readFileSync(resolve(root, "site/command-center.css"), "utf8");
const recordRegistry = JSON.parse(readFileSync(resolve(root, "site/data/public-record-sources.json"), "utf8"));
const recordAudit = JSON.parse(readFileSync(resolve(root, "site/data/public-records-audit.json"), "utf8"));
const recordSource = readFileSync(resolve(root, "site/public-records.js"), "utf8");
const apiClientSource = readFileSync(resolve(root, "site/api-client.js"), "utf8");
const backendClientSource = readFileSync(resolve(root, "site/backend-client.js"), "utf8");
const grantMatrixSource = readFileSync(resolve(root, "site/us-grant-matrix.js"), "utf8");
const jurisdictionSource = readFileSync(resolve(root, "site/jurisdictions.js"), "utf8");
const jurisdictionsData = JSON.parse(readFileSync(resolve(root, "site/data/jurisdictions.json"), "utf8"));
new vm.Script(jurisdictionSource, { filename: "site/jurisdictions.js" });
new vm.Script(recordSource, { filename: "site/public-records.js" });
new vm.Script(commandSource, { filename: "site/command-center.js" });
function extractInlineScripts(markup) {
  const source = String(markup);
  const lower = source.toLowerCase();
  const scripts = [];
  const openToken = "<script";
  const closeToken = "</script";
  const isTagBoundary = character =>
    character === ">" || character === " " || character === "\t" ||
    character === "\n" || character === "\r" || character === "\f";
  let cursor = 0;

  while (cursor < source.length) {
    const openStart = lower.indexOf(openToken, cursor);
    if (openStart < 0) break;
    const openNameEnd = openStart + openToken.length;
    if (!isTagBoundary(lower.charAt(openNameEnd))) {
      cursor = openNameEnd;
      continue;
    }

    const openEnd = source.indexOf(">", openNameEnd);
    if (openEnd < 0) break;
    const closeStart = lower.indexOf(closeToken, openEnd + 1);
    if (closeStart < 0) break;
    const closeNameEnd = closeStart + closeToken.length;
    if (!isTagBoundary(lower.charAt(closeNameEnd))) {
      cursor = closeNameEnd;
      continue;
    }

    const closeEnd = source.indexOf(">", closeNameEnd);
    if (closeEnd < 0) break;
    const script = source.slice(openEnd + 1, closeStart);
    if (script.trim().length > 0) scripts.push(script);
    cursor = closeEnd + 1;
  }

  return scripts;
}
const dashboardRuntimeScripts = extractInlineScripts(dashboardPage);
const dashboardRuntimeScript = dashboardRuntimeScripts.find(script =>
  script.includes("async function load(){") && script.includes("function initMap(){")
);
assert.ok(dashboardRuntimeScript, "Expected the national dashboard runtime script");
new vm.Script(dashboardRuntimeScript, { filename: "site/index.html#dashboard-runtime" });

const inlineScripts = extractInlineScripts(page);
const catalogAppSource = inlineScripts.find(script => script.includes("let catalog=null"));
const nationalAppSource = inlineScripts.find(script => script.includes("All-state catalog tools"));
assert.equal(inlineScripts.length, 2, "Catalog page must load both catalog and national application scripts");
assert.ok(catalogAppSource, "Expected grant catalog application script");
assert.ok(nationalAppSource, "Expected national state-package application script");
new vm.Script(catalogAppSource, { filename: "site/catalog.html#grant-catalog" });
new vm.Script(nationalAppSource, { filename: "site/catalog.html#national-state-tools" });

class Element {
  constructor(tag = "div", id = "") {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.value = "";
    this.children = [];
    this.events = new Map();
    this.attrs = {};
    this.dataset = {};
    this.style = {};
    this.hidden = false;
    this.innerHTML = "";
    this.textContent = "";
    this.classList = {
      values: new Set(),
      add: name => this.classList.values.add(name),
      remove: name => this.classList.values.delete(name),
      toggle: (name, yes) => yes ? this.classList.values.add(name) : this.classList.values.delete(name),
      contains: name => this.classList.values.has(name)
    };
  }
  addEventListener(event, fn) {
    this.events.set(event, [...(this.events.get(event) || []), fn]);
  }
  dispatch(event) {
    for (const fn of this.events.get(event) || []) fn({ type: event, target: this });
  }
  appendChild(node) { this.children.push(node); return node; }
  append(...nodes) { nodes.forEach(node => this.appendChild(node)); }
  replaceChildren(...nodes) { this.children = nodes; }
  cloneNode() { const out = new Element(this.tagName, this.id); out.value = this.value; out.textContent = this.textContent; return out; }
  setAttribute(name, value) { this.attrs[name] = value; }
  removeAttribute(name) { delete this.attrs[name]; }
  scrollIntoView() {}
  focus() {}
  remove() {}
  click() { this.dispatch("click"); }
}

async function createApp() {
  const elements = new Map();
  const tags = new Map();
  for (const match of page.matchAll(/<([a-z][a-z0-9-]*)\b[^>]*?\bid="([^"]+)"[^>]*>/gi)) {
    const [, tag, id] = match;
    const el = new Element(tag, id);
    const value = match[0].match(/\bvalue="([^"]*)"/);
    if (value) el.value = value[1];
    if (/\bhidden\b/.test(match[0])) el.hidden = true;
    elements.set(id, el);
    tags.set(id, tag);
  }
  const tabs = [];
  for (const match of page.matchAll(/<button\b[^>]*class="tab[^"]*"[^>]*data-tab="([^"]+)"/g)) {
    const el = new Element("button");
    el.dataset.tab = match[1];
    tabs.push(el);
  }
  assert.equal(tabs.length, 8);
  elements.get("doc-type").value = "City / town";
  const drafts = [...tags].filter(([id, tag]) => id.startsWith("doc-") && ["input", "textarea"].includes(tag)).map(([id]) => elements.get(id));
  const requests = [], downloads = [], alerts = [], blobs = [], errors = [];
  const stored = new Map();
  const DocumentURL = class extends URL {};
  DocumentURL.createObjectURL = blob => { blobs.push(blob); return "blob:smoke/" + blobs.length; };
  DocumentURL.revokeObjectURL = () => {};
  const body = new Element("body");
  const originalAppendChild = body.appendChild.bind(body);
  body.appendChild = el => {
    if (el.tagName === "A") el.click = () => downloads.push({ filename: el.download, href: el.href, blob: blobs[blobs.length - 1] });
    return originalAppendChild(el);
  };
  const document = {
    body,
    createElement: tag => new Element(tag),
    getElementById: id => elements.get(id) || null,
    querySelector: selector => elements.get(selector.slice(1)) || null,
    querySelectorAll: selector => selector === ".tab" ? tabs : selector === "#view-draft input,#view-draft textarea" ? drafts : []
  };
  const localStorage = {
    setItem: (key, value) => stored.set(key, value),
    getItem: key => stored.get(key) || null
  };
  const windowListeners = new Map();
  const window = {
    print: () => { window.printed = true; },
    confirm: () => true,
    localStorage,
    document,
    addEventListener: (name, callback) => {
      const listeners = windowListeners.get(name) || [];
      listeners.push(callback);
      windowListeners.set(name, listeners);
    },
    dispatchEvent: event => {
      for (const callback of windowListeners.get(event.type) || []) callback(event);
      return true;
    }
  };
  const fetch = async url => {
    requests.push(url);
    if (url === "./data/catalog.json") return { ok: true, json: async () => catalog };
    if (url === "./data/jurisdictions.json") return { ok: true, json: async () => jurisdictionsData };
    if (url === "./data/public-record-sources.json") return {ok: true, json: async () => recordRegistry};
    if (url === "./data/public-records-audit.json") return {ok: true, json: async () => recordAudit};
    if (url.startsWith("./data/audit.json")) return { ok: true, json: async () => audit };
    return { ok: false, json: async () => ({}) };
  };
  const context = vm.createContext({
    document, window, navigator: {}, location: { protocol: "http:", search: "", hash: "", href: "http://localhost/" },
    fetch, URL: DocumentURL, URLSearchParams, Blob, Option: function (text, value) {
      const option = new Element("option");
      option.textContent = text;
      option.value = value;
      return option;
    },
    localStorage, alert: text => alerts.push(text),
    console: { error: (...args) => errors.push(args.map(String).join(" ")) },
    setTimeout: () => 0
  });
  vm.runInContext(commandSource, context, { timeout: 5000 });
  vm.runInContext(recordSource, context, { timeout: 5000 });
  vm.runInContext(jurisdictionSource, context, { timeout: 5000 });
  vm.runInContext(catalogAppSource, context, { timeout: 5000 });
  vm.runInContext(nationalAppSource, context, { timeout: 5000 });
  await new Promise(done => setImmediate(done));
  await new Promise(done => setImmediate(done));
  return { elements, tabs, requests, downloads, alerts, blobs, errors, context, stored, windowListeners };
}

test("all dynamic frontend consumers route through the single validated backend configuration", () => {
  new vm.Script(apiClientSource, { filename: "site/api-client.js" });
  assert.match(dashboardPage, /<script src="\.\/api-client\.js"><\/script>/);
  assert.match(page, /<script src="\.\/api-client\.js"><\/script>/);
  assert.match(backendClientSource, /window\.GODFirstApi/);
  assert.match(backendClientSource, /api\.get\(/);
  assert.doesNotMatch(backendClientSource, /fetch\(api\s*\+/);
  assert.match(communityPage, /<script src="\.\/api-client\.js"><\/script>/);
  assert.match(readFileSync(resolve(root, "site/us-grant-matrix.html"), "utf8"), /<script src="\.\/api-client\.js"><\/script>/);
  assert.match(grantMatrixSource, /GODFirstApi\.request\(/);
  assert.doesNotMatch(grantMatrixSource, /https:\/\/tri-state-grants-api\.atphobia22\.workers\.dev/);
  assert.match(communityPage, /GODFirstApi\.request\(/);
  assert.doesNotMatch(communityPage, /const API=["']https:\/\//);
  assert.match(dashboardRuntimeScript, /GODFirstApi\.readiness\(\)/);
  assert.match(dashboardRuntimeScript, /GODFirstApi\.get\(["']\/api\/community\/health["']\)/);
  assert.doesNotMatch(dashboardRuntimeScript, /https:\/\/tri-state-grants-api\.atphobia22\.workers\.dev/);
  assert.match(serviceWorker, /\.\/api-client\.js/);
});

test("dashboard map and core registry initialize before optional Beacon data", () => {
  const start = dashboardRuntimeScript.indexOf("async function load(){");
  const end = dashboardRuntimeScript.indexOf("async function loadOptionalDashboardData", start);
  assert.ok(start >= 0 && end > start);
  const load = dashboardRuntimeScript.slice(start, end);
  assert.ok(load.includes("Promise.allSettled"));
  assert.ok(load.indexOf("initMap()") < load.indexOf("Promise.allSettled"));
  assert.ok(load.indexOf("initMap()") < load.indexOf("loadFaithBeacons()"));
  assert.ok(!load.includes("faith-beacons.json"));
  assert.ok(dashboardRuntimeScript.includes("data/care/verified-beacons.json"));
  assert.ok(dashboardRuntimeScript.includes("website_status"));
  assert.ok(dashboardRuntimeScript.includes("website-verified Beacons"));
  assert.ok(dashboardRuntimeScript.includes("const rows=filtered"));
  assert.ok(!dashboardRuntimeScript.includes("filtered.slice(0,30)"));
  assert.ok(dashboardRuntimeScript.includes("consumerProjection(DATA.faithBeacons||[])"));
  assert.ok(dashboardRuntimeScript.includes("GODFirstApi.readiness()"));
});

test("inline script extraction handles uppercase tags and script attributes", () => {
  const markup = '<SCRIPT defer>window.uppercase = true;</SCRIPT \t\n data-extra="1"><script type="text/javascript">window.attributed = true;</script>';
  assert.deepEqual(extractInlineScripts(markup), [
    "window.uppercase = true;",
    "window.attributed = true;"
  ]);
});

test("dashboard and grant catalog remain distinct application entry points", () => {
  const catalogTabs = [...page.matchAll(/<button\b[^>]*class="tab[^"]*"[^>]*data-tab="([^"]+)"/g)];
  const dashboardTabs = [...dashboardPage.matchAll(/<button\b[^>]*class="tab[^"]*"[^>]*data-tab="([^"]+)"/g)];
  assert.equal(catalogTabs.length, 8, "grant catalog owns the eight-tab interaction suite");
  assert.equal(dashboardTabs.length, 0, "national dashboard is a separate entry point");
  assert.match(dashboardPage, /catalog\.html/, "dashboard must retain a route to the grant catalog");
});

test("catalog, static links and scripts have safe basic structure", () => {
  assert.equal(catalog.counties.length, 9);
  assert.equal(new Set(catalog.counties.map(c => c.fips)).size, 9);
  assert.equal(catalog.programs.length, 101);
  for (const record of catalog.programs) {
    for (const key of ["official", "documents"]) {
      assert.equal(new URL(record[key]).protocol, "https:", record.id + " " + key);
    }
  }
  for (const resource of catalog.resources) assert.equal(new URL(resource.url).protocol, "https:");
  assert.match(serviceWorker, /\.\/data\/catalog\.json/);
  assert.match(serviceWorker, /\.\/jurisdictions\.js/);
  assert.match(serviceWorker, /\.\/data\/jurisdictions\.json/);
  assert.equal(jurisdictionsData.jurisdictions.length, 120);
  assert.match(serviceWorker, /\.\/data\/audit\.json/);
  assert.match(serviceWorker, /command-center\.js/);
  assert.match(commandCss, /prefers-reduced-motion/);
});

test("all visible application controls are bound to working handlers", async () => {
  const app = await createApp();
  assert.deepEqual(app.errors, []);
  assert.equal(app.windowListeners.get("hashchange")?.length, 1);
  assert.equal(app.elements.get("pcount").textContent, 101);
  assert.equal(app.elements.get("county-list").children.length, 9);
  assert.equal(app.elements.get("card-list").children.length, 24);
  for (const t of app.tabs) {
    t.dispatch("click");
    assert.equal(app.elements.get("view-" + t.dataset.tab).hidden, false);
  }
  app.elements.get("show-more").dispatch("click");
  assert.equal(app.elements.get("card-list").children.length, 48);
  app.elements.get("q").value = "flood";
  app.elements.get("q").dispatch("input");
  assert.match(app.elements.get("search-summary").textContent, /programs match/);
  app.elements.get("county").value = "17185";
  app.elements.get("county").dispatch("change");
  assert.ok(app.elements.get("card-list").children.length > 0);
  app.elements.get("reset").dispatch("click");
  assert.equal(app.elements.get("q").value, "");
  assert.equal(app.elements.get("county").value, "");
  assert.equal(app.elements.get("card-list").children.length, 24);
  app.elements.get("county-list").children[0].dispatch("click");
  assert.equal(app.elements.get("county").value, "18129");
  app.elements.get("jurisdiction").value = "IN";
  app.elements.get("jurisdiction").dispatch("change");
  assert.ok(app.elements.get("card-list").children.length > 0);
  app.elements.get("reset").dispatch("click");
  assert.equal(app.elements.get("jurisdiction").value, "");
  const grantCard = app.elements.get("card-list").children[0];
  const controls = grantCard.children.find(n => n.className === "card-actions");
  controls.children.find(n => n.textContent === "Track for a county").dispatch("click");
  assert.equal(app.elements.get("view-pipeline").hidden, false);
  assert.ok(app.elements.get("pipeline-note").textContent.includes("county"));
  assert.equal(app.errors.length, 0);
});

test("document generation, persistence, export and print actions work", async () => {
  const app = await createApp();
  const el = id => app.elements.get(id);
  app.tabs.find(t => t.dataset.tab === "draft").dispatch("click");
  el("doc-applicant").value = "City of Mount Vernon";
  el("doc-title").value = "Drainage assessment";
  el("doc-cost").value = "12000";
  el("make-doc").dispatch("click");
  assert.match(el("preview").innerHTML, /City of Mount Vernon/);
  assert.match(el("preview").innerHTML, /Drainage assessment/);
  el("save-local").dispatch("click");
  assert.ok(app.stored.has("tristate-grant-draft-v2"));
  el("doc-applicant").value = "Changed";
  el("load-local").dispatch("click");
  assert.equal(el("doc-applicant").value, "City of Mount Vernon");
  for (const id of ["download-doc", "download-html", "download-md", "download-json", "export-csv", "download-audit"]) {
    el(id).dispatch("click");
  }
  assert.equal(app.downloads.length, 6);
  assert.ok(app.downloads.some(d => d.filename.endsWith(".doc")));
  assert.ok(app.downloads.some(d => d.filename.endsWith(".html")));
  assert.ok(app.downloads.some(d => d.filename.endsWith(".md")));
  assert.ok(app.downloads.some(d => d.filename.endsWith(".json")));
  assert.ok(app.downloads.some(d => d.filename.endsWith(".csv")));
  const csv = app.downloads.find(d => d.filename.endsWith(".csv"));
  assert.match(await csv.blob.text(), /funding_type/);
  el("print-doc").dispatch("click");
  assert.equal(app.context.window.printed, true);
  el("clear-draft").dispatch("click");
  assert.equal(el("doc-applicant").value, "");
  assert.equal(el("doc-title").value, "");
  assert.equal(app.errors.length, 0);
});

test("audit reload is compatible with offline service-worker cache", async () => {
  const app = await createApp();
  app.elements.get("reload-audit").dispatch("click");
  await new Promise(done => setImmediate(done));
  assert.equal(app.requests.at(-1), "./data/audit.json",
    "Audit URLs must match the pre-cached URL exactly; timestamp queries break offline reload.");
  assert.match(app.elements.get("run-status").innerHTML, /Last HTTP check/);
  assert.equal(app.errors.length, 0);
});

test("every named button appears in the tested application", async () => {
  const app = await createApp();
  for (const match of page.matchAll(/<button\b[^>]*?\bid="([^"]+)"/g)) {
    const el = app.elements.get(match[1]);
    assert.ok(el, match[1]);
    assert.ok(el.events.get("click")?.length, "Missing click handler: " + match[1]);
  }
});

test("application pipeline requires an explicit county and preserves checklists and stage locally", async () => {
  const app = await createApp();
  const el = id => app.elements.get(id);
  assert.equal(el("pipeline-board").children.length, 4);
  assert.equal(el("tracked-count").textContent, "0");
  el("pipeline-program").value = catalog.programs[0].id;
  el("pipeline-add").dispatch("click");
  assert.equal(el("tracked-count").textContent, "0", "must not assume a county");
  el("pipeline-county").value = "18129";
  el("pipeline-add").dispatch("click");
  assert.equal(el("tracked-count").textContent, "1");
  assert.equal(JSON.parse(app.stored.get("tristate-grant-pipeline-v1"))[0].county_fips, "18129");
  el("pipeline-add").dispatch("click");
  assert.equal(el("tracked-count").textContent, "1", "must avoid duplicate local records");
  let card = el("pipeline-board").children[0].children.find(n => n.className === "pipeline-card");
  assert.ok(card);
  const details = card.children.find(n => n.tagName === "DETAILS");
  assert.ok(details.children.length > 2, "planning document checklist must render");
  const checkbox = details.children.find(n => n.tagName === "LABEL").children[0];
  checkbox.checked = true;
  checkbox.dispatch("change");
  assert.deepEqual(JSON.parse(app.stored.get("tristate-grant-pipeline-v1"))[0].done, [0]);
  assert.equal(el("pipeline-board").children[0].children.find(n => n.className === "pipeline-card"), card,
    "Checking a document must not collapse or replace the expanded checklist.");
  card = el("pipeline-board").children[0].children.find(n => n.className === "pipeline-card");
  const stageSelect = card.children.find(n => n.className === "control-label").children[0];
  stageSelect.value = "Submitted";
  stageSelect.dispatch("change");
  assert.equal(el("pipeline-board").children[3].children.filter(n => n.className === "pipeline-card").length, 1);
  el("pipeline-export").dispatch("click");
  assert.ok(app.downloads.some(d => d.filename === "Tri-State-Local-Grant-Pipeline.json"));
  card = el("pipeline-board").children[3].children.find(n => n.className === "pipeline-card");
  const remove = card.children.find(n => n.className === "card-actions").children.find(n => n.textContent === "Remove");
  remove.dispatch("click");
  assert.equal(el("tracked-count").textContent, "0");
});

test("official portal directory uses real catalog URLs and jurisdiction/search filters", async () => {
  const app = await createApp();
  const el = id => app.elements.get(id);
  assert.equal(el("portal-grid").children.length, catalog.resources.length);
  el("portal-scope").value = "KY";
  el("portal-scope").dispatch("change");
  assert.ok(el("portal-grid").children.length > 0);
  for (const c of el("portal-grid").children) {
    const link = c.children.find(n => n.tagName === "A");
    assert.ok(link);
    assert.ok(catalog.resources.some(r => r.url === link.href));
    assert.equal(new URL(link.href).protocol, "https:");
  }
  el("portal-scope").value = "";
  el("portal-q").value = "flood";
  el("portal-q").dispatch("input");
  assert.ok(el("portal-grid").children.length > 0 && el("portal-grid").children.length < catalog.resources.length);
  assert.match(el("portal-count").textContent, /official resource links/);
});

test("cost share model conserves cents and flags invalid allocations", async () => {
  const app = await createApp();
  const el = id => app.elements.get(id);
  assert.equal(el("match-fed-value").textContent, "$750,000.00");
  assert.equal(el("match-state-value").textContent, "$0.00");
  assert.equal(el("match-local-value").textContent, "$250,000.00");
  el("match-total").value = "0.01";
  el("match-federal").value = "50";
  el("match-state").value = "50";
  el("match-state").dispatch("input");
  const amounts = ["match-fed-value", "match-state-value", "match-local-value"].map(k =>
    Number(el(k).textContent.replace(/[$,]/g, "")));
  assert.equal(amounts.reduce((a, b) => a + b, 0), 0.01);
  assert.ok(amounts.every(n => n >= 0), "no negative local share after rounding");
  el("match-federal").value = "80";
  el("match-state").value = "40";
  el("match-federal").dispatch("input");
  assert.equal(el("match-fed-value").textContent, "—");
  assert.match(el("match-error").textContent, /no greater than 100%/);
  el("match-reset").dispatch("click");
  assert.equal(el("match-local-value").textContent, "$250,000.00");
});

test("new interface exposes no hard-coded sample project award totals", () => {
  assert.doesNotMatch(page, /14,850,000|3,325,000|Verified Entity Readiness|SAM UEI Active/);
  assert.match(page, /User-tracked|My application pipeline/);
  assert.match(commandSource, /NOFO/);
});

test("official county archive view has nine counties and explicitly flags Wabash Illinois", async () => {
  const app = await createApp();
  const entries = app.elements.get("records-list").children;
  assert.equal(entries.length, 9);
  const missing = entries.find(el => el.children.some(x => x.textContent === "Wabash County, IL"));
  assert.ok(missing);
  assert.ok(missing.children.some(x => x.textContent.includes("not yet located")));
  assert.equal(recordRegistry.counties.length, catalog.counties.length);
  assert.deepEqual(new Set(recordRegistry.counties.map(c => c.fips)),
    new Set(catalog.counties.map(c => c.fips)));
  const auditButton = app.elements.get("records-reload");
  assert.equal(auditButton.events.get("click").length, 1);
  auditButton.dispatch("click");
  await new Promise(done => setImmediate(done));
  assert.equal(app.requests.at(-1), "./data/public-records-audit.json",
    "Avoid cache-busting query strings that break the offline snapshot.");
  assert.equal(app.errors.length, 0);
  assert.match(serviceWorker, /public-record-sources\.json/);
  assert.doesNotMatch(serviceWorker, /public-records-audit\.json/, "audit snapshot is runtime-cached (lazy-load), not precached");
  assert.match(serviceWorker, /public-records\.js/);
});

test("grant and county archive links navigate same-tab with visible source address fallback", async () => {
  const app = await createApp();
  assert.doesNotMatch(page, /target=(?:\\)?"_blank(?:\\)?"/);
  assert.doesNotMatch(commandSource, /target\s*=\s*["_']_blank["']/);
  assert.doesNotMatch(recordSource, /target\s*=\s*["_']_blank["']/);
  const htmlLink = vm.runInContext('a("https://sam.gov/","Official program")', app.context);
  assert.match(htmlLink, /href="https:\/\/sam\.gov\/"/);
  assert.doesNotMatch(htmlLink, /target=/);
  assert.match(page, /source-fallback/);
  assert.match(commandSource, /simpler\.grants\.gov\/search/);
  const portalCards = app.elements.get("portal-grid").children;
  assert.equal(portalCards.length, catalog.resources.length);
  for (const card of portalCards) {
    const links = card.children.filter(el => el.tagName === "A");
    assert.ok(links.length > 0);
    for (const link of links) {
      assert.equal(link.target, undefined, "portal links must not demand new tabs");
      assert.equal(new URL(link.href).protocol, "https:");
    }
    assert.ok(card.children.some(el => el.className === "source-url"),
      "publish original portal URL as selectable text");
  }
  const cards = app.elements.get("records-list").children;
  assert.equal(cards.length, 9);
  for (const card of cards) {
    const sources = card.children.filter(el => el.className === "record-source");
    assert.ok(sources.length > 0);
    for (const item of sources) {
      const link = item.children.find(el => el.tagName === "A");
      assert.ok(link && link.href.startsWith("https:"));
      assert.equal(link.target, undefined, "archive links must not demand new tabs");
      assert.ok(item.children.some(el => el.className === "source-url"),
        "show archive URL for copying when embedded browser blocks a source");
    }
  }
  assert.match(serviceWorker, /const CACHE="icare-godfirst-usa-v[0-9]+"/, "service-worker cache name must be versioned");
});

test("backend integration preserves public offline fallback without browser Grants.gov POST", () => {
  const disc=readFileSync(resolve(root,"site/discovery.js"),"utf8");
  const client=readFileSync(resolve(root,"site/backend-client.js"),"utf8");
  const config=JSON.parse(readFileSync(resolve(root,"site/data/backend.json"),"utf8"));
  new vm.Script(disc);
  new vm.Script(client);
  assert.equal(config.api_base_url,"https://tri-state-grants-api.atphobia22.workers.dev");
  assert.equal(new URL(config.api_base_url).protocol,"https:");
  assert.doesNotMatch(client,/X-Admin-Token|SYNC_ADMIN_TOKEN|LLM_API_KEY/);
  assert.doesNotMatch(disc,/fetch\(\s*["']https:\/\/api\.grants\.gov/);
  assert.match(disc,/data\/discovery\.json/);
  assert.match(page,/backend-status/);
  assert.match(page,/backend-client\.js/);
  assert.match(client,/\/v1\/catalog/);
  assert.match(client,/\/v1\/discover/);
  assert.match(serviceWorker,/backend-client\.js/);
  assert.match(serviceWorker,/backend\.json/);
});

test("jurisdiction picker: county -> grouped unit -> honest applicant-type filter", async () => {
  const app = await createApp();
  const el = id => app.elements.get(id);
  await app.context.window.GrantJurisdictions.ready;
  assert.equal(el("jur-county").children.length, 9, "9 counties appended by picker");
  // Kentucky: cities + county only, no township group, note explains why.
  el("jur-county").value = "21101";
  el("jur-county").dispatch("change");
  assert.equal(el("county").value, "21101", "picker and county filter stay in sync");
  const kyGroups = el("jur-unit").children.map(c => c.label).filter(Boolean);
  assert.ok(kyGroups.includes("Cities") && kyGroups.includes("County government"));
  assert.ok(!kyGroups.includes("Townships"), "Kentucky has no civil townships");
  assert.match(el("jur-note").textContent, /no civil townships/);
  el("jur-unit").value = "ky-henderson-city-henderson";
  el("jur-unit").dispatch("change");
  assert.match(el("jur-note").textContent, /not eligibility/);
  assert.match(el("search-summary").textContent, /type match is not eligibility/);
  assert.ok(el("card-list").children.length > 0);
  // Posey County, IN: townships group present, OCRA routing note shown.
  el("jur-county").value = "18129";
  el("jur-county").dispatch("change");
  const poseyGroups = el("jur-unit").children.map(c => c.label).filter(Boolean);
  assert.ok(poseyGroups.includes("Townships") && poseyGroups.includes("Towns"));
  el("jur-unit").value = "in-posey-township-point";
  el("jur-unit").dispatch("change");
  assert.match(el("jur-note").textContent, /apply through the county/);
  assert.match(el("search-summary").textContent, /accept this applicant type/);
  // Reset clears the picker too.
  el("reset").dispatch("click");
  assert.equal(el("jur-county").value, "");
  assert.equal(app.context.window.GrantJurisdictions.selected, null);
  assert.match(el("search-summary").textContent, /programs match your filters/);
  assert.equal(app.errors.length, 0);
});

test("community correction forms retain their submit handlers when the HUD referral card is appended", () => {
  const scripts = extractInlineScripts(communityPage);
  assert.equal(scripts.length, 1);
  new vm.Script(scripts[0], { filename: "site/community.html#community-directory" });
  const handler = scripts[0].indexOf("wireCorrectionForms(root);");
  const append = scripts[0].indexOf('root.insertAdjacentHTML("beforeend"');
  assert.ok(handler >= 0, "correction forms must be wired");
  assert.ok(append > handler, "HUD card is appended after correction forms are wired");
  assert.doesNotMatch(scripts[0], /root\\.innerHTML\\s*\\+=/,
    "replacing root.innerHTML after wiring destroys the correction forms' event listeners");
});


test("community assistance page is included in the first-install offline precache", () => {
  assert.ok(/icare-godfirst-usa-v/.test(serviceWorker));
  assert.ok(serviceWorker.includes('"./community.html"'));
  assert.ok(serviceWorker.includes('"./data/national/states.json"'));
  assert.ok(serviceWorker.includes('"./data/national/sources/index.json"'));
  assert.ok(serviceWorker.includes('"./data/care/faith-beacons.json"'));
  assert.ok(serviceWorker.includes('"./data/care/verified-beacons.json"'));
  assert.ok(serviceWorker.includes('"./data/care/website-verification.json"'));
  const assetStart = serviceWorker.indexOf("ASSETS=[");
  const assetEnd = serviceWorker.indexOf("];", assetStart);
  assert.ok(assetStart >= 0 && assetEnd > assetStart);
  const assetSource = serviceWorker.slice(assetStart + "ASSETS=[".length, assetEnd);
  const assetPaths = [...assetSource.matchAll(/"([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(assetPaths).size, assetPaths.length, "Cache.addAll must not receive duplicate URLs");
});

test("every public page loads the shared GODFirst brand tokens and global shell", () => {
  const pages = ["404.html", "apply.html", "care.html", "catalog.html", "community.html", "dashboard.html", "help.html", "hope.html", "index.html", "lighthouses.html", "privacy.html", "terms.html", "us-grant-matrix.html"];
  for (const name of pages) {
    const html = readFileSync(resolve(root, "site", name), "utf8");
    assert.ok(html.includes("./brand-system.css"), name + " must load shared design tokens");
    assert.ok(html.includes("./brand-shell.js"), name + " must load the shared shell");
  }
});

test("brand shell enforces the exact charter, non-government disclosure, and no-belief-gate policy", () => {
  const shell = readFileSync(resolve(root, "site/brand-shell.js"), "utf8");
  const css = readFileSync(resolve(root, "site/brand-system.css"), "utf8");
  assert.ok(shell.includes("God First. Love · Mercy · Amazing Grace. Care for every community: every state, county, township, and city."));
  assert.ok(shell.includes("Faith is the charter, never a condition of service."));
  assert.ok(shell.includes("independent platform, not a government agency"));
  assert.ok(shell.includes("Find"));
  assert.ok(shell.includes("Check"));
  assert.ok(shell.includes("Prepare"));
  assert.ok(shell.includes("Track"));
  assert.ok(shell.includes("Manage"));
  assert.ok(css.includes("#112e51"));
  assert.ok(css.includes("#205493"));
  assert.ok(css.includes("#fdb81e"));
  assert.ok(css.includes("44px"));
  assert.ok(css.includes("Public Sans"));
  assert.ok(css.includes("--gf-map-5:#084594"));
  assert.ok(css.includes("@media(max-width:375px)"));
  assert.ok(css.includes("@media(max-width:640px)"));
  assert.ok(css.includes("@media(max-width:1024px)"));
  assert.ok(css.includes("@media(min-width:1280px)"));
  assert.ok(shell.includes("Data freshness: source-specific timestamps on each record"));
  assert.ok(serviceWorker.includes('"./brand-system.css"'));
  assert.ok(serviceWorker.includes('"./brand-shell.js"'));
});

test("shared place state is URL-backed, validated, deep-linkable and handles browser history", () => {
  const source = readFileSync(resolve(root, "site/place-state.js"), "utf8");
  assert.doesNotThrow(() => new vm.Script(source, {filename:"place-state.js"}));
  assert.ok(source.includes("URLSearchParams") || source.includes("new URL"));
  assert.ok(source.includes("popstate"));
  assert.ok(source.includes("GODFirstPlaceState"));
  assert.ok(source.includes("parentGeoids"));
  assert.ok(source.includes("setFilters"));
  assert.ok(serviceWorker.includes('"./place-state.js"'));
  assert.ok(serviceWorker.includes('"./geography.js"'));
  assert.ok(serviceWorker.includes('"./consumer-adapter.js"'));
  for (const name of ["404.html","apply.html","care.html","catalog.html","community.html","dashboard.html","help.html","hope.html","index.html","lighthouses.html","privacy.html","terms.html","us-grant-matrix.html"]) {
    const html = readFileSync(resolve(root,"site",name),"utf8");
    assert.ok(html.includes("./place-state.js"), name+" must load canonical place state");
    assert.ok(html.includes("./geography.js"), name+" must load Census geography resolver");
    assert.ok(html.includes("./consumer-adapter.js"), name+" must load shared consumer adapter");
  }
});

test("Census geography resolver loads state, county, place and subdivision records with explicit parent hierarchy", async () => {
  const source = readFileSync(resolve(root,"site/geography.js"),"utf8");
  const context = {window:{},URL,Map,Set,Promise,fetch:async url=>{
    const key=String(url);
    if(key.endsWith("data/national/states.json"))return {ok:true,json:async()=>({records:[{geoid:"18",type:"state",name:"Indiana",usps:"IN",shards:{counties:"18/counties.json",places:"18/places.json",subdivisions:"18/subdivisions.json"}}]})};
    if(key.endsWith("data/national/18/counties.json"))return {ok:true,json:async()=>({records:[{geoid:"18001",type:"county_equivalent",name:"Adams County",parent_geoid:"18",state_geoid:"18"}]})};
    if(key.endsWith("data/national/18/places.json"))return {ok:true,json:async()=>({records:[{geoid:"1800140",type:"place",name:"Sample CDP",parent_geoid:"18",state_geoid:"18"}]})};
    if(key.endsWith("data/national/18/subdivisions.json"))return {ok:true,json:async()=>({records:[{geoid:"1800105914",type:"county_subdivision",name:"Blue Creek township",parent_geoid:"18001",county_geoid:"18001",state_geoid:"18"}]})};
    throw new Error("Unexpected geography URL "+key);
  }};
  vm.runInNewContext(source,context,{filename:"geography.js"});
  const api=context.window.GODFirstGeography;
  assert.ok(api);
  const township=await api.resolve("1800105914","subdivision");
  assert.equal(township.name,"Blue Creek township");
  assert.equal(township.parent.geoid,"18001");
  assert.equal(township.parent.parent.geoid,"18");
  assert.equal((await api.resolve("18001","county")).name,"Adams County");
  assert.equal((await api.resolve("1800140","place")).name,"Sample CDP");
  assert.equal((await api.resolve("18","state")).name,"Indiana");
});

test("consumer adapter applies one geographic and filter query consistently to map, list, table, totals, Beacon Bar and agency lane", () => {
  const source=readFileSync(resolve(root,"site/consumer-adapter.js"),"utf8");
  const context={window:{},URL,Map,Set,Date,Number,String,Array,Object};
  vm.runInNewContext(source,context,{filename:"consumer-adapter.js"});
  const api=context.window.GODFirstConsumers;
  assert.ok(api);
  const query={place:{geoid:"18001",type:"county",parentGeoids:["18"]},filters:{category:"food_bank",verification:"human_verified"},view:"table",record:"b1"};
  const records=[
    {id:"b1",state_geoid:"18",county_geoid:"18001",category:"food_bank",verification_level:"human_verified"},
    {id:"b2",state_geoid:"18",county_geoid:"18003",category:"food_bank",verification_level:"human_verified"},
    {id:"b3",state_geoid:"18",county_geoid:"18001",category:"shelter",verification_level:"human_verified"},
    {id:"b4",state_geoid:"18",category:"food_bank",verification_level:"human_verified"}
  ];
  const result=api.project({query,records,dimensions:["map","list","table","agency"]});
  for(const dimension of ["map","list","table","agency"])assert.deepEqual(Array.from(result[dimension],x=>x.id),["b1"]);
  assert.equal(result.totals.matched,1);
  assert.equal(result.beaconBar.matched,1);
  assert.equal(result.selected.id,"b1");
  assert.equal(result.totals.unlocated,1);
  assert.equal(api.matchesGeography(records[3],query.place),false);
  assert.equal(api.matchesGeography(records[0],query.place),true);
  const national=api.project({query:{place:query.place,filters:{}},records:[{id:"national-grant",geography_scope:"national"}],dimensions:["agency"]});
  assert.deepEqual(Array.from(national.agency,row=>row.id),["national-grant"],"national agency opportunities remain available inside a local geography");
  const packages=[{code:"IN",fips:"18",name:"Indiana"},{code:"IL",fips:"17",name:"Illinois"}];
  const stateTable=api.project({query:{place:{geoid:"18",type:"state"}},records:packages,dimensions:["table"]});
  assert.deepEqual(Array.from(stateTable.table,row=>row.code),["IN"],"state package table follows the selected state GEOID");
  const countyTable=api.project({query:{place:{geoid:"18001",type:"county",parentGeoids:["18"]}},records:packages,dimensions:["table"]});
  assert.deepEqual(Array.from(countyTable.table,row=>row.code),[],"statewide package totals are not misrepresented as county-level rows");
});

test("dashboard map, Beacon list, opportunity deadlines and geographic totals consume the shared query", () => {
  for(const name of ["index.html","dashboard.html"]){
    const html=readFileSync(resolve(root,"site",name),"utf8");
    assert.ok(html.includes("let consumerQueryCache=null"),name+" must cache one query snapshot for every consumer");
    assert.ok(html.includes("consumerQueryCache=null;const query=sharedConsumerQuery()"),name+" must invalidate the snapshot on geographic state changes");
    assert.ok(html.includes("function sharedConsumerQuery()"),name+" must derive one shared query");
    assert.ok(html.includes("consumerProjection(DATA.faithBeacons||[])"),name+" Beacon layer must consume adapter projection");
    assert.ok(html.includes("const projection=consumerProjection(oppRows())"),name+" opportunity list must consume adapter projection");
    assert.ok(html.includes("tableRows=projection.table"),name+" opportunity table must consume adapter projection");
    assert.ok(html.includes("consumerProjection(oppRows()).agency"),name+" agency deadlines must consume adapter projection");
    assert.ok(html.includes("projection.beaconBar.matched"),name+" Beacon Bar must consume adapter projection");
    assert.ok(html.includes("const projection=consumerProjection(DATA.packages)") && html.includes("projection.table.filter"),name+" accessible geography table must consume adapter projection");
    assert.ok(html.includes("sourceProjection=consumerProjection(DATA.currentSources||[])"),name+" totals must consume the projected source set");
    assert.ok(html.includes("beaconProjection.totals.matched"),name+" geographic totals must consume the Beacon projection");
    assert.ok(html.includes("geography_scope:h.geography_scope||\"national\""),name+" national agency records must remain visible in local scopes");
    assert.ok(html.includes("preserveChildScope"),name+" child GEOID deep links must preserve their scope while loading the parent state");
    assert.ok(html.includes("consumerProjection(DATA.currentSources).map"),name+" map source layer must consume adapter projection");
    assert.ok(html.includes("setFilters({category:"),name+" category filters must persist in shared query");
    assert.ok(html.includes("setFilters({verification:"),name+" verification filters must persist in shared query");
  }
});


test("changing geographic scope reprojects map, list, table, totals, Beacon Bar and agency consumers from one query snapshot", () => {
  const source=readFileSync(resolve(root,"site/consumer-adapter.js"),"utf8");
  const context={window:{},URL,Map,Set,Date,Number,String,Array,Object};
  vm.runInNewContext(source,context,{filename:"consumer-adapter.js"});
  const api=context.window.GODFirstConsumers;
  const records=[
    {id:"county-a",state_geoid:"18",county_geoid:"18001",category:"food_bank",verification_level:"human_verified"},
    {id:"county-b",state_geoid:"18",county_geoid:"18003",category:"food_bank",verification_level:"human_verified"},
    {id:"county-c",state_geoid:"18",county_geoid:"18005",category:"shelter",verification_level:"listed"}
  ];
  let place={geoid:"18001",type:"county",parentGeoids:["18"]};
  const consumers=api.create(
    ()=>({place,filters:{category:"food_bank"},view:"table"}),
    {map:records,list:records,table:records,agency:records}
  );
  const first=consumers.snapshot();
  assert.equal(first.query,first.dimensions.map.query,"all consumers share the exact same immutable query object");
  for(const name of ["map","list","table","agency"]) {
    assert.deepEqual(Array.from(first.dimensions[name][name],row=>row.id),["county-a"],name+" must use county A");
    assert.equal(first.dimensions[name].totals.matched,1,name+" totals must match the same scope");
    assert.equal(first.dimensions[name].beaconBar.matched,1,name+" Beacon Bar must match the same scope");
  }
  place={geoid:"18003",type:"county",parentGeoids:["18"]};
  const second=consumers.snapshot();
  assert.equal(second.query,second.dimensions.map.query);
  for(const name of ["map","list","table","agency"]) {
    assert.deepEqual(Array.from(second.dimensions[name][name],row=>row.id),["county-b"],name+" must move to county B");
    assert.equal(second.dimensions[name].totals.matched,1,name+" totals must move with the scope");
    assert.equal(second.dimensions[name].beaconBar.matched,1,name+" Beacon Bar must move with the scope");
  }
  assert.equal(first.query.place.geoid,"18001");
  assert.equal(second.query.place.geoid,"18003");
  assert.ok(Object.isFrozen(second.query));
  assert.equal(api.missingScopeEvidence(records[1],{geoid:"18001",type:"county",parentGeoids:["18"]}),false,"a record with a known different county GEOID is located, not unlocated");
  assert.equal(api.missingScopeEvidence({id:"state-only",state_geoid:"18"},{geoid:"18001",type:"county",parentGeoids:["18"]}),true,"a state-only record lacks county-level evidence");
});
