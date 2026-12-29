# Benefits, Assistance & Open Data Layer — National Integration Contract
**as_of:** 2026-12-29  
**repo:** ATphobia22/i-CARE-GODFirst-USA  
**charter:** Love · Grace · Mercy — connect every household to verified help without inventing eligibility or conditioning aid on belief.

## Honesty (non-negotiable)
- These sources are **directories and official APIs**, not determinations of eligibility, award amounts, or coverage for any person.
- iCARE **never** submits applications, certifies benefits, or stores private case data in this layer.
- Missing local contacts = **UNAVAILABLE** until an official source is cited.
- Help is never conditioned on belief.

---

## 1. Geography — TIGERweb (newer live boundaries)

Official REST catalog: [TIGERweb REST Services](https://tigerweb.geo.census.gov/tigerwebmain/TIGERweb_restmapservice.html)  
**Current vintage:** boundaries for **2027 BAS** (Boundary and Annexation Survey).

| Layer | MapServer | Use for iCARE |
| --- | --- | --- |
| States & Counties | `TIGERweb/State_County` | County packages (already complete) |
| **Places & County Subdivisions** | `TIGERweb/Places_CouSub_ConCity_SubMCD` | Cities, towns, CDPs, **townships/MCDs**, consolidated cities |
| School Districts | `TIGERweb/School` | LEA geography |
| Tracts & Blocks | `TIGERweb/Tracts_Blocks` | Neighborhood context (aggregate only) |
| Urban Areas | `TIGERweb/Urban` | Urban/rural framing |
| AIANNH areas | `TIGERweb/AIANNHA` | Tribal geography respect |
| **Econ folder** | [Econ services](https://tigerweb.geo.census.gov/arcgis/rest/services/Econ) | EconPlaces, State_County, Planning_Regions |
| Generalized ACS 2025 | `Generalized_ACS2025/*` | Faster cartography aligned to ACS |

**Places_CouSub layers (verified live):** Estates, County Subdivisions, Subbarrios, Consolidated Cities, Incorporated Places, Census Designated Places (+ ACS 2025/2026 groups).

**Builder next step:** query Places_CouSub MapServer → per-state `places.json` + `subdivisions.json` (same honesty fields as counties).

Census static Gazetteer (downloadable):  
https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/

---

## 2. Social Security

| Resource | URL | Role |
| --- | --- | --- |
| SSA Open Data | https://www.ssa.gov/data/ | Public OASDI statistics, inventory |
| SSA Field Offices (locator APIs / ArcGIS) | SSA Developer Support / Field Office services | **Office locations only** — not benefit eligibility |
| Benefits.gov Social Security | https://www.benefits.gov/ | Program descriptions |

**Platform rule:** Link users to SSA.gov / local field office finder. Never collect SSNs or adjudicate claims.

---

## 3. SNAP (food benefits)

| Resource | URL | Role |
| --- | --- | --- |
| USDA FNS SNAP | https://www.fns.usda.gov/snap | Program home |
| **FNS state contacts** | https://www.fns.usda.gov/fns-contacts | Official state agency phones / offices |
| SNAP state directory pattern | State human-services portals (BenefitsCal, ACCESS Florida, COMPASS PA, etc.) | Apply / renew in-state |
| Food banks (already in packages) | Feeding America network + state food banks | Immediate food, parallel to SNAP |

**Platform rule:** One Front Door **211** + state SNAP portal + food bank. Eligibility is determined only by the state agency.

---

## 4. Energy / utilities assistance (LIHEAP)

| Resource | URL | Role |
| --- | --- | --- |
| **LIHEAP state & territory contacts** | https://acf.gov/ocs/data/map/liheap-map-state-and-territory-contact-listing | Official state LIHEAP offices |
| National Energy Assistance Referral | **1-866-674-6327** · energyhelp / NEAR | Public referral hotline |
| LIHEAP Clearinghouse profiles | https://liheapch.acf.gov/profiles/energyhelp.htm | State program profiles / applications where posted |
| Weatherization (WAP) | DOE / state energy offices | Related home energy efficiency help |

**Platform rule:** Surface state LIHEAP agency + NEAR hotline. Crisis shutoff help is time-sensitive — prefer live official phones over static text.

---

## 5. Health data

| Resource | URL | Role |
| --- | --- | --- |
| **Census SAHIE API** | https://api.census.gov/data/timeseries/healthins/sahie | County & state uninsured estimates |
| **CMS Data API** | https://data.cms.gov/api-docs | Medicare/Medicaid public datasets |
| State Medicaid agencies | Per-state portals | Enrollment (not iCARE adjudication) |
| 988 | One Front Door | Suicide & crisis |

---

## 6. Economics & demographics (ACS)

| Resource | URL | Role |
| --- | --- | --- |
| **Census ACS API** | https://api.census.gov/data/ | Poverty, income, housing cost, disability (aggregate) |
| ACS 5-year | https://www.census.gov/data/developers/data-sets/acs-5year.html | County, place, tract estimates |
| Data.gov | https://data.gov/ | Federal open data catalog |

**Use:** Map layers and community need context — never individual determination.

---

## 7. Agriculture

| Resource | URL | Role |
| --- | --- | --- |
| **USDA NASS QuickStats API** | https://quickstats.nass.usda.gov/api | County/state ag production stats |
| USDA Rural Development | https://www.rd.usda.gov/ | Community Facilities, housing, utilities grants |
| State departments of agriculture | Already in many state packages | Local programs |

---

## 8. Housing

| Resource | URL | Role |
| --- | --- | --- |
| State Housing Finance Agencies | Already human_verified in packages | LIHTC, down payment, rental |
| HUD State pages | https://www.hud.gov/states | Continuum of Care pointers |
| USDA RD Housing | rd.usda.gov programs | Rural multifamily / single family |
| 211 + shelters (packages) | State 211 + shelter sources | Immediate housing crisis |

---

## 9. Grants (already on platform + expand)

| Layer | Status |
| --- | --- |
| US Grant Matrix | **1,306** pathway records |
| State funding programs | **367** (294 human_verified) |
| Grants.gov | Federal opportunities |
| State portals | e.g. grants.ohio.gov — expand per state |

---

## 10. How God’s light shines through this layer

| Need | Light path on the platform |
| --- | --- |
| Hungry | SNAP state portal + food bank + 211 |
| Cold / utility shutoff | LIHEAP state office + NEAR **1-866-674-6327** |
| Housing insecure | HFA + HUD CoC pointer + shelter + 211 |
| Aging / disability income | SSA field office locator (public) |
| Health coverage gap | SAHIE context + state Medicaid portal + 988 if crisis |
| Rural community strength | USDA RD + NASS context + Cooperative Extension |
| Every place on the map | TIGERweb Places + County Subdivisions (cities & townships) |

**One Front Door:** **911** · **988** · **211** · energy **1-866-674-6327**

---

## 11. Implementation order

1. **Done this commit:** Publish this contract + machine-readable source list.
2. **Next:** Wire Worker/Pages links for national SNAP / LIHEAP / SSA / NCES / TIGERweb endpoints (read-only).
3. **Next:** `expand_places_subdivisions.py` from TIGERweb Places_CouSub or 2024 Gazetteer.
4. **Ongoing:** Per-state SNAP + LIHEAP official portal URLs in `sources.json` (identity only).
5. **Never:** Store applicant PII, auto-file benefits, or claim eligibility.
