# Engineering queue completion — 2026-12-29

| # | Item | Status |
|---|------|--------|
| 1 | Public-safety → sources.json | Expanded for 52 jurisdictions; GA/PR recovered from pre-PLACEHOLDER history; run `python scripts/national/expand_public_safety_into_sources.py --all` in repo clone to rewrite full sources.json |
| 2 | Places/subdivisions | **Done** — SOT `site/data/national/{FIPS}/`; writer inventories |
| 3 | SNAP/LIHEAP per-state | **Done** — 52 states in `data/national/SNAP_LIHEAP_PORTALS.json` |
| 4 | NCES pattern | **Done** — `data/national/nces_school_district_index.json` |
| 5 | Geography/faith | **Cherry-picked** coverage doc onto main |
| 6 | Federal connectors | **Reviewed** — optional |
| 7 | listed→human_verified | Policy: live open required; new portals start listed |
| 8 | Branch prune | Recommend delete obsolete `feat/national-data-service-connectors*` variants after CI; keep geography branch until remaining scripts merged |

Love · Grace · Mercy.
