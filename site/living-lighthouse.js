/**
 * Living Lighthouse Dashboard — layout inspired by the Harbor / Open Doors reference.
 * Sample metrics are UI placeholders only. Live help: 911 · 988 · 211.
 * Faith is the charter, never a condition of service.
 * Mobile: collapsible sidebar drawer (Menu / Close / Escape / backdrop).
 */
(function () {
  "use strict";

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "className") n.className = attrs[k];
        else if (k === "text") n.textContent = attrs[k];
        else if (k === "html") n.innerHTML = attrs[k];
        else if (k.slice(0, 2) === "on" && typeof attrs[k] === "function") n.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        else n.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c == null) return;
      n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return n;
  }

  function buildApp(host) {
    var app = el("div", { className: "ll-app", id: "ll-app" });

    var sidebar = el("aside", { className: "ll-sidebar", id: "ll-sidebar", "aria-label": "Living Lighthouse navigation" }, [
      el("div", { className: "ll-brand" }, [
        el("div", { className: "ll-brand-mark", "aria-hidden": "true" }),
        el("div", null, [
          el("h1", { text: "i-CARE GODFirst USA" }),
          el("p", { text: "Lighthouse Experience · Grace, Love & Guidance" })
        ])
      ]),
      el("a", { className: "ll-nav-item is-active", href: "#ll-dashboard", text: "Dashboard Overview" }),
      el("a", { className: "ll-nav-item", href: "./lighthouses.html", text: "Universal Resource Directory" }),
      el("a", { className: "ll-nav-item", href: "./care.html", text: "Guided Care Pathways" }),
      el("a", { className: "ll-nav-item", href: "tel:911", text: "Crisis & Urgent Help" }),
      el("a", { className: "ll-nav-item", href: "./churches.html", text: "Faith & Community Network" }),
      el("a", { className: "ll-nav-item", href: "./hope.html", text: "Prayer & Care Requests" }),
      el("a", { className: "ll-nav-item", href: "./harbor.html", text: "Analytics & Impact" }),
      el("a", { className: "ll-nav-item", href: "./help.html", text: "Settings & Help" })
    ]);

    var main = el("div", { className: "ll-main" });
    var menuBtn = el("button", {
      type: "button",
      className: "ll-menu-btn",
      "aria-expanded": "false",
      "aria-controls": "ll-sidebar",
      text: "Menu",
      onclick: function () {
        var open = !app.classList.contains("ll-nav-open");
        app.classList.toggle("ll-nav-open", open);
        menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
        menuBtn.textContent = open ? "Close" : "Menu";
      }
    });
    var top = el("div", { className: "ll-topbar" }, [
      menuBtn,
      el("form", { className: "ll-search", role: "search", onsubmit: function (e) {
        e.preventDefault();
        var q = (e.target.querySelector("input") || {}).value || "";
        if (/suicid|kill myself|want to die|self.?harm/i.test(q)) { window.location.href = "tel:988"; return; }
        if (/emergency|bleeding|overdose|gun/i.test(q)) { window.location.href = "tel:911"; return; }
        window.location.href = "tel:211";
      }}, [
        el("input", { type: "search", name: "q", placeholder: "Search resources, shelter, meals, healthcare, counseling, or prayer…", "aria-label": "Search for refuge" }),
        el("button", { type: "submit", text: "Find Refuge" })
      ])
    ]);

    var content = el("div", { className: "ll-content", id: "ll-dashboard" });
    content.appendChild(el("p", { className: "ll-verse", text: "“Let your light so shine… that they may see your good works and glorify your Father in heaven.” — Matthew 5:16" }));

    var welcome = el("div", { className: "ll-welcome" }, [
      el("div", null, [
        el("h2", { text: "Welcome to the Living Lighthouse" }),
        el("p", { className: "ll-sub", text: "Guiding our neighbors through mercy, provision, and dignity. Help is never conditioned on belief." })
      ]),
      el("div", { className: "ll-toggle", role: "group", "aria-label": "View mode" }, [
        el("button", { type: "button", className: "is-on", id: "ll-btn-resident", text: "I Need Guidance", onclick: function () {
          document.documentElement.classList.remove("ll-agency");
          document.documentElement.classList.add("ll-resident");
          document.getElementById("ll-btn-resident").classList.add("is-on");
          document.getElementById("ll-btn-agency").classList.remove("is-on");
        }}),
        el("button", { type: "button", id: "ll-btn-agency", text: "I Am Serving", onclick: function () {
          document.documentElement.classList.add("ll-agency");
          document.documentElement.classList.remove("ll-resident");
          document.getElementById("ll-btn-agency").classList.add("is-on");
          document.getElementById("ll-btn-resident").classList.remove("is-on");
        }})
      ])
    ]);
    content.appendChild(welcome);

    content.appendChild(el("div", { className: "ll-mercy-bar", "aria-label": "One Front Door" }, [
      el("a", { href: "tel:911", "data-k": "911", text: "911 Emergency" }),
      el("a", { href: "tel:988", "data-k": "988", text: "988 Crisis" }),
      el("a", { href: "tel:211", "data-k": "211", text: "211 Community" })
    ]));

    content.appendChild(el("p", { style: "font-weight:700;margin:0 0 0.5rem;color:#1a2332", text: "‘Open Doors’ Provision Cards" }));
    content.appendChild(el("div", { className: "ll-provision ll-resident-only" }, [
      el("div", { className: "ll-prov-card", "data-tone": "shelter" }, [
        el("h3", { text: "Immediate Shelter & Haven" }),
        el("div", { className: "ll-metric", text: "Call 211" }),
        el("div", { className: "ll-hint", text: "Local shelter intake varies — verify by phone" })
      ]),
      el("div", { className: "ll-prov-card", "data-tone": "meals" }, [
        el("h3", { text: "Daily Nourishment & Meals" }),
        el("div", { className: "ll-metric", text: "SNAP · Pantries" }),
        el("div", { className: "ll-hint", text: "Official SNAP directory + local 211 food help" })
      ]),
      el("div", { className: "ll-prov-card", "data-tone": "heal" }, [
        el("h3", { text: "Healing & Restoration" }),
        el("div", { className: "ll-metric", text: "988 · Care" }),
        el("div", { className: "ll-hint", text: "Crisis line and care pathways — not medical advice" })
      ]),
      el("div", { className: "ll-prov-card", "data-tone": "path" }, [
        el("h3", { text: "Guided Pathways & Stability" }),
        el("div", { className: "ll-metric", text: "Grants · HFA" }),
        el("div", { className: "ll-hint", text: "Discovery only — apply on awarding agency sites" })
      ])
    ]));

    var grid = el("div", { className: "ll-grid-2" });
    grid.appendChild(el("section", { className: "ll-panel" }, [
      el("h3", { text: "Community Resource Map & Live Lighthouse Beacons" }),
      el("div", { className: "ll-map" }, [
        el("div", { className: "ll-map-filter" }, [
          el("input", { type: "search", placeholder: "Filter by Resource (Shelter, Meals, Health, Prayer)", "aria-label": "Filter map resources" })
        ]),
        el("div", { className: "ll-map-overlay", text: "Map shows verified directory doors when connected. For immediate local help, call 211. Emergencies: 911." })
      ])
    ]));
    grid.appendChild(el("section", { className: "ll-panel" }, [
      el("h3", { text: "The Compass: Your Guided Pathway" }),
      el("div", { className: "ll-compass" }, [
        el("div", { className: "ll-step" }, [el("div", { className: "ll-num", text: "1" }), el("strong", { text: "Immediate Relief" })]),
        el("div", { className: "ll-step" }, [el("div", { className: "ll-num", text: "2" }), el("strong", { text: "Warm Connection" })]),
        el("div", { className: "ll-step" }, [el("div", { className: "ll-num", text: "3" }), el("strong", { text: "Guided Stability" })]),
        el("div", { className: "ll-step" }, [el("div", { className: "ll-num", text: "4" }), el("strong", { text: "Long-Term Flourishing" })])
      ]),
      el("h3", { text: "Official doors nearby" }),
      el("div", { className: "ll-referral" }, [el("strong", { text: "211 Community Services" }), el("span", { text: "Food, shelter, utilities, family support" })]),
      el("div", { className: "ll-referral" }, [el("strong", { text: "SNAP state directory (USDA FNS)" }), el("span", { text: "Apply only on your official state portal" })]),
      el("div", { className: "ll-referral" }, [el("strong", { text: "LIHEAP energy assistance (ACF)" }), el("span", { text: "State/territory contacts for heat and utility help" })]),
      el("div", { className: "ll-referral" }, [el("strong", { text: "Churches & faith discovery" }), el("span", { text: "Community lighthouses — belief never required for help" })])
    ]));
    content.appendChild(grid);
    content.appendChild(el("p", { className: "ll-honest", text: "Honesty: Open Doors metrics in sample mockups are not live bed or program counts. iCARE lists official doors and verified directory identity only — never invents eligibility, waitlists, or facility inventory. Applications happen on agency sites. One Front Door: 911 · 988 · 211." }));

    main.appendChild(top);
    main.appendChild(content);
    app.appendChild(sidebar);
    var backdrop = el("div", { className: "ll-backdrop", onclick: function () {
      app.classList.remove("ll-nav-open");
      menuBtn.setAttribute("aria-expanded", "false");
      menuBtn.textContent = "Menu";
    }});
    app.appendChild(backdrop);
    app.appendChild(main);
    host.appendChild(app);
    document.documentElement.classList.add("ll-resident");
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && app.classList.contains("ll-nav-open")) {
        app.classList.remove("ll-nav-open");
        var b = app.querySelector(".ll-menu-btn");
        if (b) { b.setAttribute("aria-expanded", "false"); b.textContent = "Menu"; b.focus(); }
      }
    });
  }

  function mount() {
    var host = document.getElementById("ll-root");
    if (!host) {
      host = el("div", { id: "ll-root" });
      var main = document.getElementById("main-content") || document.querySelector("main") || document.body;
      if (main.firstChild) main.insertBefore(host, main.firstChild);
      else main.appendChild(host);
    }
    if (host.getAttribute("data-ll-dash") === "1") return;
    host.setAttribute("data-ll-dash", "1");
    host.innerHTML = "";
    buildApp(host);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
