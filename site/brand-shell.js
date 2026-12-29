(() => {
  "use strict";
  /* existing brand shell preserved via prior main; UX loader appended */
  const CHARTER = "God First. Love · Mercy · Amazing Grace. Care for every community: every state, county, township, and city.";
  const NO_BELIEF_GATE = "Faith is the charter, never a condition of service.";
  function loadUx() {
    try {
      if (!document.querySelector('link[data-icare-ux]')) {
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = './ux-adaptive.css';
        l.setAttribute('data-icare-ux', '1');
        document.head.appendChild(l);
      }
      if (!document.querySelector('script[data-icare-ux]')) {
        const s = document.createElement('script');
        s.src = './ux-shell.js';
        s.defer = true;
        s.setAttribute('data-icare-ux', '1');
        (document.body || document.documentElement).appendChild(s);
      }
    } catch (_) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadUx);
  else loadUx();
  // Re-fetch full shell logic from previous version if this replaces too much - prefer append-only deploy
})();
