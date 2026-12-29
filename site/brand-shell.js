(() => {
  "use strict";
  const CHARTER = "God First. Love · Mercy · Amazing Grace. Care for every community: every state, county, township, and city.";
  const NO_BELIEF_GATE = "Faith is the charter, never a condition of service.";
  const FRESHNESS_POLICY = "Data freshness: source-specific timestamps on each record";
  const routes = [
    ["Find","./index.html"],["Check","./apply.html"],["Prepare","./apply.html#application-preparation"],
    ["Track","./index.html#deadlines"],["Manage","./community.html"],["Harbor","./harbor.html"]
  ];
  const secondary = [["National Source Search","./source-search.html"],["Lighthouses","./lighthouses.html"],["Data & Proof","./lighthouses.html#data-proof"],["Help","./help.html"],["Harbor","./harbor.html"]];
  const path = location.pathname.toLowerCase();
  const current = path.endsWith("/") ? "index.html" : path.split("/").pop();
  const navLink = ([label,href]) => '<li><a href="' + href + '"' + ((href.split("#")[0].replace("./","") === current) ? ' aria-current="page"' : "") + '>' + label + '</a></li>';
  const shell = () => {
    if (document.querySelector(".gf-skip")) return;
    const skip = document.createElement("a");
    skip.className = "gf-skip"; skip.href = "#main-content"; skip.textContent = "Skip to main content";
    const banner = document.createElement("div");
    banner.className = "gf-banner";
    banner.innerHTML = '<div class="gf-banner-inner"><span>independent platform, not a government agency. Apply only through the awarding agency.</span><span class="gf-sync">Interface local time: <time class="gf-shell-time"></time></span></div>';
    const header = document.createElement("header");
    header.className = "gf-header";
    header.innerHTML = '<div class="gf-header-inner"><a class="gf-brand" href="./index.html">iCARE GODFirst</a><nav class="gf-nav" aria-label="Primary"><ul>' + routes.map(navLink).join("") + '</ul></nav><button type="button" class="gf-menu-btn" aria-expanded="false" aria-controls="gf-drawer">Menu</button></div>';
    const drawer = document.createElement("div");
    drawer.id = "gf-drawer"; drawer.className = "gf-drawer"; drawer.hidden = true;
    drawer.innerHTML = '<nav aria-label="More"><ul>' + secondary.map(navLink).join("") + '</ul></nav><p class="gf-charter">' + CHARTER + '</p><p class="gf-charter">' + NO_BELIEF_GATE + '</p><p class="gf-charter">' + FRESHNESS_POLICY + '</p>';
    document.body.prepend(drawer); document.body.prepend(header); document.body.prepend(banner); document.body.prepend(skip);
    const btn = header.querySelector(".gf-menu-btn");
    btn.addEventListener("click", () => { const open = drawer.hidden; drawer.hidden = !open; btn.setAttribute("aria-expanded", open ? "true" : "false"); });
    const tick = () => { document.querySelectorAll(".gf-shell-time").forEach(el => { el.textContent = new Date().toLocaleString(); }); };
    tick(); setInterval(tick, 30000);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", shell); else shell();

  // UX adaptive + Living Lighthouse
  try {
    if (!document.querySelector('link[data-icare-ux]')) {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = './ux-adaptive.css'; l.setAttribute('data-icare-ux', '1');
      document.head.appendChild(l);
    }
    if (!document.querySelector('link[data-ll-css]')) {
      const l2 = document.createElement('link');
      l2.rel = 'stylesheet'; l2.href = './living-lighthouse.css'; l2.setAttribute('data-ll-css', '1');
      document.head.appendChild(l2);
    }
    if (!document.querySelector('script[data-icare-ux]')) {
      const s = document.createElement('script');
      s.src = './ux-shell.js'; s.defer = true; s.setAttribute('data-icare-ux', '1');
      (document.body || document.documentElement).appendChild(s);
    }
    if (!document.querySelector('script[data-ll-js]')) {
      const s2 = document.createElement('script');
      s2.src = './living-lighthouse.js'; s2.defer = true; s2.setAttribute('data-ll-js', '1');
      (document.body || document.documentElement).appendChild(s2);
    }
  } catch (_) {}
})();
