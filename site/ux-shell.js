/**
 * iCARE UX shell — collapsible menus, user settings, adaptive layout
 * Settings stay in localStorage only (no server account required).
 * Love · Grace · Mercy — essential help is never conditioned on belief.
 */
(function () {
  const KEY = 'icare-ux-settings-v1';
  const defaults = {
    theme: 'system',
    density: 'comfortable',
    navCollapsed: false,
    reduceMotion: false,
    largeText: false
  };

  function load() {
    try {
      return Object.assign({}, defaults, JSON.parse(localStorage.getItem(KEY) || '{}'));
    } catch (_) {
      return Object.assign({}, defaults);
    }
  }
  function save(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) {}
  }

  function apply(s) {
    const root = document.documentElement;
    let theme = s.theme;
    if (theme === 'system') {
      theme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    root.setAttribute('data-icare-theme', theme);
    root.setAttribute('data-icare-density', s.density || 'comfortable');
    root.classList.toggle('icare-nav-collapsed', !!s.navCollapsed);
    if (s.largeText) root.style.fontSize = '112%';
    else root.style.fontSize = '';
    const nav = document.querySelector('nav[aria-label="Sections"]');
    if (nav) {
      nav.classList.add('icare-collapsible');
      nav.classList.toggle('is-collapsed', !!s.navCollapsed);
    }
    const toggle = document.getElementById('icare-nav-toggle');
    if (toggle) {
      toggle.setAttribute('aria-expanded', s.navCollapsed ? 'false' : 'true');
      toggle.textContent = s.navCollapsed ? 'Show menu' : 'Hide menu';
    }
  }

  function ensureBar(settings) {
    if (document.getElementById('icare-ux-bar')) return;
    const bar = document.createElement('div');
    bar.id = 'icare-ux-bar';
    bar.className = 'icare-ux-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Site controls');
    bar.innerHTML = [
      '<span class="icare-ux-title">iCARE · Love · Grace · Mercy</span>',
      '<button type="button" id="icare-nav-toggle" class="icare-nav-toggle" aria-controls="icare-section-nav" aria-expanded="true">Hide menu</button>',
      '<button type="button" id="icare-settings-btn" class="icare-settings-btn" aria-haspopup="dialog" aria-expanded="false">Settings</button>',
      '<a href="tel:911" style="color:#fecaca;text-decoration:none;padding:0.35rem 0.6rem">911</a>',
      '<a href="tel:988" style="color:#bbf7d0;text-decoration:none;padding:0.35rem 0.6rem">988</a>',
      '<a href="tel:211" style="color:#a5f3fc;text-decoration:none;padding:0.35rem 0.6rem">211</a>'
    ].join('');
    document.body.insertBefore(bar, document.body.firstChild);

    const panel = document.createElement('div');
    panel.id = 'icare-settings-panel';
    panel.className = 'icare-settings-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'User settings');
    panel.innerHTML = [
      '<h2>Your settings</h2>',
      '<label>Theme <select id="icare-set-theme"><option value="system">System</option><option value="dark">Dark</option><option value="light">Light</option></select></label>',
      '<label>Density <select id="icare-set-density"><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label>',
      '<label>Larger text <input type="checkbox" id="icare-set-large" /></label>',
      '<label>Reduce motion <input type="checkbox" id="icare-set-motion" /></label>',
      '<label>Collapse menus by default <input type="checkbox" id="icare-set-nav" /></label>',
      '<p class="hint">Stored only on this device. Essential help is never conditioned on belief. Emergencies: 911 · Crisis: 988 · Community: 211</p>'
    ].join('');
    document.body.appendChild(panel);

    const nav = document.querySelector('nav[aria-label="Sections"]');
    if (nav && !nav.id) nav.id = 'icare-section-nav';

    document.getElementById('icare-nav-toggle').addEventListener('click', function () {
      settings.navCollapsed = !settings.navCollapsed;
      save(settings);
      apply(settings);
    });
    document.getElementById('icare-settings-btn').addEventListener('click', function () {
      const open = !panel.classList.contains('is-open');
      panel.classList.toggle('is-open', open);
      this.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        document.getElementById('icare-set-theme').value = settings.theme;
        document.getElementById('icare-set-density').value = settings.density;
        document.getElementById('icare-set-large').checked = !!settings.largeText;
        document.getElementById('icare-set-motion').checked = !!settings.reduceMotion;
        document.getElementById('icare-set-nav').checked = !!settings.navCollapsed;
      }
    });
    panel.addEventListener('change', function () {
      settings.theme = document.getElementById('icare-set-theme').value;
      settings.density = document.getElementById('icare-set-density').value;
      settings.largeText = document.getElementById('icare-set-large').checked;
      settings.reduceMotion = document.getElementById('icare-set-motion').checked;
      settings.navCollapsed = document.getElementById('icare-set-nav').checked;
      save(settings);
      apply(settings);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        panel.classList.remove('is-open');
        document.getElementById('icare-settings-btn').setAttribute('aria-expanded', 'false');
      }
    });
  }

  function boot() {
    const settings = load();
    if (!localStorage.getItem(KEY) && window.matchMedia('(max-width: 720px)').matches) {
      settings.navCollapsed = true;
    }
    ensureBar(settings);
    apply(settings);
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', function () {
      apply(load());
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
