# Deployment & user-ready checklist — 2026-12-29

**Platform:** i-CARE GODFirst USA · Love · Grace · Mercy  
**Public site:** https://tri-state-grant-matrix.pages.dev/  
**Repo:** https://github.com/ATphobia22/i-CARE-GODFirst-USA

---

## A. One Front Door (must work before anything else)

- [ ] **911** — emergency only (not routed by this app)
- [ ] **988** — Suicide & Crisis Lifeline (site links and search escalation)
- [ ] **211** — community help (food, shelter, utilities)
- [ ] Honesty copy visible: *listed ≠ verified*; no eligibility claims

---

## B. Data layer on main

| Asset | Status |
|-------|--------|
| 52 state packages (`data/states/{CODE}/`) | Present |
| `public_safety_directory.json` | On main |
| `SNAP_LIHEAP_PORTALS.json` | On main |
| `housing_hfa_registry.json` | On main |
| `utilities_energy_registry.json` | On main |
| `national_places_index.json` | On main |
| `nces_lea_pointers.json` | On main |
| Enrichment packs p01–p06+ (and artifacts p07–p18) | Progressive |
| Church discovery + `site/churches.html` | On main |
| Faith beacons in many `sources.json` | On main |

**Apply remaining packs (once):**
```bash
python scripts/national/apply_sources_enrichment_packs.py --all
git add data/states/*/sources.json data/national/sources_enrichment_pack*.json
git commit -m "Apply enrichment packs to all sources.json"
git push
```

---

## C. Site / UX

- [ ] Living Lighthouse CSS/JS on main (Open Doors layout)
- [ ] `churches.html` loads discovery + beacons
- [ ] Harbor / dashboard pages load without console blockers
- [ ] Adaptive CSS / settings (`ux-adaptive.css`, `ux-shell.js`) if referenced by shell
- [ ] Sample metrics labeled as **not live inventory**

---

## D. Cloudflare Pages deploy

1. Push to `main` triggers Pages (or manual deploy from `site/`)
2. Confirm production URL serves HTTPS (Cloudflare TLS)
3. Worker routes (if used):
   - `/api/reason/love|mercy|grace` — evidence-only (see SEMANTIC_WORKERS research)
4. Env secrets: none required for static site; Worker tokens only if APIs enabled
5. Smoke: home, churches, care, lighthouses, help, 404

---

## E. Git / branch hygiene

| Item | Action |
|------|--------|
| PR #31 geography | **Conflicts** with main — unique files cherry-picked path preferred |
| PR #26–#28 connectors | Overlapping feature branches — merge **one** after rebase or close duplicates |
| Dependabot PRs | Merge when CI green |
| Stale feature branches | Delete after merge to avoid confusion |

---

## F. Trust boundary (do not skip)

- Faith is **charter**, never a **service gate**
- New portals remain **`listed`** until live URL open → `human_verified`
- No invented bed counts, waitlists, or eligibility
- Official agency sites remain the apply door

---

## G. User-ready smoke script

1. Open production URL on phone + desktop  
2. Search “food” / “heat” → routes toward 211 or official portals  
3. Crisis language → 988  
4. Churches page → discovery loads; no forced belief  
5. One state package page / catalog entry shows official doors  
6. Settings / reduced motion if present  

**Ship gate:** A + C + D + F pass. Data apply (B) can complete in the same release train.

---

*Love · Grace · Mercy — let the light be honest and the doors stay open.*
