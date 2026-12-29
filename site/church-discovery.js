(function () {
  "use strict";
  var root = document.getElementById("church-source-discovery");
  if (!root) return;
  var stateSelect = document.getElementById("church-source-state");
  var traditionSelect = document.getElementById("church-source-tradition");
  var queryInput = document.getElementById("church-source-query");
  var output = document.getElementById("church-source-results");
  var status = document.getElementById("church-source-status");
  var registryUrl = root.dataset.sourceRegistry || "./data/national/sources/church-discovery.json";
  var registry = null;
  function addText(parent, tag, text, className) {
    var node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    parent.appendChild(node);
    return node;
  }
  function sourceCard(source, role) {
    var article = document.createElement("article");
    article.className = "church-source-card";
    addText(article, "h3", source.name || source.source_name);
    addText(article, "p", source.owner || source.access_details || "", "muted");
    var link = document.createElement("a");
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Open official source";
    article.appendChild(link);
    if (source.portal_url) {
      var portal = document.createElement("a");
      portal.href = source.portal_url;
      portal.target = "_blank";
      portal.rel = "noopener noreferrer";
      portal.textContent = "Open registry portal";
      article.appendChild(document.createTextNode(" · "));
      article.appendChild(portal);
    }
    if (source.geographic_scope) addText(article, "p", source.geographic_scope);
    if (source.limitations) addText(article, "p", source.limitations, "muted");
    if (source.notes) addText(article, "p", source.notes, "muted");
    if (source.access_mode) addText(article, "p", "Access: " + source.access_mode, "muted");
    if (role) addText(article, "p", role, "source-role");
    return article;
  }
  function render() {
    if (!registry) return;
    var stateCode = stateSelect.value;
    var tradition = traditionSelect.value;
    output.replaceChildren();
    var state = registry.state_coverage.find(function (item) { return item.code === stateCode; });
    var query = queryInput.value.trim().toLowerCase();
    if (state) {
      addText(output, "h3", state.name + " legal-entity lookup");
      output.appendChild(sourceCard(state, "LEGAL ENTITY CORROBORATION ONLY — this is not a church directory and does not prove an active congregation, worship location, service, or partnership."));
    } else {
      addText(output, "p", "Select a state or territory to open its official legal-entity lookup. National congregation finders remain available across jurisdictions.", "muted");
    }
    var stateSourceIds = state ? new Set(state.discovery_source_ids || []) : null;
    var sources = registry.national_sources.filter(function (source) {
      var availableInState = !stateSourceIds || stateSourceIds.has(source.id);
      var matchesTradition = tradition === "all" || source.traditions.includes("all_traditions") ||
        source.traditions.includes("multi_tradition") || source.traditions.includes(tradition);
      var matchesQuery = !query || (source.name + " " + source.owner + " " + source.geographic_scope + " " + source.limitations).toLowerCase().includes(query);
      return availableInState && matchesTradition && matchesQuery;
    });
    var congregationFinders = sources.filter(function (source) { return source.source_role === "CONGREGATION_DISCOVERY"; });
    var networkSources = sources.filter(function (source) { return source.source_role === "DENOMINATIONAL_NETWORK_ROUTING"; });
    var contextSources = sources.filter(function (source) {
      return source.source_role !== "CONGREGATION_DISCOVERY" && source.source_role !== "DENOMINATIONAL_NETWORK_ROUTING";
    });
    addText(output, "h3", "National and regional congregation finders");
    if (!congregationFinders.length) addText(output, "p", "No congregation finder is currently indexed for this tradition. Use the organization registration pathway or nominate an authoritative source.", "muted");
    congregationFinders.forEach(function (source) {
      output.appendChild(sourceCard(source, "CONGREGATION DISCOVERY ONLY — confirm the congregation and public location directly. No bulk reuse or republication is authorized by this listing."));
    });
    if (networkSources.length) {
      addText(output, "h3", "Denominational networks and state associations");
      networkSources.forEach(function (source) {
        output.appendChild(sourceCard(source, "NETWORK ROUTING ONLY — follow the publisher's regional or local directory; this is not a congregation roster."));
      });
    }
    if (contextSources.length) {
      addText(output, "h3", "Cross-check, mapping and context sources");
      contextSources.forEach(function (source) {
        output.appendChild(sourceCard(source, source.source_role + " — context only; not a congregation list or proof of active worship."));
      });
    }
    addText(output, "p", "A source listing is a research lead, not a reviewed Beacon. i-CARE does not claim that this source is complete, current, or permissioned for bulk ingestion. Never infer a service offer from a congregation listing.", "source-caveat");
  }
  fetch(registryUrl, { credentials: "same-origin", cache: "no-cache" })
    .then(function (response) {
      if (!response.ok) throw new Error("Church discovery source registry unavailable.");
      return response.json();
    })
    .then(function (data) {
      if (data.schema !== "icare.church_discovery_sources.v1" || !Array.isArray(data.state_coverage) || !Array.isArray(data.national_sources)) {
        throw new Error("Church discovery source registry has an unsupported format.");
      }
      registry = data;
      stateSelect.replaceChildren();
      var placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Select a state";
      stateSelect.appendChild(placeholder);
      var allOption = document.createElement("option");
      allOption.value = "ALL";
      allOption.textContent = "All states and territories";
      stateSelect.appendChild(allOption);
      data.state_coverage.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (state) {
        var option = document.createElement("option");
        option.value = state.code;
        option.textContent = state.name;
        stateSelect.appendChild(option);
      });
      stateSelect.value = "IN";
      render();
      stateSelect.dispatchEvent(new Event("change"));
      status.textContent = "Source directory loaded. These are discovery and corroboration links, not verified service providers.";
    })
    .catch(function () {
      status.textContent = "The source directory is temporarily unavailable. You can still register your organization or use the reviewed organization directory.";
      output.textContent = "Church discovery sources could not be loaded. Please try again later.";
    });
  stateSelect.addEventListener("change", render);
  traditionSelect.addEventListener("change", render);
  queryInput.addEventListener("input", render);
})();