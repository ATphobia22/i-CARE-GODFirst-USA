import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const care = readFileSync(new URL("../../site/care.html", import.meta.url), "utf8");
const gateway = readFileSync(new URL("../../site/churches.html", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../../site/index.html", import.meta.url), "utf8");
const agency = readFileSync(new URL("../../site/agency.html", import.meta.url), "utf8");
const caregivers = readFileSync(new URL("../../site/caregivers.html", import.meta.url), "utf8");
const academy = readFileSync(new URL("../../site/academy.html", import.meta.url), "utf8");
const serviceWorker = readFileSync(new URL("../../site/service-worker.js", import.meta.url), "utf8");
const manifest = JSON.parse(readFileSync(new URL("../../site/manifest.webmanifest", import.meta.url), "utf8"));
const privacy = readFileSync(new URL("../../site/privacy.html", import.meta.url), "utf8");
const churches = readFileSync(new URL("../../site/churches.html", import.meta.url), "utf8");
const discoveryScript = readFileSync(new URL("../../site/church-discovery.js", import.meta.url), "utf8");
const churchBeaconsScript = readFileSync(new URL("../../site/church-beacons.js", import.meta.url), "utf8");
const menuCss = readFileSync(new URL("../../site/lighthouse.css", import.meta.url), "utf8");
const menuScript = readFileSync(new URL("../../site/lighthouse-menu.js", import.meta.url), "utf8");
function extractInlineScripts(html) {
  const scripts = [];
  let cursor = 0;
  while (cursor < html.length) {
    const opening = html.indexOf("<script", cursor);
    if (opening < 0) break;
    const contentStart = html.indexOf(">", opening);
    if (contentStart < 0) break;
    const closing = html.indexOf("</script", contentStart + 1);
    if (closing < 0) break;
    const source = html.slice(contentStart + 1, closing);
    if (source.trim()) scripts.push(source);
    cursor = closing + 8;
  }
  return scripts;
}
import vm from "node:vm";

test("public Care page uses qualitative reach reflection and does not display source totals", () => {
  assert.ok(care.includes('id="cov-status"'));
  assert.ok(!care.includes('id="cov-count"'));
  assert.ok(!care.includes('id="cov-nearest"'));
  for (const metric of ["808 entries", "620 human-verified", "2,112 source rows", "1,306 records", "61 beacons across 22 towns"]) {
    assert.equal(care.includes(metric), false);
  }
});

test("Church and Ministry Gateway is reachable from public navigation", () => {
  assert.ok(care.includes('href="./churches.html"'));
  assert.ok(dashboard.includes('href="./churches.html"'));
});

test("organization registration uses the configured national API client and explicit review disclosures", () => {
  assert.ok(gateway.includes('GODFirstApi.request("/api/organizations/submissions"'));
  assert.ok(gateway.includes("two distinct reviewers and a separate publisher"));
  assert.ok(gateway.includes("Help is never conditioned on belief"));
  assert.ok(gateway.includes("Do not enter a staff member's personal details"));
});

test("Agency Workspace review interface is syntactically valid and does not persist credentials", () => {
  const scripts = extractInlineScripts(agency).filter(source => source.includes("organization-review-load"));
  assert.equal(scripts.length, 1);
  new vm.Script(scripts[0], { filename: "site/agency.html#organization-review" });
  assert.ok(agency.includes('type="password"'));
  assert.ok(agency.includes("REQUEST_CONFIRMATION"));
  assert.ok(agency.includes("REJECT"));
  assert.ok(agency.includes("RETIRE"));
  assert.ok(agency.includes('pagehide'));
  assert.ok(!agency.includes('localStorage.setItem("organization-review-token"'));
});

test("Caregiver Sanctuary is private, local-only, and provides direct crisis routes", () => {
  assert.ok(caregivers.includes("Nothing in this worksheet is sent to i-CARE or saved by the platform."));
  assert.ok(caregivers.includes('href="tel:911"'));
  assert.ok(caregivers.includes('href="tel:988"'));
  assert.ok(caregivers.includes('href="tel:211"'));
  assert.ok(!caregivers.includes("fetch("));
  assert.ok(!caregivers.includes("localStorage"));
  assert.ok(serviceWorker.includes('"./caregivers.html"'));
});

test("Lighthouse Academy and PWA shortcuts are connected without account or belief gates", () => {
  assert.ok(academy.includes("No account or religious participation is required"));
  assert.ok(academy.includes("AI may help organize evidence but cannot approve or publish"));
  assert.ok(serviceWorker.includes('"./academy.html"'));
  assert.ok(manifest.shortcuts.some(item => item.name === "Church & Ministry Gateway" && item.url === "/churches.html"));
  assert.ok(manifest.shortcuts.some(item => item.name === "Caregiver Sanctuary" && item.url === "/caregivers.html"));
  assert.ok(manifest.shortcuts.some(item => item.name === "Lighthouse Academy" && item.url === "/academy.html"));
});

test("published organization profiles join the shared dashboard geography consumers without invented map pins", () => {
  for (const path of ["../../site/index.html", "../../site/dashboard.html"]) {
    const html = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.ok(html.includes('GODFirstApi.get("/api/organizations")'));
    assert.ok(html.includes('verification_state:"INDEPENDENTLY_REVIEWED"'));
    assert.ok(html.includes('partner_state:"NOT_PARTNERED"'));
    assert.ok(html.includes('service_availability:"NOT_ASSERTED"'));
    assert.ok(html.includes("map_eligible:false"));
    assert.ok(html.includes("city:null,organization_city:org.city"));
    assert.ok(html.includes("consumerProjection(DATA.faithBeacons||[])"));
  }
});

test("shared geography adapter searches and filters organization service-category arrays", () => {
  const adapter = readFileSync(new URL("../../site/consumer-adapter.js", import.meta.url), "utf8");
  assert.ok(adapter.includes('category:["category","categories","service_categories"]'));
  assert.ok(adapter.includes("organization_city"));
  assert.ok(adapter.includes('record[field].join(" ")'));
});

test("Privacy notice accurately describes the new organization workflow and local caregiver worksheet", () => {
  assert.ok(privacy.includes("public organization email or phone"));
  assert.ok(privacy.includes("only its SHA-256 hash is stored"));
  assert.ok(privacy.includes("Caregiver Sanctuary worksheet runs locally"));
  assert.ok(privacy.includes("No resident account required"));
  assert.ok(!privacy.includes("free, public, read-only research tool"));
});

test("Public organization registration and caregiver page scripts parse without storing applicant data", () => {
  const pageScripts = [...extractInlineScripts(churches), ...extractInlineScripts(caregivers)];
  assert.equal(pageScripts.length, 2);
  pageScripts.forEach((source, index) => new vm.Script(source, { filename: index === 0 ? "site/churches.html" : "site/caregivers.html" }));
  assert.ok(!churches.includes("localStorage.setItem"));
  assert.ok(!caregivers.includes("localStorage.setItem"));
});

test("shared Lighthouse menu is keyboard accessible and adapts across screen widths", () => {
  assert.ok(menuScript.includes("createElement(\"details\")"));
  assert.ok(menuScript.includes("createElement(\"summary\")"));
  assert.ok(menuScript.includes("Escape"));
  assert.ok(menuScript.includes("aria-label"));
  new vm.Script(menuScript, { filename: "site/lighthouse-menu.js" });
  new vm.Script(discoveryScript, { filename: "site/church-discovery.js" });
  assert.ok(menuCss.includes(".lh-global-menu"));
  assert.ok(menuCss.includes("@media(max-width:600px)"));
  for (const page of ["index.html", "dashboard.html", "care.html", "churches.html", "caregivers.html", "academy.html", "agency.html", "lighthouses.html", "hope.html", "source-search.html", "404.html", "terms.html", "privacy.html", "help.html", "community.html", "catalog.html", "us-grant-matrix.html", "apply.html"]) {
    const html = readFileSync(new URL("../../site/" + page, import.meta.url), "utf8");
    assert.ok(html.includes("lighthouse-menu.js"), page + " must load the shared Lighthouse menu");
    assert.ok(html.includes("lighthouse.css"), page + " must load responsive menu styles");
  }
});

test("Church Gateway exposes the source-attributed state and tradition discovery browser", () => {
  assert.ok(churches.includes('id="church-source-state"'));
  assert.ok(churches.includes('id="church-source-query"'));
  assert.ok(churches.includes('id="church-source-tradition"'));
  assert.ok(churches.includes('id="church-source-results"'));
  assert.ok(churches.includes("church-discovery.json"));
  assert.ok(discoveryScript.includes("CONGREGATION DISCOVERY ONLY"));
  assert.ok(discoveryScript.includes("source.source_role"));
  assert.ok(discoveryScript.includes("stateSourceIds"));
  assert.ok(discoveryScript.includes("matchesQuery"));
  assert.ok(discoveryScript.includes("All states and territories"));
  assert.ok(discoveryScript.includes('stateSelect.dispatchEvent(new Event("change"))'));
  assert.ok(discoveryScript.includes("source.portal_url"));
  assert.ok(discoveryScript.includes("Cross-check, mapping and context sources"));
  assert.ok(discoveryScript.includes("Denominational networks and state associations"));
  for (const tradition of ["latter_day_saint", "adventist", "presbyterian", "nazarene", "disciples_of_christ", "african_methodist_episcopal", "ame_zion", "quaker", "church_of_god", "jain"]) {
    assert.ok(churches.includes('value="' + tradition + '"'), "missing UI filter for " + tradition);
  }
  assert.ok(churches.includes('id="church-beacon-results"'));
  assert.ok(churches.includes("church-beacons.js"));
  assert.ok(churchBeaconsScript.includes("faith-beacons.json"));
  assert.ok(churchBeaconsScript.includes("physical worship location not verified"));
  assert.ok(churchBeaconsScript.includes("query.length < 2"));
  assert.ok(churchBeaconsScript.includes("state ==="));
  assert.ok(churchBeaconsScript.includes("at least two characters"));
  new vm.Script(churchBeaconsScript, { filename: "site/church-beacons.js" });
  assert.ok(dashboard.includes("<details class=\"dashboard-menu\" open>"));
  assert.ok(serviceWorker.includes("./lighthouse-menu.js"));
  assert.ok(serviceWorker.includes("./church-discovery.js"));
  assert.ok(serviceWorker.includes("./church-beacons.js"));
  assert.ok(serviceWorker.includes("./data/national/sources/church-discovery.json"));
});

test("Dashboard settings dialog is valid, accessible, and remains a native collapsible control", () => {
  assert.ok(dashboard.includes('<dialog id="settings" aria-labelledby="seth">'));
  assert.ok(!dashboard.includes("<dialog<dialog"));
  assert.ok(dashboard.includes('id="settingsbtn"'));
  assert.ok(dashboard.includes('id="setclose"'));
  assert.ok(dashboard.includes("showModal"));
});
