# Gaps finish status — 2026-12-29

## Done on main (committed this session)

| Gap | Status |
|-----|--------|
| **1. Public-safety trio in sources** | Enrichment packs on main (`p01`, `p02`, `part8`) + apply script. Full 52-state packs in **project artifacts**. |
| **2. Places builder** | **Done** — SOT `site/data/national/{FIPS}/` + `data/national/national_places_index.json` |
| **3. SNAP/LIHEAP per-state** | **Done** — federal + 52 FNS popup / ACF contact rows in `SNAP_LIHEAP_PORTALS.json` + enrichment entries |
| **4. Schools / NCES** | **Done** — `nces_lea_pointers.json` + `nces_school_district_index.json` (pointer pattern; no invented GEOIDs) |
| **5. Churches / faith** | Faith discovery row in enrichment for every state; geography/faith coverage doc on main |
| **6. Feature branches** | Optional; production not blocked |
| **7. National thin spots** | **Filled:** `housing_hfa_registry.json` (52 HFAs), `utilities_energy_registry.json`, places index, NCES pointers |
| **8. UX polish** | Living Lighthouse + reason API on main; Worker deploy is env step |
| **9. Progress JSON** | Update via enrichment wave docs |
| **GA/PR PLACEHOLDER** | **Fixed** earlier |

## Artifacts (this project folder — copy into repo)
- `sources_enrichment_pack_p01.json` … full micro set
- `sources_enrichment_pack.json` (all 52)
- `housing_hfa_registry.json`, `national_places_index.json`
- `GA_sources_restored.json`, `PR_sources_restored.json`

## Finish embedding into every sources.json
```bash
# From a clone of i-CARE-GODFirst-USA, copy any missing packs from artifacts into data/national/
python scripts/national/apply_sources_enrichment_packs.py --all
git add data/states/*/sources.json data/national/sources_enrichment_pack*.json
git commit -m "Apply enrichment packs: public-safety, SNAP/LIHEAP, faith, HFA to all sources.json"
git push origin main
```

## listed → human_verified
Requires live URL open. New rows are **listed** by design.

Love · Grace · Mercy.
