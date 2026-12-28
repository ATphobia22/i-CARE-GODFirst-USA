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

  console.log("Browser consumer contract passed: state and county GEOID changes update map/list/table/agency projections and deep links.");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
