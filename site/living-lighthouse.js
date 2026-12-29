/**
 * Living Lighthouse Experience — Love · Mercy · Amazing Grace
 * Help is never conditioned on belief. Official sites remain the apply door.
 */
(function () {
  "use strict";

  const NEEDS = [
    { id: "food", label: "Food", pillar: "love",
      cards: [
        { title: "Community food help (211)", body: "Find pantries and meal programs near you through your local 211.", href: "tel:211", cta: "Call 211", pillar: "love" },
        { title: "SNAP state directory (USDA)", body: "Official state SNAP portals — apply only on the government site.", href: "https://www.fns.usda.gov/snap/state-directory", cta: "Open SNAP directory", pillar: "love" }
      ]},
    { id: "home", label: "Home / Rent", pillar: "love",
      cards: [
        { title: "Housing & community help", body: "211 can connect you to local housing and shelter resources.", href: "tel:211", cta: "Call 211", pillar: "love" },
        { title: "Care & housing paths on iCARE", body: "Explore care resources and official links we have verified.", href: "./care.html", cta: "Open Care", pillar: "love" }
      ]},
    { id: "heat", label: "Heat / Lights", pillar: "mercy",
      cards: [
        { title: "LIHEAP energy assistance map", body: "Find your state LIHEAP contact on the official ACF map.", href: "https://www.acf.hhs.gov/ocs/map/liheap-map", cta: "Open LIHEAP map", pillar: "mercy" },
        { title: "Utility crisis via 211", body: "Many communities route shutoff help through 211.", href: "tel:211", cta: "Call 211", pillar: "mercy" }
      ]},
    { id: "health", label: "Health", pillar: "mercy",
      cards: [
        { title: "Social Security (official)", body: "SSA benefits and services — use the official site only.", href: "https://www.ssa.gov/", cta: "Open SSA", pillar: "mercy" },
        { title: "Care pathways", body: "Health and caregiver resources curated on this platform.", href: "./care.html", cta: "Open Care", pillar: "mercy" }
      ]},
    { id: "work", label: "Work", pillar: "grace",
      cards: [
        { title: "Grant & opportunity matrix", body: "Explore funding doors — apply on official agency sites.", href: "./us-grant-matrix.html", cta: "Open matrix", pillar: "grace" },
        { title: "Community & workforce links", body: "Local community pages and partner pathways.", href: "./community.html", cta: "Open community", pillar: "grace" }
      ]},
    { id: "family", label: "Family", pillar: "love",
      cards: [
        { title: "Family & community support", body: "211 and local partners for family needs.", href: "tel:211", cta: "Call 211", pillar: "love" },
        { title: "Churches & lighthouses", body: "Find community beacons that lift people by being there.", href: "./churches.html", cta: "Open churches", pillar: "love" }
      ]},
    { id: "crisis", label: "Crisis", pillar: "mercy",
      cards: [
        { title: "Emergency", body: "If you or someone else is in immediate danger, call 911 now.", href: "tel:911", cta: "Call 911", pillar: "mercy" },
        { title: "Suicide & crisis lifeline", body: "988 is free, confidential, 24/7.", href: "tel:988", cta: "Call 988", pillar: "mercy" },
        { title: "Community crisis help", body: "211 can connect local crisis and shelter resources.", href: "tel:211", cta: "Call 211", pillar: "mercy" }
      ]},
    { id: "other", label: "Something else", pillar: "grace",
      cards: [
        { title: "Lighthouse map & catalog", body: "Browse verified sources and the national catalog.", href: "./lighthouses.html", cta: "Open lighthouses", pillar: "grace" },
        { title: "Help & how to use iCARE", body: "Plain-language help for neighbors and partners.", href: "./help.html", cta: "Open help", pillar: "grace" }
      ]}
  ];

  const SHELF = [
    { name: "SNAP (food benefits)", note: "USDA state directory", href: "https://www.fns.usda.gov/snap/state-directory", pillar: "love" },
    { name: "LIHEAP (energy)", note: "ACF state contacts map", href: "https://www.acf.hhs.gov/ocs/map/liheap-map", pillar: "mercy" },
    { name: "Social Security", note: "SSA official site", href: "https://www.ssa.gov/", pillar: "mercy" },
    { name: "211 community services", note: "Local help line", href: "tel:211", pillar: "love" },
    { name: "988 crisis lifeline", note: "24/7", href: "tel:988", pillar: "mercy" },
    { name: "Grant matrix", note: "iCARE opportunity doors", href: "./us-grant-matrix.html", pillar: "grace" },
    { name: "Lighthouses", note: "Community beacons", href: "./lighthouses.html", pillar: "love" },
    { name: "Churches & partners", note: "Faith & community", href: "./churches.html", pillar: "love" },
    { name: "Agency Harbor", note: "Administrator view", href: "./harbor.html", pillar: "grace" },
    { name: "Care resources", note: "Health & caregiver", href: "./care.html", pillar: "mercy" },
    { name: "Help center", note: "How this works", href: "./help.html", pillar: "grace" },
    { name: "Community", note: "Local pathways", href: "./community.html", pillar: "grace" }
  ];

  function el(tag, attrs, html) {
    const n = document.createElement(tag);
    if (attrs) Object.entries(attrs).forEach(function (kv) {
      var k = kv[0], v = kv[1];
      if (k === "className") n.className = v;
      else n.setAttribute(k, v);
    });
    if (html != null) n.innerHTML = html;
    return n;
  }

  function renderCards(container, cards) {
    container.innerHTML = "";
    cards.forEach(function (c) {
      var card = el("article", { className: "ll-card", "data-pillar": c.pillar || "grace" });
      card.innerHTML =
        '<div class="ll-badge">' + (c.pillar || "grace").toUpperCase() + " · official / verified path</div>" +
        "<h3>" + c.title + "</h3>" +
        "<p>" + c.body + "</p>" +
        '<div class="ll-actions"><a class="ll-btn" href="' + c.href + '" rel="noopener">' + c.cta + "</a></div>";
      container.appendChild(card);
    });
  }

  function buildDeck(mount) {
    var deck = el("section", { className: "ll-deck", id: "living-lighthouse", "aria-label": "Living Lighthouse" });
    deck.innerHTML =
      '<p class="ll-eyebrow">Living Lighthouse · Love · Mercy · Amazing Grace</p>' +
      "<h2>You are in the light. What do you need most right now?</h2>" +
      '<p class="ll-sub">We point to official doors and local help. Faith is our charter — never a condition of service.</p>' +
      '<div class="ll-mercy-strip" role="group" aria-label="Crisis and community help">' +
      '<a data-kind="911" href="tel:911">911 Emergency</a>' +
      '<a data-kind="988" href="tel:988">988 Crisis</a>' +
      '<a data-kind="211" href="tel:211">211 Community</a></div>' +
      '<div class="ll-beams" role="group" aria-label="Choose a path">' +
      '<button type="button" class="ll-beam" data-beam="love" aria-pressed="false">Love<small>Food, home, belonging</small></button>' +
      '<button type="button" class="ll-beam" data-beam="mercy" aria-pressed="false">Mercy<small>Crisis, relief, second chances</small></button>' +
      '<button type="button" class="ll-beam" data-beam="grace" aria-pressed="false">Grace<small>Pathways, grants, work</small></button></div>' +
      '<div class="ll-ask"><label id="ll-need-label">Or pick a need</label><div class="ll-chips" role="group" aria-labelledby="ll-need-label"></div></div>' +
      '<div class="ll-results" id="ll-results" aria-live="polite"></div>' +
      '<div class="ll-controls">' +
      '<button type="button" class="ll-mercy-toggle" aria-pressed="false">Mercy Mode</button>' +
      '<button type="button" class="ll-scroll-shelf">One Place Shelf</button>' +
      '<button type="button" class="ll-scroll-path">Path of Grace</button></div>';

    var chips = deck.querySelector(".ll-chips");
    var results = deck.querySelector("#ll-results");
    NEEDS.forEach(function (n) {
      var b = el("button", { type: "button", "aria-pressed": "false", "data-need": n.id });
      b.textContent = n.label;
      b.addEventListener("click", function () {
        chips.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
        b.setAttribute("aria-pressed", "true");
        deck.querySelectorAll(".ll-beam").forEach(function (x) {
          x.setAttribute("aria-pressed", String(x.getAttribute("data-beam") === n.pillar));
        });
        renderCards(results, n.cards);
        if (n.id === "crisis") document.documentElement.classList.add("ll-mercy-mode");
      });
      chips.appendChild(b);
    });

    deck.querySelectorAll(".ll-beam").forEach(function (beam) {
      beam.addEventListener("click", function () {
        var pillar = beam.getAttribute("data-beam");
        deck.querySelectorAll(".ll-beam").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
        beam.setAttribute("aria-pressed", "true");
        var cards = NEEDS.filter(function (n) { return n.pillar === pillar; })
          .reduce(function (a, n) { return a.concat(n.cards); }, []).slice(0, 4);
        renderCards(results, cards);
      });
    });

    deck.querySelector(".ll-mercy-toggle").addEventListener("click", function () {
      var on = !document.documentElement.classList.contains("ll-mercy-mode");
      document.documentElement.classList.toggle("ll-mercy-mode", on);
      this.setAttribute("aria-pressed", String(on));
      this.textContent = on ? "Exit Mercy Mode" : "Mercy Mode";
      if (on) {
        var crisis = NEEDS.filter(function (n) { return n.id === "crisis"; })[0];
        renderCards(results, crisis.cards);
      }
    });
    deck.querySelector(".ll-scroll-shelf").addEventListener("click", function () {
      var t = document.getElementById("ll-one-place-shelf");
      if (t) t.scrollIntoView({ behavior: "smooth" });
    });
    deck.querySelector(".ll-scroll-path").addEventListener("click", function () {
      var t = document.getElementById("ll-path-of-grace");
      if (t) t.scrollIntoView({ behavior: "smooth" });
    });

    mount.appendChild(deck);
  }

  function buildShelf(mount) {
    var sec = el("section", { className: "ll-shelf", id: "ll-one-place-shelf", "aria-label": "One Place Shelf" });
    sec.innerHTML =
      "<h2>One Place Shelf</h2>" +
      '<p class="ll-shelf-note">Disjointed agencies, one calm shelf. Applications stay on official sites.</p>' +
      '<div class="ll-shelf-grid"></div>';
    var grid = sec.querySelector(".ll-shelf-grid");
    SHELF.forEach(function (s) {
      var item = el("div", { className: "ll-shelf-item" });
      item.innerHTML =
        "<strong>" + s.name + "</strong>" +
        "<span>" + s.note + " · " + s.pillar + "</span>" +
        '<a href="' + s.href + '" rel="noopener">Open</a>';
      grid.appendChild(item);
    });
    mount.appendChild(sec);
  }

  function buildPath(mount) {
    var sec = el("section", { className: "ll-path", id: "ll-path-of-grace", "aria-label": "Path of Grace" });
    sec.innerHTML =
      "<h2>Path of Grace</h2>" +
      "<p>Find → Understand → Prepare → Apply on the official site → Return.</p>" +
      "<ol>" +
      "<li><strong>Find</strong> — beams or need chips above.</li>" +
      "<li><strong>Understand</strong> — read the card; open the official link.</li>" +
      "<li><strong>Prepare</strong> — checklist below (stays on this device).</li>" +
      "<li><strong>Apply elsewhere</strong> — awarding agency site only.</li>" +
      "<li><strong>Return</strong> — next need, same lighthouse.</li></ol>" +
      '<ul class="ll-checklist" id="ll-checklist"></ul>';
    var items = [
      "Photo ID (if you have one)",
      "Proof of address (mail, lease, or official letter)",
      "Income information you already have",
      "Household member names and birthdates",
      "Any shutoff or eviction notice (if that is your need)",
      "SSNs only if the official form asks — never share them on this site"
    ];
    var ul = sec.querySelector("#ll-checklist");
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem("icare-ll-checklist") || "{}"); } catch (e) {}
    items.forEach(function (text, i) {
      var id = "ll-ck-" + i;
      var li = el("li");
      li.innerHTML = '<input type="checkbox" id="' + id + '"' + (saved[id] ? " checked" : "") +
        ' /> <label for="' + id + '">' + text + "</label>";
      li.querySelector("input").addEventListener("change", function (e) {
        saved[id] = e.target.checked;
        try { localStorage.setItem("icare-ll-checklist", JSON.stringify(saved)); } catch (err) {}
      });
      ul.appendChild(li);
    });
    mount.appendChild(sec);
  }

  function buildHarbor(mount) {
    var sec = el("section", { className: "ll-harbor", id: "ll-harbor", "aria-label": "Harbor Dashboard" });
    sec.innerHTML =
      "<h2>Harbor Dashboard · Agency view</h2>" +
      "<p>Coverage and official doors at a glance. No personal case data.</p>" +
      '<div class="ll-harbor-grid">' +
      '<div class="ll-harbor-metric"><b>52</b><span>State packages</span></div>' +
      '<div class="ll-harbor-metric"><b>52</b><span>Public-safety trios</span></div>' +
      '<div class="ll-harbor-metric"><b>3</b><span>Crisis doors</span></div>' +
      '<div class="ll-harbor-metric"><b>1</b><span>National matrix</span></div></div>' +
      "<table><thead><tr><th>Door</th><th>Pillar</th><th>Action</th></tr></thead><tbody>" +
      SHELF.slice(0, 8).map(function (s) {
        return "<tr><td>" + s.name + "</td><td>" + s.pillar + "</td><td><a href=\"" + s.href + "\">Open</a></td></tr>";
      }).join("") +
      "</tbody></table>" +
      '<p style="margin-top:0.75rem;font-size:0.85rem;opacity:0.85">Honesty: published coverage, not local facility counts. Local help via 211.</p>';
    mount.appendChild(sec);
  }

  function ensureCss() {
    if (document.querySelector('link[data-ll-css]')) return;
    var l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "./living-lighthouse.css";
    l.setAttribute("data-ll-css", "1");
    document.head.appendChild(l);
  }

  function mountAll() {
    ensureCss();
    var host = document.getElementById("ll-root");
    if (!host) {
      host = el("div", { id: "ll-root" });
      var main = document.getElementById("main-content") || document.querySelector("main") || document.body;
      if (main.firstChild) main.insertBefore(host, main.firstChild);
      else main.appendChild(host);
    }
    if (host.getAttribute("data-ll-ready")) return;
    host.setAttribute("data-ll-ready", "1");
    buildDeck(host);
    buildShelf(host);
    buildPath(host);
    var path = location.pathname.toLowerCase();
    if (path.indexOf("harbor") !== -1 || path.indexOf("agency") !== -1 || path.indexOf("dashboard") !== -1) {
      buildHarbor(host);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountAll);
  else mountAll();
})();
