(function () {
  "use strict";
  var root = document.getElementById("church-source-discovery");
  if (!root) return;
  var stateSelect = document.getElementById("church-source-state");
  var output = document.getElementById("church-beacon-results");
  var queryInput = document.getElementById("church-source-query");
  if (!stateSelect || !output) return;
  function add(parent, tag, value, className) {
    var node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    parent.appendChild(node);
    return node;
  }
  function render(items) {
    output.replaceChildren();
    var state = stateSelect.value;
    var query = queryInput.value.trim().toLowerCase();
    if (state === "ALL" && query.length < 2) {
      add(output, "p", "Enter at least two characters to search the national set of existing statewide church and faith-community source records.", "muted");
      return;
    }
    var entries = items.filter(function (item) {
      var inState = state === "ALL" || item.state === state;
      var matchesQuery = !query || (item.name + " " + (item.domain || "") + " " + (item.source_url || "")).toLowerCase().includes(query);
      return inState && matchesQuery && (item.category === "church" || item.category === "faith_community");
    }).sort(function (a, b) { return a.state.localeCompare(b.state) || a.name.localeCompare(b.name); });
    if (!entries.length) {
      add(output, "p", "No existing statewide faith-community source records are listed for this jurisdiction yet. Use the source finder above or invite an organization to register.", "muted");
      return;
    }
    entries.forEach(function (item) {
      var card = document.createElement("article");
      card.className = "church-source-card";
      add(card, "h3", item.name);
      add(card, "p", item.category === "church" ? "Church or denominational body" : "Faith-community organization", "muted");
      add(card, "p", "Statewide source record · " + item.state + " · physical worship location not verified · service availability unknown.", "source-role");
      if (item.source_url && /^https:\/\//.test(item.source_url)) {
        var link = document.createElement("a");
        link.href = item.source_url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Visit organization's official website";
        card.appendChild(link);
      }
      output.appendChild(card);
    });
  }
  fetch("./data/care/faith-beacons.json", { credentials: "same-origin", cache: "no-cache" })
    .then(function (response) {
      if (!response.ok) throw new Error("Beacon data unavailable.");
      return response.json();
    })
    .then(function (data) {
      if (!Array.isArray(data.items)) throw new Error("Beacon data format unsupported.");
      render(data.items);
      stateSelect.addEventListener("change", function () { render(data.items); });
      queryInput.addEventListener("input", function () { render(data.items); });
    })
    .catch(function () {
      output.textContent = "The existing statewide Beacon source records are temporarily unavailable. The national source finder remains available above.";
    });
})();