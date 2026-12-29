(function () {
  "use strict";
  var links = [
    ["Welcome home", "./"], ["Find care and Beacons", "./care.html"],
    ["Community assistance", "./community.html"], ["Church & Ministry Gateway", "./churches.html"],
    ["Caregiver Sanctuary", "./caregivers.html"], ["Lighthouse Academy", "./academy.html"],
    ["Agency Workspace", "./agency.html"], ["Lighthouse directory", "./lighthouses.html"],
    ["United States Grant Matrix", "./us-grant-matrix.html"], ["Grant catalog and tools", "./catalog.html"],
    ["Application guidance", "./apply.html"], ["Help and accessibility", "./help.html"],
    ["Privacy", "./privacy.html"]
  ];
  function install() {
    if (!document.body || document.querySelector("[data-lh-global-menu]")) return;
    var details = document.createElement("details");
    details.className = "lh-global-menu";
    details.dataset.lhGlobalMenu = "true";
    var summary = document.createElement("summary");
    summary.textContent = "☰ Lighthouse navigation";
    summary.setAttribute("aria-label", "Open or close Lighthouse navigation");
    summary.setAttribute("aria-expanded", "false");
    var nav = document.createElement("nav");
    nav.setAttribute("aria-label", "All Lighthouse platform areas");
    links.forEach(function (entry) {
      var anchor = document.createElement("a");
      anchor.href = entry[1];
      anchor.textContent = entry[0];
      nav.appendChild(anchor);
    });
    details.appendChild(summary);
    details.appendChild(nav);
    details.addEventListener("toggle", function () {
      summary.setAttribute("aria-expanded", details.open ? "true" : "false");
    });
    nav.addEventListener("click", function (event) {
      if (event.target && event.target.closest("a")) details.open = false;
    });
    details.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && details.open) {
        details.open = false;
        summary.focus();
      }
    });
    var skip = document.querySelector(".skip, .skip-link, .gf-skip");
    if (skip && skip.parentNode === document.body) {
      skip.insertAdjacentElement("afterend", details);
    } else {
      var header = document.querySelector("header");
      if (header && header.parentNode === document.body) header.insertAdjacentElement("beforebegin", details);
      else document.body.insertBefore(details, document.body.firstChild);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install, { once: true });
  else install();
})();