# National jurisdiction registry

Geography/routing foundation for scaling the Tri-State Grant Matrix
beyond its original 9 counties: a sharded, lazily loaded registry of
U.S. Census geographic units — states and state equivalents, counties
and county equivalents, places, and county subdivisions — keyed by
GEOID with a state > county > unit hierarchy.

> **Registry = geography/routing only. A jurisdiction-type match is
> not an eligibility determination.** That a unit is a county and a
> program accepts county applicants does not make that county eligible
> for that program. Eligibility is decided by each program's own
> rules (geography limits, population, match, deadlines) and human
> review. Every generated shard carries this disclaimer.

## How to run

Standard library only; Python 3.10+.

```bash
# Full national build — downloads the Census Gazetteer files and
# writes states.json plus one shard set per state:
python3 scripts/national/build_national_registry.py

# States index only (small; no per-state shards):
python3 scripts/national/build_national_registry.py --states-only

# Offline / fixture mode — read Gazetteer .txt or .zip files from a
# local directory instead of downloading:
python3 scripts/national/build_national_registry.py \
    --fixture-dir scripts/national/fixtures

# Explicit output directory and provenance date:
python3 scripts/national/build_national_registry.py \
    --out-dir site/data/national --as-of 2026-12-25
```

## State package integration

After refreshing the national Census registry, rebuild the linked county
packages, faith Beacon index, and generated state READMEs before validating
the public state-package mirror:

```bash
python3 scripts/national/build_national_registry.py --out-dir site/data/national
python3 scripts/national/expand_county_packages.py
python3 scripts/national/build_faith_beacon_index.py
python3 scripts/national/refresh_state_readmes.py
python3 scripts/national/build_state_packages.py
python3 scripts/national/build_state_packages.py --check
```

The state-package builder validates the checksummed Census county, place,
and subdivision layers for every jurisdiction. It also requires the matching
per-state faith package, records its source-backed church rows, and marks
local congregation coverage as not verified complete. The README builder
writes the geographic terms and faith-coverage caveats into all 52 state
README files. The national 2026 refresh is part of
`.github/workflows/site-smoke.yml`; it is not complete until that workflow
has successfully downloaded the source, rebuilt the artifacts, and passed
the post-build tests.

Tests (offline, synthetic fixture — state FIPS 99/98, "Example
State"; never publish fixture output as registry data):

```bash
python3 scripts/national/test_build_national_registry.py
```

## Output layout (lazy per-state loading)

```
site/data/national/
  states.json                 # index — load first, always small
  <state-fips>/counties.json      # load on demand
  <state-fips>/places.json        # load on demand
  <state-fips>/subdivisions.json  # load on demand
```

The client fetches `states.json` once, then fetches only the selected
state's shard(s). Each state record carries its relative shard paths
(`shards.counties` etc.), so the client never hard-codes the layout.
No shard contains another state's records, so national scale never
means a national-sized download.

Each shard is a self-describing envelope: `schema_version`
(`v3-national`), `kind`, `status`, `state_geoid`, `as_of`, `source`
(name, exact URL, vintage, provenance), `count`, `disclaimer`, and
`records` sorted by GEOID.

## Data sources

U.S. Census Bureau Gazetteer files, 2026 vintage. The 2026
national ZIP files are pipe-delimited text; the parser also accepts
tab-delimited legacy fixtures so historical tests remain reproducible.
The 2026 record layouts are documented by the Census Bureau at
https://www.census.gov/programs-surveys/geography/technical-documentation/records-layout/gaz-record-layouts/gaz26-record-layouts.html.
URLs are configurable constants at the top of
`build_national_registry.py` (`GAZETTEER_YEAR`, `BASE_URL`,
`GAZETTEER_FILES`):

| Kind | File |
| --- | --- |
| States | `https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_state_national.zip` |
| Counties | `https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_counties_national.zip` |
| Places | `https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_place_national.zip` |
| County subdivisions | `https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_cousubs_national.zip` |

Coverage honesty: the 2026 Gazetteer covers the 50 states, the
District of Columbia, and Puerto Rico. The Island Areas (American
Samoa, Guam, Northern Mariana Islands, U.S. Virgin Islands) are **not**
in these national files and therefore not in the Census geography
registry. That is a source limitation, not a claim those jurisdictions
do not exist; adding them requires a separate authoritative source and
review. The build now emits `manifest.json` with each shard's count,
size, SHA-256, source vintage, and as-of date.

GEOID hierarchy: state = 2 digits; county = state + 3; county
subdivision = county + 5; place = state + 5. **A place GEOID embeds
only the state, not a county**, and the Gazetteer does not assign
places to counties (places can span county lines). Place records
therefore have `parent_geoid` = state, `county_geoid: null`, and
`county_assignment: "UNAVAILABLE"`. A place-to-county crosswalk is
future work requiring its own source and review — it must never be
guessed from the GEOID or the place name.


## Geographic terminology and parent rules

- **Counties:** Census counties and county equivalents are identified by
  their five-character GEOID. County seats are not a Gazetteer field and
  remain `UNAVAILABLE` unless separately verified from an authoritative
  county or state source.
- **Townships / county subdivisions:** the published Census layer is
  `county_subdivisions`. Depending on the state, a subdivision may be a
  minor civil division, a census county division, or another statistical
  entity. It is incorrect to label every record a governmental township.
  Preserve the Census name and functional status; only use "township" as
  a legal/local-government label when an authoritative state or local
  source establishes that status.
- **Cities / places:** the Census `places` layer can include incorporated
  places and census-designated places (CDPs). A CDP is a statistical
  geography, not an incorporated municipality. The Gazetteer does not
  provide a county assignment for every place; place GEOIDs contain the
  state and place codes, not a county code. The builder keeps
  `parent_geoid` at the state and `county_assignment: "UNAVAILABLE"`
  until a separate authoritative spatial crosswalk is validated.
- **State packages:** every jurisdiction package links three independently
  validated shards — counties, places, and county subdivisions — through
  its `geography` metadata. The package builder validates source vintage,
  state FIPS/GEOID, parent relationships, row counts, and national
  manifest SHA-256 values before publishing those references.
- **Churches / faith communities:** church and faith-organization records
  are a separate community layer, never a Census geography layer. A
  denomination, diocese, or statewide association is not a local
  congregation. The registered Beacon layer is not a comprehensive
  national directory; records without a confirmed physical address and
  coordinates are not treated as local map pins. Keep unknown locations,
  operating status, services, and eligibility explicitly unavailable.
  Church-level coverage can be called complete only after independent,
  source-backed local congregation coverage is verified.

## Provenance and UNAVAILABLE labeling

- Fields copied from the Gazetteer: `provenance: "OBSERVED"`, with
  the exact source URL and `as_of` date on every shard.
- Parent/state/county codes parsed out of the GEOID: DERIVED (stated
  in each shard's `source.derived_fields`).
- Anything the source does not provide is `null` / `"UNAVAILABLE"` —
  never zero, never invented. SCENARIO is never used for registry
  geography.
- If the Census source is unreachable, do **not** fabricate a
  registry. Write `states.json` with `status: "UNAVAILABLE"`, an empty
  `records` list, and the exact generation command, and say so in the
  change description. The build script fails loudly (non-zero exit)
  on download or fixture errors rather than emitting a partial
  registry dressed as complete; it also refuses to write if a unit
  references a state GEOID absent from the state file.
- Generated shards are never hand-edited. Fix the builder or the
  source, re-run, and review the diff.

## Refresh cadence

- Re-run when Census publishes a new Gazetteer vintage (annually). Bump `GAZETTEER_YEAR`,
  re-run the full build, run the tests, and review the shard diff
  for boundary/name changes before committing — entity names and
  codes are not guaranteed stable across vintages.
- Between vintages, the registry does not change; there is no live
  polling. `as_of` records when the shard was generated from the
  named vintage, not a claim of real-time accuracy.
- Official websites and grant-routing contacts are **not** in the
  Gazetteer and are not generated here. They belong in the reviewed
  jurisdiction records (see `schemas/jurisdiction.schema.json`),
  added per jurisdiction with their own source and review state —
  starting from the existing 120 jurisdictions, never bulk-invented
  for the nation.
