/**
 * iCARE UX shell — collapsible menus, user settings, adaptive layout
 * Settings stay in localStorage only (no server account required).
 * Applied research: 44px targets, safe areas, disclosure nav, width classes.
 * Love · Grace · Mercy — essential help is never conditioned on belief.
 */
(function () {
  "use strict";
  var KEY = "icare-ux-settings-v1";
  var defaults = {
    theme: "system",
    density: "comfortable",
    navCollapsed: false,
    reduceMotion: false,
    largeText: false
  };

  function load() {
    try {
      return Object.assign({}, defaults, JSON.parse(localStorage.getItem(KEY) || "{}"));
    } catch (_) {
      return Object.assign({}, defaults);
    }
  }
  function save(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) {}
  }

  function widthClass() {
    var w = window.innerWidth || document.documentElement.clientWidth || 0;
    if (w <= 640) return "phone";
    if (w <= 1024) return "tablet";
    return "desktop";
  }

  function apply(s) {
    var root = document.documentElement;
    var theme = s.theme;
    if (theme === "system") {
      theme = window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    }
    root.setAttribute("data-icare-theme", theme);
    root.setAttribute("data-icare-density", s.density || "comfortable");
    root.setAttribute("data-icare-width", widthClass());
    root.classList.toggle("icare-nav-collapsed", !!s.navCollapsed);
    root.classList.toggle("icare-reduce-motion", !!s.reduceMotion);
    if (s.largeText) root.style.fontSize = "112%";
    else root.style.fontSize = "";
    var nav = document.querySelector('nav[aria-label="Sections"]');
    if (nav) {
      nav.classList.add("icare-collapsible");
      if (!nav.id) nav.id = "icare-section-nav";
      nav.classList.toggle("is-collapsed", !!s.navCollapsed);
    }
    var toggle = document.getElementById("icare-nav-toggle");
    if (toggle) {
      toggle.setAttribute("aria-expanded", s.navCollapsed ? "false" : "true");
      toggle.textContent = s.navCollapsed ? "Show menu" : "Hide menu";
    }
  }

  function ensureSkip() {
    if (document.querySelector(".icare-skip")) return;
    var a = document.createElement("a");
    a.className = "icare-skip";
    a.href = "#main-content";
    a.textContent = "Skip to main content";
    document.body.insertBefore(a, document.body.firstChild);
  }

  function ensureBar(settings) {
    if (document.getElementById("icare-ux-bar")) return;
    var bar = document.createElement("div");
    bar.id = "icare-ux-bar";
    bar.className = "icare-ux-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Site controls");
    bar.innerHTML = [
      '<span class="icare-ux-title">iCARE · Love · Grace · Mercy</span>',
      '<button type="button" id="icare-nav-toggle" class="icare-nav-toggle" aria-controls="icare-section-nav" aria-expanded="true">Hide menu</button>',
      '<button type="button" id="icare-settings-btn" class="icare-settings-btn" aria-haspopup="dialog" aria-expanded="false">Settings</button>',
      '<a href="tel:911" style="color:#fecaca;text-decoration:none;padding:0.35rem 0.6rem;font-weight:700">911</a>',
      '<a href="tel:988" style="color:#bbf7d0;text-decoration:none;padding:0.35rem 0.6rem;font-weight:700">988</a>',
      '<a href="tel:211" style="color:#bae6fd;text-decoration:none;padding:0.35rem 0.6rem;font-weight:700">211</a>'
    ].join("");
    document.body.insertBefore(bar, document.body.firstChild);

    var panel = document.createElement("div");
    panel.id = "icare-settings-panel";
    panel.className = "icare-settings-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Display settings");
    panel.innerHTML = [
      "<h2>Display settings</h2>",
      '<label>Theme <select id="icare-set-theme"><option value="system">System</option><option value="dark">Dark</option><option value="light">Light</option></select></label>',
      '<label>Density <select id="icare-set-density"><option value="compact">Compact</option><option value="comfortable">Comfortable</option><option value="spacious">Spacious</option></select></label>',
      '<label><span>Larger text</span><input type="checkbox" id="icare-set-large"></label>',
      '<label><span>Reduce motion</span><input type="checkbox" id="icare-set-motion"></label>',
      '<p style="font-size:0.8rem;opacity:0.8;margin:0.75rem 0 0">Settings stay on this device only. Help is never conditioned on belief.</p>'
    ].join("");
    document.body.appendChild(panel);

    document.getElementById("icare-nav-toggle").addEventListener("click", function () {
      settings.navCollapsed = !settings.navCollapsed;
      save(settings);
      apply(settings);
    });
    document.getElementById("icare-settings-btn").addEventListener("click", function () {
      var open = !panel.classList.contains("is-open");
      panel.classList.toggle("is-open", open);
      this.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        document.getElementById("icare-set-theme").value = settings.theme;
        document.getElementById("icare-set-density").value = settings.density;
        document.getElementById("icare-set-large").checked = !!settings.largeText;
        document.getElementById("icare-set-motion").checked = !!settings.reduceMotion;
      }
    });
    function bind(id, fn) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("change", fn);
    }
    bind("icare-set-theme", function (e) { settings.theme = e.target.value; save(settings); apply(settings); });
    bind("icare-set-density", function (e) { settings.density = e.target.value; save(settings); apply(settings); });
    bind("icare-set-large", function (e) { settings.largeText = e.target.checked; save(settings); apply(settings); });
    bind("icare-set-motion", function (e) { settings.reduceMotion = e.target.checked; save(settings); apply(settings); });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && panel.classList.contains("is-open")) {
        panel.classList.remove("is-open");
        var btn = document.getElementById("icare-settings-btn");
        if (btn) { btn.setAttribute("aria-expanded", "false"); btn.focus(); }
      }
    });
  }

  function boot() {
    var settings = load();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches && localStorage.getItem(KEY) === null) {
      settings.reduceMotion = true;
    }
    ensureSkip();
    ensureBar(settings);
    apply(settings);
    var t;
    window.addEventListener("resize", function () {
      clearTimeout(t);
      t = setTimeout(function () { apply(load()); }, 120);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
