# Geography and Faith Site Coverage

Cherry-picked from `work/2026-geography-and-church-site-coverage` for production alignment.

## Purpose
Align state package geography (counties, places, subdivisions) with faith/church lighthouse discovery so site coverage claims match published data.

## Canonical geography
- Counties: `data/states/{CODE}/counties.json`
- Places & subdivisions: **`site/data/national/{FIPS}/places.json`** and **`subdivisions.json`** (source of truth)

## Faith / church discovery
- National sources: `docs/enterprise/NATIONAL-CHURCH-DISCOVERY-SOURCES.md`
- Site: `site/churches.html`, `site/church-discovery.js`, `site/data/national/sources/church-discovery.json`
- Faith beacons: `site/data/care/faith-beacons.json`
- Safeguards: `docs/community-faith-safeguards.md` — faith is charter, never a service gate

## Honesty
Never invent congregations or school/fire rosters. Local help: 211. Emergencies: 911.

Love · Grace · Mercy.
