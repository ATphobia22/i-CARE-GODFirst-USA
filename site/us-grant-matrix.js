"use strict";
(() => {
  const $ = (selector) => document.querySelector(selector);
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));
  const asText = (value) => Array.isArray(value) ? value.join(" ") : String(value ?? "");
  const normalize = (value) => asText(value).toLocaleLowerCase("en-US");
  const urlState = new URLSearchParams(location.search);
  let index = null, federal = null, stateCache = new Map(), allRecords = [], shown = 12, renderGeneration = 0;

  async function getJSON(url) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(url + " returned " + response.status);
    return response.json();
  }
  function statusPresentation(record) {
    const status = String(record.status || "verify").toLowerCase();
    const labels = {
      open:["open","Open — review the current notice"],
      closing_soon:["closing","Closing soon — confirm the official deadline"],
      closed:["closed","Closed — review future cycles"],
      pathway:["pathway","Funding pathway — check the agency schedule"],
      unavailable:["unavail","Official notice unavailable"],
      verify:["pathway","Verify the current notice"],
      program:["pathway","Program pathway — confirm current availability"]
    };
    const [className,label] = labels[status] || labels.verify;
    return '<span class="pill ' + className + '">' + esc(label) + '</span>';
  }
  function evidenceLabel(record) {
    const level = normalize(record.verification_level), evidence = normalize(record.evidence_label);
    if (level.includes("human") || evidence.includes("human")) return "Independently reviewed";
    if (level.includes("official") || evidence.includes("official")) return "Official source connected";
    if (level.includes("listed") || evidence.includes("listed")) return "Found in published source";
    if (level.includes("unavailable") || evidence.includes("unavailable")) return "Information not available";
    return "Verification status shown in source record";
  }
  function recordSearchText(record) {
    return normalize([
      record.title,record.agency,record.category,record.category_label,record.state,record.state_name,
      record.layer,record.funding_label,record.funding_type,record.project_area,record.project_type,
      record.eligible_applicants,record.applicant_types,record.geography,record.county,record.place,
      record.jurisdiction,record.notes
    ].join(" "));
  }
  function safeExternalHref(value) {
    try {
      const parsed = new URL(String(value || ""), location.origin);
      return parsed.protocol === "https:" ? parsed.href : "";
    } catch (_) { return ""; }
  }
  function card(record) {
    const federalRecord = record.state === "US" || record.state === "FED";
    const scope = federalRecord ? "Federal" : (record.state_name || record.state || "State / local");
    const sourceHref = safeExternalHref(record.source_url);
    const guidanceHref = safeExternalHref(record.documents_url);
    const officialLink = sourceHref
      ? '<a class="action primary" href="' + esc(sourceHref) + '" target="_blank" rel="noopener noreferrer">Review official source</a>'
      : '<span class="small">Official source link is not registered or is not a secure HTTPS URL. Consult the awarding agency before relying on this listing.</span>';
    const guidanceLink = guidanceHref && guidanceHref !== sourceHref
      ? '<a class="action" href="' + esc(guidanceHref) + '" target="_blank" rel="noopener noreferrer">Forms and guidance</a>' : "";
    const applicants = record.eligible_applicants || record.applicant_types || record.eligibility_examples || "Confirm eligible applicants in the official notice.";
    const deadline = record.close_date || "Not published in this record — confirm with the agency.";
    const geography = record.geography || record.jurisdiction || record.state_name || record.state || "Confirm service geography in the official notice.";
    const amount = record.amount ? '<br><strong>Published funding amount:</strong> ' + esc(record.amount) : "";
    const match = record.match_requirement || record.match || "";
    const notes = record.notes ? '<p>' + esc(String(record.notes).slice(0,360)) + '</p>' : "";
    return '<article class="grant-card"><div class="meta"><span class="pill">' + esc(scope) + '</span><span class="pill">' +
      esc(record.category_label || record.category || "Funding pathway") + '</span>' +
      (record.funding_label ? '<span class="pill">' + esc(record.funding_label) + '</span>' : "") +
      statusPresentation(record) + '</div><h3>' + esc(record.title || "Untitled funding pathway") +
      '</h3><p class="small">' + esc(record.agency || "Awarding agency not recorded") +
      '</p><div class="details"><strong>Who may be eligible:</strong> ' + esc(applicants) +
      '<br><strong>Where it applies:</strong> ' + esc(geography) +
      '<br><strong>Deadline:</strong> ' + esc(deadline) + amount +
      (match ? '<br><strong>Match / cost share:</strong> ' + esc(match) : "") +
      '<br><strong>Evidence status:</strong> ' + esc(evidenceLabel(record)) +
      '<br><strong>Last checked:</strong> ' + esc(record.last_checked || "Not recorded") +
      (record.next_check ? ' · <strong>Next review:</strong> ' + esc(record.next_check) : "") +
      (record.cadence ? '<br><strong>Agency review cadence:</strong> ' + esc(record.cadence) : "") +
      notes + '<p class="evidence-note">Eligibility is decided by the awarding agency, not this platform. Confirm current rules, deadlines, funding amounts, and match requirements in the official notice.</p></div><div class="toolrow">' +
      officialLink + guidanceLink + '</div></article>';
  }
  async function loadState(fips) {
    if (!stateCache.has(fips)) stateCache.set(fips, getJSON("./data/us-grant-matrix/states/" + encodeURIComponent(fips) + ".json"));
    try { return await stateCache.get(fips); }
    catch (error) { stateCache.delete(fips); throw error; }
  }
  async function recordsForScope(scope) {
    if (scope === "US") return federal.records;
    if (scope === "ALL") {
      const shards = await Promise.all(index.states.map((state) => loadState(state.state_fips)));
      return federal.records.concat(...shards.map((shard) => shard.records));
    }
    const state = index.states.find((item) => item.state === scope);
    if (!state) return [];
    const shard = await loadState(state.state_fips);
    return shard.records.concat(federal.records);
  }
  function selectValues(select, entries) {
    const fragment = document.createDocumentFragment();
    for (const [value,label] of entries) fragment.appendChild(new Option(label,value));
    select.appendChild(fragment);
  }
  function syncUrl() {
    const params = new URLSearchParams();
    const values = {
      q:$("#usgm-q").value.trim(),state:$("#usgm-scope").value,applicant:$("#usgm-applicant").value,
      place:$("#usgm-place").value.trim(),area:$("#usgm-cat").value,funding:$("#usgm-funding").value,
      status:$("#usgm-status").value,sort:$("#usgm-sort").value
    };
    for (const [key,value] of Object.entries(values)) {
      if (value && !((key === "state" && value === "ALL") || (key === "sort" && value === "opportunity"))) params.set(key,value);
    }
    const query = params.toString();
    history.replaceState(null,"",location.pathname + (query ? "?" + query : "") + location.hash);
  }
  function filteredRecords() {
    const query = normalize($("#usgm-q").value.trim()), place = normalize($("#usgm-place").value.trim());
    const applicant = normalize($("#usgm-applicant").value), area = $("#usgm-cat").value;
    const funding = normalize($("#usgm-funding").value), status = $("#usgm-status").value;
    const matches = allRecords.filter((record) => {
      const haystack = recordSearchText(record);
      const applicants = normalize([record.eligible_applicants,record.applicant_types,record.eligibility_examples].join(" "));
      const areaMatch = !area || record.category === area || record.category_label === area || normalize(record.project_area).includes(normalize(area));
      const fundingMatch = !funding || normalize([record.funding_type,record.funding_label,record.layer].join(" ")).includes(funding);
      const statusMatch = !status || normalize(record.status) === status;
      const placeMatch = !place || normalize([record.state,record.state_name,record.geography,record.jurisdiction,record.county,record.place,record.notes].join(" ")).includes(place);
      return (!query || haystack.includes(query)) && placeMatch && (!applicant || applicants.includes(applicant)) && areaMatch && fundingMatch && statusMatch;
    });
    const sort = $("#usgm-sort").value;
    if (sort === "deadline") matches.sort((a,b) => String(a.close_date || "9999").localeCompare(String(b.close_date || "9999")));
    else if (sort === "title") matches.sort((a,b) => String(a.title || "").localeCompare(String(b.title || "")));
    else {
      const rank = {open:0,closing_soon:0,pathway:1,program:1,verify:2,unavailable:3,closed:4};
      matches.sort((a,b) => (rank[a.status] ?? 2) - (rank[b.status] ?? 2) ||
        String(a.close_date || "9999").localeCompare(String(b.close_date || "9999")));
    }
    return matches;
  }
  function render() {
    const generation = ++renderGeneration, matches = filteredRecords();
    $("#usgm-cards").innerHTML = matches.slice(0,shown).map(card).join("") ||
      '<div class="empty-state"><h3>No close match found yet</h3><p>Try a broader project description, another applicant type, or a nearby jurisdiction. A listing is a starting point, not an eligibility decision.</p><a class="action" href="./apply.html">Prepare your application questions</a> <a class="action" href="./agency.html">Open the agency workspace</a></div>';
    $("#usgm-more").hidden = shown >= matches.length;
    const scope = $("#usgm-scope").selectedOptions[0]?.textContent || "the United States";
    $("#usgm-summary").textContent = matches.length
      ? "Showing relevant funding pathways for " + scope + ". Review the evidence label and open the official notice before taking action."
      : "No matching pathway is visible with these filters. Try widening the search or browse a state directly.";
    $("#usgm-dashboard").href = $("#usgm-scope").value.length === 2 && $("#usgm-scope").value !== "US"
      ? "./dashboard.html#" + encodeURIComponent($("#usgm-scope").value) : "./dashboard.html";
    if (generation === renderGeneration) syncUrl();
  }
  async function refreshScope() {
    const scope = $("#usgm-scope").value;
    $("#usgm-summary").textContent = "Finding the most relevant funding pathways…";
    $("#usgm-cards").setAttribute("aria-busy","true");
    try {
      allRecords = await recordsForScope(scope);
      shown = 12;
      render();
      await workerStatus(scope);
    } catch (_) {
      $("#usgm-summary").textContent = "Funding information is temporarily unavailable for this view. Please try again or browse the official agency directory.";
      $("#usgm-cards").innerHTML = '<div class="empty-state"><h3>We could not load this view</h3><p>No funding information has been invented or substituted. Please retry, or use the official source directory.</p><button class="action primary" id="usgm-retry" type="button">Try again</button></div>';
      $("#usgm-retry")?.addEventListener("click",refreshScope);
      $("#usgm-more").hidden = true;
    } finally { $("#usgm-cards").removeAttribute("aria-busy"); }
  }
  async function workerStatus(scope) {
    if (scope.length !== 2 || scope === "US") return;
    try {
      const response = await GODFirstApi.request("/v1/usa/" + encodeURIComponent(scope) + "/opportunities?limit=1");
      $("#usgm-summary").textContent += response.ok
        ? " A live agency connection responded; the published notice remains authoritative."
        : " The live agency connection is unavailable; the dated source snapshot is shown.";
    } catch (_) { $("#usgm-summary").textContent += " The live agency connection is unavailable; the dated source snapshot is shown."; }
  }
  function restoreUrlState() {
    const hashState = location.hash.replace(/^#/,"").toUpperCase(), state = urlState.get("state") || hashState || "ALL";
    const values = {
      "usgm-q":urlState.get("q") || "", "usgm-scope":state, "usgm-applicant":urlState.get("applicant") || "",
      "usgm-place":urlState.get("place") || "", "usgm-cat":urlState.get("area") || "",
      "usgm-funding":urlState.get("funding") || "", "usgm-status":urlState.get("status") || "",
      "usgm-sort":urlState.get("sort") || "opportunity"
    };
    for (const [id,value] of Object.entries(values)) {
      const control = $("#" + id);
      if (!control) continue;
      if (control.tagName === "SELECT") {
        if ([...control.options].some((option) => option.value === value)) control.value = value;
      } else {
        control.value = value;
      }
    }
  }
  async function init() {
    try {
      [index,federal] = await Promise.all([getJSON("./data/us-grant-matrix/index.json"),getJSON("./data/us-grant-matrix/federal.json")]);
      selectValues($("#usgm-scope"),index.states.map((state) => [state.state,state.state_name + " (" + state.state + ")"]));
      const categories = new Map(index.categories.map((category) => [category.id,category.label]));
      for (const record of federal.records) if (record.category) categories.set(record.category,record.category_label || record.category);
      selectValues($("#usgm-cat"),[...categories.entries()].sort((a,b) => a[1].localeCompare(b[1])));
      restoreUrlState();
      $("#usgm-states").innerHTML = index.states.map((state) =>
        '<button type="button" data-state="' + esc(state.state) + '" aria-label="Browse funding in ' + esc(state.state_name) + '">' +
        esc(state.state_name) + '<br><span class="small">Explore local and federal pathways</span></button>').join("");
      $("#usgm-states").querySelectorAll("button").forEach((button) => {
        button.addEventListener("click",async () => {
          $("#usgm-scope").value = button.dataset.state;
          await refreshScope();
          $("#usgm-find").scrollIntoView({behavior:"smooth",block:"start"});
          $("#usgm-q").focus({preventScroll:true});
        });
      });
      $("#usgm-search-form").addEventListener("submit",async (event) => { event.preventDefault(); await refreshScope(); });
      $("#usgm-clear").addEventListener("click",async () => {
        $("#usgm-search-form").reset();
        $("#usgm-scope").value = "ALL";
        $("#usgm-sort").value = "opportunity";
        await refreshScope();
        $("#usgm-q").focus();
      });
      for (const id of ["usgm-scope","usgm-applicant","usgm-place","usgm-cat","usgm-funding","usgm-status","usgm-sort"]) {
        $("#" + id).addEventListener("change",() => {
          if (id === "usgm-scope") refreshScope();
          else { shown = 12; render(); }
        });
      }
      $("#usgm-q").addEventListener("input",() => { shown = 12; render(); });
      $("#usgm-place").addEventListener("input",() => { shown = 12; render(); });
      $("#usgm-more").addEventListener("click",() => { shown += 12; render(); });
      await refreshScope();
    } catch (error) {
      $("#usgm-summary").textContent = "Funding information is temporarily unavailable. Please try again later.";
      $("#usgm-cards").innerHTML = '<div class="empty-state"><h3>We could not open the Grant Matrix</h3><p>Try again shortly, or use the agency and community guidance pages to continue.</p><a class="action" href="./agency.html">Agency workspace</a> <a class="action" href="./help.html">Help and guidance</a></div>';
      console.error(error);
    }
  }
  init();
})();
