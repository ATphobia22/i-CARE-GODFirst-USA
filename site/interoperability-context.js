(() => {
  "use strict";
  const roots = document.querySelectorAll("[data-interoperability-context]");
  const states = [
    ["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["DC","District of Columbia"],["FL","Florida"],["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"],["PR","Puerto Rico"]
  ];
  const labels = [
    ["weather_alerts","Weather alerts"],
    ["climate_observations","Climate observations — not forecasts"],
    ["water_observations","Recent water observations — not forecasts"],
    ["disaster_declarations","Disaster and recovery context"],
    ["environmental_context","Environmental facility context"],
    ["community_context","Community planning context"],
    ["funding_opportunities","Grant and assistance opportunities"],
    ["procurement_opportunities","Public procurement opportunities"]
  ];
  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = String(value);
    return node;
  }
  function safeLink(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : null;
    } catch { return null; }
  }
  function render(root, data) {
    const output = root.querySelector("[data-context-results]");
    output.replaceChildren();
    let rendered = 0;
    for (const [key, heading] of labels) {
      const items = Array.isArray(data.groups?.[key]) ? data.groups[key] : [];
      if (!items.length) continue;
      const section = element("section","context-group");
      section.append(element("h3","",heading));
      for (const item of items.slice(0,12)) {
        const card = element("article","context-item");
        card.append(element("strong","",item.title || "Official-source record"));
        if (item.location) card.append(element("p","",item.location));
        if (item.status) card.append(element("p","context-meta","Status: " + item.status));
        if (item.value !== undefined) card.append(element("p","context-meta","Observation: " + item.value + (item.unit ? " " + item.unit : "")));
        if (item.observed_at) card.append(element("p","context-meta","Observed: " + item.observed_at));
        if (item.expires) card.append(element("p","context-meta","Alert expires: " + item.expires));
        const link = safeLink(item.source_url);
        if (link) {
          const a = element("a","");a.href=link;a.target="_blank";a.rel="noopener noreferrer";a.textContent="Open original source";
          card.append(a);
        }
        section.append(card);rendered++;
      }
      output.append(section);
    }
    if (!rendered) output.append(element("p","context-empty","No recent public-source records are available in this feed. This does not mean that no assistance, hazards, or community resources exist."));
    const note = element("p","context-note",data.help_note || "Confirm current information with the issuing agency. For local assistance, call 211.");
    output.append(note);
  }
  roots.forEach((root) => {
    const select = root.querySelector("select");
    const form = root.querySelector("form");
    const status = root.querySelector("[data-context-status]");
    const output = root.querySelector("[data-context-results]");
    states.forEach(([code,name]) => {
      const option = document.createElement("option");option.value=code;option.textContent=name;select.append(option);
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const state = select.value;
      if (!/^[A-Z]{2}$/.test(state)) { status.textContent="Choose a state or territory to continue.";return; }
      if (!window.GODFirstApi) { status.textContent="The assistance information service is unavailable. Use the existing directory or call 211.";return; }
      status.textContent="Connecting to official public information…";
      output.replaceChildren();
      try {
        const data = await window.GODFirstApi.communityContext(state);
        render(root,data);
        status.textContent="Public-source information for " + state + ". Each item links to its originating authority.";
      } catch (error) {
        status.textContent="Current public-source context could not be reached. The existing assistance directory remains available; call 211 for local help.";
        output.append(element("p","context-empty","No live information was retrieved. Do not interpret this as an all-clear."));
      }
    });
  });
})();
