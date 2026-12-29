# Places & Subdivisions — Source of Truth
**as_of:** 2026-12-29

## Production decision
**Canonical geography for places and county subdivisions is:**

`site/data/national/{STATE_FIPS}/places.json`  
`site/data/national/{STATE_FIPS}/subdivisions.json`

- Coverage: **52** FIPS folders as published on main
- Schema: Census-derived fields only (GEOID, NAME, NAMELSAD, coordinates, package metadata)
- Honesty: never invent places or townships

## Package-side files
`data/states/{CODE}/places.json` is optional. Prefer national FIPS shards.

## Builder
`scripts/national/expand_places_subdivisions.py` inventories shards and documents TIGERweb.
Production consumers use existing `site/data/national` first.

## TIGERweb
https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer

Love · Grace · Mercy.
