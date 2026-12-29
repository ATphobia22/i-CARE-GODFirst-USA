(() => {
  "use strict";
  const CHARTER = "God First. Love · Mercy · Amazing Grace. Care for every community: every state, county, township, and city.";
  const NO_BELIEF_GATE = "Faith is the charter, never a condition of service.";
  const routes = [
    ["Find","./index.html"],["Check","./apply.html"],["Prepare","./apply.html#application-preparation"],
    ["Track","./index.html#deadlines"],["Manage","./community.html"]
  ];
  const secondary = [["National Source Search","./source-search.html"],["Lighthouses","./lighthouses.html"],["Data & Proof","./lighthouses.html#data-proof"],["Help","./help.html"]];
  const path = location.pathname.toLowerCase();
  const current = path.endsWith("/") ? "index.html" : path.split("/").pop();
  const navLink = ([label,href]) => '<li><a href="' + href + '"' + ((href.split("#")[0].replace("./","") === current) ? ' aria-current="page"' : "") + '>' + label + '</a></li>';
  const shell = () => {
    if (document.querySelector(".gf-skip")) return;
    const skip = document.createElement("a");
    skip.className = "gf-skip"; skip.href = "#main-content"; skip.textContent = "Skip to main content";
    const banner = document.createElement("div");
    banner.className = "gf-banner";
    banner.innerHTML = '<div class="gf-banner-inner"><span>independent platform, not a government agency. Apply only through the awarding agency.</span><span class="gf-sync">Interface local time: <time class="gf-shell-time"></time> · Data freshness: source-specific timestamps on each record</span><span><a href="./lighthouses.html">Sources &amp; data proof</a></span></div>';
    const header = document.createElement("header");
    header.className = "gf-header";
    header.innerHTML = '<div class="gf-header-inner"><a class="gf-brand" href="./index.html"><img src="./icons/icon.svg" alt="" width="52" height="52"><span>i-CARE GODFirst Edition<small>Love · Mercy · Amazing Grace</small></span></a><form class="gf-search" role="search" action="./catalog.html" method="get"><label class="visually-hidden" for="gf-search-query">Search opportunities, places, agencies and guidance</label><select aria-label="Search scope" name="scope"><option value="all">All</option><option value="opportunities">Opportunities</option><option value="places">Places</option><option value="agencies">Agencies</option><option value="guidance">Guidance</option></select><input id="gf-search-query" name="q" type="search" placeholder="Search opportunities, places, agencies…"><button type="submit">Search</button></form><div class="gf-place-wrap"><span>Place scope</span><a class="gf-place" href="./index.html#state">Choose a place on the dashboard</a></div></div>';
    const nav = document.createElement("nav");
    nav.className = "gf-service-nav"; nav.setAttribute("aria-label","Main service navigation");
    nav.innerHTML = '<ul>' + routes.map(navLink).join("") + '<li class="gf-secondary-nav" aria-label="More resources">' + secondary.map(([label,href]) => '<a href="' + href + '">' + label + '</a>').join("") + '</li></ul>';
    const signals = document.createElement("section");
    signals.className = "gf-beaconbar"; signals.setAttribute("aria-label","Platform proof signals");
    signals.innerHTML = '<a class="gf-signal" href="./lighthouses.html"><span class="gf-signal-mark"></span><span><strong>Source-backed listings</strong><br>Verify each source before acting</span></a><a class="gf-signal" href="./index.html#deadlines"><span class="gf-signal-mark gold"></span><span><strong>Deadline awareness</strong><br>Check current agency notices</span></a><a class="gf-signal" href="./lighthouses.html#data-proof"><span class="gf-signal-mark gray"></span><span><strong>Evidence &amp; freshness</strong><br>See status, vintage and updates</span></a>';
    const charter = document.createElement("p");
    charter.className = "gf-charter"; charter.textContent = CHARTER;
    const breadcrumb = document.createElement("nav");
    breadcrumb.className = "gf-place-crumb"; breadcrumb.setAttribute("aria-label","Geographic breadcrumb");
    breadcrumb.innerHTML = '<ol><li><a href="./index.html">United States</a></li></ol>';
    const footer = document.createElement("footer");
    footer.className = "gf-footer";
    footer.innerHTML = '<div class="gf-footer-inner"><div><p><strong>i-CARE GODFirst Edition</strong> · Independent community information platform</p><p class="gf-footer-policy">' + NO_BELIEF_GATE + '</p><small>Not a government agency. Government agencies retain authority over eligibility, awards, deadlines and services. Confirm details with the awarding agency.</small><p><small>Operator: i-CARE GODFirst Edition project · GPL-3.0</small></p></div><nav class="gf-footer-links" aria-label="Footer"><a href="./help.html">Help &amp; accessibility</a><a href="./privacy.html">Privacy</a><a href="./terms.html">Terms</a><a href="./lighthouses.html">Sources &amp; proof</a><a href="./community.html#corrections">Corrections</a><a href="https://www.gnu.org/licenses/gpl-3.0.html" rel="noopener noreferrer">GPL-3.0</a></nav></div>';
    const body = document.body;
    body.insertBefore(skip, body.firstChild);
    body.insertBefore(banner, skip.nextSibling);
    body.insertBefore(header, banner.nextSibling);
    body.insertBefore(nav, header.nextSibling);
    body.insertBefore(signals, nav.nextSibling);
    body.insertBefore(charter, signals.nextSibling);
    body.insertBefore(breadcrumb, charter.nextSibling);
    const main = document.querySelector("main");
    if (main && !main.id) main.id = "main-content";
    if (main) main.setAttribute("tabindex","-1");
    else {
      const target = document.querySelector("h1, [role=main]");
      if (target && !target.id) target.id = "main-content";
      else if (!target) { const content = document.createElement("main"); content.id = "main-content"; while (charter.nextSibling && charter.nextSibling !== footer) content.append(charter.nextSibling); body.append(content); }
    }
    body.append(footer);
    const updateClock = () => {
      const now = new Date();
      const formatter = new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"medium",timeZoneName:"short"});
      document.querySelectorAll(".gf-shell-time").forEach(node => { node.textContent = formatter.format(now); node.dateTime = now.toISOString(); });
    };
    updateClock();
    window.setInterval(updateClock,1000);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",shell,{once:true});
  else shell();
  window.GODFirstBrand = Object.freeze({charter:CHARTER,noBeliefGate:NO_BELIEF_GATE,version:"1.0.0"});
})();
