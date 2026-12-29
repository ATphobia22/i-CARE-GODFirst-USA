import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const port = 4173;
const origin = `http://127.0.0.1:${port}`;
const server = spawn("python3", ["-m", "http.server", String(port), "--directory", "site"], {
  stdio: "ignore",
  env: process.env
});

let browser;
try {
  let available = false;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(origin + "/index.html");
      if (response.ok) {
        await response.arrayBuffer();
        available = true;
        break;
      }
    } catch {}
    await delay(250);
  }
  assert.equal(available, true, "static site server did not become ready");

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(origin + "/index.html?place=18&placeType=state&view=list", {
    waitUntil: "domcontentloaded",
    timeout: 30000
  });
  await page.waitForFunction(() => Boolean(window.GODFirstPlaceState && window.GODFirstConsumers), {
    timeout: 15000
  });

  const stateProjection = await page.evaluate(() => {
    const query = window.GODFirstPlaceState.get();
    const records = [
      { id: "posey", state_geoid: "18", county_geoid: "18129" },
      { id: "warrick", state_geoid: "18", county_geoid: "18173" },
      { id: "illinois", state_geoid: "17", county_geoid: "17193" }
    ];
    const result = window.GODFirstConsumers.project({ query, records });
    return {
      geoid: result.query.place.geoid,
      type: result.query.place.type,
      map: result.map.map(row => row.id),
      list: result.list.map(row => row.id),
      table: result.table.map(row => row.id),
      agency: result.agency.map(row => row.id),
      totals: result.totals
    };
  });
  assert.equal(stateProjection.geoid, "18");
  assert.equal(stateProjection.type, "state");
  assert.deepEqual(stateProjection.map, ["posey", "warrick"]);
  assert.deepEqual(stateProjection.map, stateProjection.list);
  assert.deepEqual(stateProjection.map, stateProjection.table);
  assert.deepEqual(stateProjection.map, stateProjection.agency);
  assert.equal(stateProjection.totals.matched, 2);

  await page.evaluate(() => {
    window.GODFirstPlaceState.setPlace({
      geoid: "18129",
      type: "county",
      name: "Posey County",
      parentGeoids: ["18"]
    });
  });
  const countyProjection = await page.evaluate(() => {
    const query = window.GODFirstPlaceState.get();
    const records = [
      { id: "posey", state_geoid: "18", county_geoid: "18129" },
      { id: "warrick", state_geoid: "18", county_geoid: "18173" },
      { id: "illinois", state_geoid: "17", county_geoid: "17193" }
    ];
    const result = window.GODFirstConsumers.project({ query, records });
    return {
      geoid: result.query.place.geoid,
      type: result.query.place.type,
      map: result.map.map(row => row.id),
      list: result.list.map(row => row.id),
      table: result.table.map(row => row.id),
      agency: result.agency.map(row => row.id),
      totals: result.totals,
      search: window.location.search
    };
  });
  assert.equal(countyProjection.geoid, "18129");
  assert.equal(countyProjection.type, "county");
  assert.deepEqual(countyProjection.map, ["posey"]);
  assert.deepEqual(countyProjection.map, countyProjection.list);
  assert.deepEqual(countyProjection.map, countyProjection.table);
  assert.deepEqual(countyProjection.map, countyProjection.agency);
  assert.equal(countyProjection.totals.matched, 1);
  assert.match(countyProjection.search, /place=18129/);
  assert.match(countyProjection.search, /placeType=county/);

  await page.evaluate(() => {
    window.GODFirstPlaceState.setPlace({
      geoid: "18129",
      type: "county",
      name: "Posey County",
      parentGeoids: ["18"]
    });
  });
  const serviceAreaProjection = await page.evaluate(() => {
    const query = window.GODFirstPlaceState.get();
    const records = [
      { id: "cape", state: "IN", city: "Mount Vernon", service_counties: ["Gibson", "Posey", "Vanderburgh"] },
      { id: "warrick", state: "IN", city: "Newburgh", service_counties: ["Warrick County"] },
      { id: "illinois", state: "IL", city: "Mount Vernon", service_counties: ["Jefferson County"] }
    ];
    const result = window.GODFirstConsumers.project({ query, records });
    return { map: result.map.map(row => row.id), list: result.list.map(row => row.id), unlocated: result.totals.unlocated };
  });
  assert.deepEqual(serviceAreaProjection.map, ["cape"]);
  assert.deepEqual(serviceAreaProjection.map, serviceAreaProjection.list);
  assert.equal(serviceAreaProjection.unlocated, 2);

  await page.evaluate(() => {
    window.GODFirstPlaceState.setPlace({
      geoid: "1850000",
      type: "place",
      name: "Mount Vernon",
      parentGeoids: ["18129", "18"]
    });
  });
  const cityProjection = await page.evaluate(() => {
    const query = window.GODFirstPlaceState.get();
    const records = [
      { id: "cape", state: "IN", city: "Mount Vernon", service_counties: ["Posey"] },
      { id: "newburgh", state: "IN", city: "Newburgh", service_counties: ["Warrick County"] },
      { id: "other-state", state: "IL", city: "Mount Vernon", service_counties: ["Jefferson County"] }
    ];
    return window.GODFirstConsumers.project({ query, records }).list.map(row => row.id);
  });
  assert.deepEqual(cityProjection, ["cape"]);

  await page.evaluate(() => {
    window.GODFirstPlaceState.setPlace({
      geoid: "1812951234",
      type: "subdivision",
      name: "Point Township",
      parentGeoids: ["18129", "18"]
    });
  });
  const townshipProjection = await page.evaluate(() => {
    const query = window.GODFirstPlaceState.get();
    const records = [
      { id: "point-township", state: "IN", service_subdivisions: ["Point Township"] },
      { id: "other-township", state: "IN", service_subdivisions: ["Smith Township"] },
      { id: "other-state-township", state: "IL", service_subdivisions: ["Point Township"] }
    ];
    return window.GODFirstConsumers.project({ query, records }).list.map(row => row.id);
  });
  assert.deepEqual(townshipProjection, ["point-township"]);

  await page.goto(origin + "/source-search.html?q=health&jurisdiction=IN", {
    waitUntil: "domcontentloaded",
    timeout: 30000
  });
  await page.waitForFunction(() =>
    document.querySelectorAll("#source-search-results .source-result").length > 0,
    { timeout: 15000 }
  );
  const sourceSearch = await page.evaluate(() => ({
    query: new URLSearchParams(location.search).get("q"),
    jurisdiction: new URLSearchParams(location.search).get("jurisdiction"),
    hits: [...document.querySelectorAll("#source-search-results .source-result")].map((node) => ({
      name: node.querySelector("h2 a")?.textContent || "",
      href: node.querySelector("h2 a")?.href || "",
      jurisdiction: node.querySelector(".source-result-meta")?.textContent || ""
    }))
  }));
  assert.equal(sourceSearch.query, "health");
  assert.equal(sourceSearch.jurisdiction, "IN");
  assert.ok(sourceSearch.hits.some((hit) => hit.name === "Indiana Department of Health"));
  assert.ok(sourceSearch.hits.every((hit) => hit.href.startsWith("https://")));

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(origin + "/index.html", { waitUntil: "domcontentloaded", timeout: 30000 });
  const globalMenu = page.locator("[data-lh-global-menu]");
  await globalMenu.locator("summary").click();
  await page.waitForFunction(() => document.querySelector("[data-lh-global-menu]")?.open === true && document.querySelector("[data-lh-global-menu] summary")?.getAttribute("aria-expanded") === "true");
  const mobileMenu = await page.evaluate(() => ({
    viewport: window.innerWidth,
    menuWidth: document.querySelector("[data-lh-global-menu]").getBoundingClientRect().width,
    expanded: document.querySelector("[data-lh-global-menu] summary").getAttribute("aria-expanded"),
    columns: getComputedStyle(document.querySelector("[data-lh-global-menu] nav")).gridTemplateColumns
  }));
  assert.equal(mobileMenu.viewport, 375);
  assert.ok(mobileMenu.menuWidth <= mobileMenu.viewport);
  assert.equal(mobileMenu.expanded, "true");
  assert.ok(mobileMenu.columns.split(" ").length <= 2);

  await page.locator("#settingsbtn").click();
  assert.equal(await page.locator("#settings").evaluate(node => node.open), true);
  await page.locator("#setclose").click();
  assert.equal(await page.locator("#settings").evaluate(node => node.open), false);

  await page.goto(origin + "/churches.html", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForFunction(() => document.getElementById("church-source-status")?.textContent.includes("Source directory loaded."), { timeout: 15000 });
  const jurisdictionOptions = await page.locator("#church-source-state option").count();
  assert.equal(jurisdictionOptions, 54, "placeholder + all jurisdictions + 52 state/jurisdiction entries");
  await page.locator("#church-source-state").selectOption("ALL");
  await page.locator("#church-source-tradition").selectOption("jain");
  await page.locator("#church-source-query").fill("jaina");
  await page.waitForFunction(() => document.getElementById("church-source-results")?.textContent.includes("JAINA"));
  const jainFinder = await page.locator("#church-source-results").innerText();
  assert.match(jainFinder, /JAINA/);

  await page.locator("#church-source-tradition").selectOption("all");
  await page.locator("#church-source-query").fill("diocese");
  await page.waitForFunction(() => document.querySelectorAll("#church-beacon-results .church-source-card").length > 0, { timeout: 15000 });
  const statewideRecords = await page.locator("#church-beacon-results .church-source-card").count();
  assert.ok(statewideRecords > 0, "global name search should find existing state-level diocesan records");
  const statewideCaveat = await page.locator("#church-beacon-results").innerText();
  assert.match(statewideCaveat, /physical worship location not verified/);
  assert.match(statewideCaveat, /service availability unknown/);

  await page.setViewportSize({ width: 320, height: 720 });
  const narrowMenuWidth = await page.locator("[data-lh-global-menu]").evaluate(node => node.getBoundingClientRect().width);
  assert.ok(narrowMenuWidth <= 320, "global navigation must fit narrow mobile screens");

  await page.goto(origin + "/us-grant-matrix.html?state=IN", {
    waitUntil: "domcontentloaded",
    timeout: 30000
  });
  await page.waitForFunction(() => {
    const summary = document.getElementById("usgm-summary")?.textContent || "";
    return summary.includes("Showing relevant funding pathways") ||
      summary.includes("No matching pathway") ||
      summary.includes("temporarily unavailable");
  }, { timeout: 20000 });
  const grantEntry = await page.evaluate(() => ({
    hasMetrics: Boolean(document.querySelector("#usgm-stats,.stat-grid")),
    search: Boolean(document.querySelector("#usgm-q[aria-label],label[for='usgm-q']")),
    applicant: Boolean(document.getElementById("usgm-applicant")),
    place: Boolean(document.getElementById("usgm-place")),
    advanced: Boolean(document.querySelector("details[aria-label='Advanced filters']")),
    cards: document.querySelectorAll("#usgm-cards .grant-card").length,
    summary: document.getElementById("usgm-summary")?.textContent || ""
  }));
  assert.equal(grantEntry.hasMetrics, false, "public grant discovery must not display aggregate KPI tiles");
  assert.equal(grantEntry.search, true, "plain-language search must be labeled");
  assert.equal(grantEntry.applicant, true);
  assert.equal(grantEntry.place, true);
  assert.equal(grantEntry.advanced, true);
  assert.match(grantEntry.summary, /funding pathways|matching pathway|temporarily unavailable/i);
  await page.locator("#usgm-q").fill("water");
  await page.locator("#usgm-applicant").selectOption("county");
  await page.locator("#usgm-place").fill("Posey");
  const grantDeepLink = await page.evaluate(() => Object.fromEntries(new URLSearchParams(location.search)));
  assert.equal(grantDeepLink.state, "IN");
  assert.equal(grantDeepLink.q, "water");
  assert.equal(grantDeepLink.applicant, "county");
  assert.equal(grantDeepLink.place, "Posey");
  const grantSourceLinks = await page.locator("#usgm-cards a[target='_blank']").evaluateAll(nodes =>
    nodes.map(node => ({ href: node.href, rel: node.rel })));
  assert.ok(grantSourceLinks.every(link => link.href.startsWith("https://") && link.rel.includes("noopener")));
  await page.setViewportSize({ width: 375, height: 812 });
  const grantMobile = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    fields: getComputedStyle(document.querySelector(".discovery-fields")).gridTemplateColumns
  }));
  assert.ok(grantMobile.document <= grantMobile.viewport, "grant discovery must not overflow the mobile viewport");

  console.log("Browser consumer contract passed: geography projections, deep links, responsive navigation, settings, church discovery, and guided grant discovery.");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
