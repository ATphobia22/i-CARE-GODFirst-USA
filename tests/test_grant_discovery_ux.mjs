import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../site/us-grant-matrix.html", import.meta.url), "utf8");
const js = readFileSync(new URL("../site/us-grant-matrix.js", import.meta.url), "utf8");

test("grant discovery runtime parses as executable JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(js, { filename: "site/us-grant-matrix.js" }));
});

test("public grant discovery starts with a plain-language, accessible path", () => {
  assert.match(html, /Find funding for your community/);
  assert.match(html, /id="usgm-q"/);
  assert.match(html, /id="usgm-scope"/);
  assert.match(html, /id="usgm-applicant"/);
  assert.match(html, /id="usgm-place"/);
  assert.match(html, /aria-label="Advanced filters"/);
});

test("public Grant Matrix does not expose aggregate counters", () => {
  assert.doesNotMatch(html, /id="usgm-stats"|<div class="stat-grid"|id="st-records"|id="st-fed"|id="st-path"|id="st-cur"|id="st-stateprog"/);
  assert.doesNotMatch(js, /records_total|federal_opportunities|state_pathways|state_programs\s*\|\|\s*0|d\.total|list\.length\} United States Grant Matrix records/);
});

test("grant cards explain evidence, eligibility limits, and official next steps", () => {
  assert.match(js, /Evidence status/);
  assert.match(js, /Eligibility is decided by the awarding agency/);
  assert.match(js, /Official source/);
  assert.match(js, /last_checked/);
});

test("discovery filters include applicant, geography, project area, and notice status", () => {
  assert.match(js, /eligible_applicants/);
  assert.match(js, /usgm-place/);
  assert.match(js, /usgm-cat/);
  assert.match(js, /usgm-status/);
});

test("discovery state is shareable through URL query parameters", () => {
  assert.match(js, /URLSearchParams/);
  assert.match(js, /history\.replaceState/);
  assert.match(js, /state/);
});

test("guided discovery assets participate in the versioned offline cache", () => {
  const serviceWorker = readFileSync(new URL("../site/service-worker.js", import.meta.url), "utf8");
  assert.match(serviceWorker, /icare-godfirst-usa-v43/);
  assert.match(serviceWorker, /\.\/grant-discovery\.css/);
  assert.match(serviceWorker, /\.\/data\/us-grant-matrix\/index\.json/);
  assert.match(serviceWorker, /\.\/data\/us-grant-matrix\/federal\.json/);
});

test("external grant source links are restricted to HTTPS", () => {
  assert.match(js, /function safeExternalHref/);
  assert.match(js, /parsed\.protocol === "https:"/);
  assert.match(js, /noopener noreferrer/);
});

test("deep-link restoration handles text inputs separately from select options", () => {
  assert.match(js, /control\.tagName === "SELECT"/);
  assert.match(js, /else \{\s*control\.value = value;/);
});
