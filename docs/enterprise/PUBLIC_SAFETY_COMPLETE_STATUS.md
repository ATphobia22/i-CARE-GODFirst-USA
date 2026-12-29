# Public Safety Trio — Complete Directory 2026-12-29

## Done
- National directory covers **52** jurisdictions (all 50 states + DC + PR)
- Each has EMS + Fire Marshal + State Police/Highway Patrol official portal entries (`listed`)
- Path: `data/national/public_safety_directory.json`

## Remaining queue (in order)
1. **Builder** `scripts/national/expand_places_subdivisions.py` — scaffold on main; confirm TIGERweb layer IDs then emit places.json / subdivisions.json
2. **Public-safety trio** — directory complete; next merge into each `data/states/{CODE}/sources.json`
3. **Upgrade listed → human_verified** — live URL open per portal
4. **NCES school-district GEOID shards**
5. **SNAP/LIHEAP** — federal refs in `data/national/SNAP_LIHEAP_PORTALS.json`; per-state portal opens next

## Resource discovery
Local fire/EMS/police, schools, food banks, churches: route via **211**, county packages, and verified lighthouse research. Never invent agency rosters.
Love · Grace · Mercy.
