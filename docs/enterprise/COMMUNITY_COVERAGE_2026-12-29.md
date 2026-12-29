# Community Coverage — Counties, Cities, Townships, Public Safety & Schools
**as_of:** 2026-12-29  
**repo:** ATphobia22/i-CARE-GODFirst-USA  
**charter:** Love · Grace · Mercy — every community counted; help never conditioned on belief.

## Honesty
Listed / connected / human_verified = source **identity and category** only — never proof of facilities, staffing, response times, coverage maps, or eligibility. Missing local units = UNAVAILABLE at package level until an official directory is cited; never invent agency lists.

## 1. Geography layers (what is already published)

| Layer | Count | Where | Source |
| --- | ---: | --- | --- |
| Counties & county-equivalents | **3,222** | `data/states/{ST}/counties.json` (all 52 packages) | Census 2024 Gazetteer |
| Places (cities, towns, CDPs, villages) | **32,333** | National Census 2024 Gazetteer registry (BUILD_REPORT) | [2024_Gaz_place_national](https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_place_national.zip) |
| County subdivisions (townships / MCDs / CCDs) | **36,421** | National Census 2024 Gazetteer registry | [2024_Gaz_cousubs_national](https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_cousubs_national.zip) |
| School districts (unified/elementary/secondary) | Census Gazetteer school district files | National reference | [2024 Gazetteer school district zips](https://www.census.gov/geographies/reference-files/2024/geo/gazetter-file.html) |

**Package status:** Every state package already lists **all counties**. Places and townships are national registry counts (BUILD_REPORT 2026-12-26). Next engineering step is shipping per-state **places.json** and **subdivisions.json** shards from the same Gazetteer (same builder pattern as county expansion).

**Important:** Townships are legal governments in some states (e.g. IN, OH, PA, MI, NJ, New England towns) and statistical CCDs in others. Packages must label `jurisdiction_type` honestly (MCD vs CCD).

## 2. Grant portals (state level)

Each state package already carries:
- `grants_spoc` or UNAVAILABLE (EO 12372 non-participants recorded, not invented)
- Housing finance / economic development / agency grant pages
- National matrix: **1,306** pathway records + **367** state funding programs (294 human_verified)

**Official portal pattern to keep expanding:**
- State-run grants site when one exists (e.g. [grants.ohio.gov](https://grants.ohio.gov/))
- Agency NOFO pages when no single portal
- Federal: Grants.gov + USDA RD Community Facilities

Do **not** copy third-party aggregators as official; link official .gov pages only for `official: true`.

## 3. Public safety (EMS / Fire / Police / Sheriff / Dispatch)

**Already in packages:** State Emergency Management Agency (human_verified) for every state sampled.

**Not yet per-agency:** Listing every local fire department, EMS agency, police department, or sheriff office would be tens of thousands of rows and changes constantly. Truthful approach:

| Level | Include now | Source |
| --- | --- | --- |
| **911 / dispatch** | One Front Door: emergency **911** (all packages) | FCC / state 911 boards |
| **State EMS office** | One human_verified source per state | [NASEMSO state EMS office finder](https://nasemso.org/) |
| **State fire marshal / fire services** | One directory source per state when official | State DFS / Fire Marshal |
| **State police / highway patrol** | One official agency page per state | State DPS / State Police |
| **Sheriffs** | State sheriffs association or roster page when official | State association |
| **Local departments** | Point users to 211 + county pages; do not invent rosters | 211 / county government |

**NEMSIS** publishes state EMS agency lists for some states — use only when the official state list is cited; mark verification level honestly.

## 4. Schools

**Already in packages:** State education agency (DOE / TEA / NYSED / etc.) human_verified.

**Expand with:**
- NCES School District search (national locator) as connected/listed reference
- Census Gazetteer school-district geography files for GEOIDs
- State department of education school directory when official

Do **not** paste every school name into sources.json — that belongs in a geography/education shard with GEOIDs.

## 5. Implementation order (this pass and next)

1. **This commit:** Publish this coverage contract + national reference source list (Census places, cousubs, school districts, NASEMSO, NCES).
2. **Next:** Builder script `scripts/national/expand_places_subdivisions.py` mirroring county expansion → `data/states/{ST}/places.json` + `subdivisions.json`.
3. **Next:** Per-state add four directory beacons where missing: `state_ems`, `state_fire_marshal`, `state_police`, `state_education_directory` (identity only).
4. **Ongoing:** Open official grant portals; upgrade listed → human_verified.

## 6. Love · Grace · Mercy

Counting every county, place, and township is how we refuse to leave a community off the map.  
EMS, fire, police, and schools are part of the same map of care — recorded with evidence, never fabricated.  
Help remains open to all God's children without a belief test.
