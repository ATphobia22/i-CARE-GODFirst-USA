# National Geography and Faith-Site Coverage

**Repository:** `ATphobia22/i-CARE-GODFirst-USA`  
**Audit date:** 2026-12-29  
**Canonical branch:** `main`  
**Scope:** 50 states, District of Columbia, and Puerto Rico (52 U.S. jurisdictions).

## Existing repository baseline

The repository already contains 52 canonical state/jurisdiction folders under
`data/states/`, 52 published mirrors under `site/data/state-packages/`,
and 52 entries in the state-package index. The audited package index records
3,222 county/county-equivalent rows. The separate national geography index
records 32,333 places and 36,421 county subdivisions. These are distinct
layers; the county number must not be used as a proxy for municipal or
township coverage.

At the audit point, the national geography manifest identifies the **2024
Census Gazetteer vintage**, even though the repository's package generation
date is later. A generation date does not change a source vintage. The
refresh pipeline therefore targets the 2026 Census Gazetteer and regenerates
the national shards and all county mirrors from one source vintage. The
2026 Census page confirms coverage for the 50 states, DC, and Puerto Rico;
the four Island Areas (American Samoa, Guam, Northern Mariana Islands, and
the U.S. Virgin Islands) are not included in those Gazetteer files.

The state package's existing `complete` value describes its state profile,
county package, and registered community-source files. It does not, by
itself, mean that all local government entities, congregations, or service
locations have been inventoried. The package build now adds a per-state
`geography` object linking independently validated county, place, and
county-subdivision shards and identifies their source vintage and freshness.

## Geographic interpretation rules

- **Counties:** the county layer includes counties and county equivalents.
  A county seat is not supplied by the Gazetteer and must remain
  `UNAVAILABLE` until separately verified.
- **Townships:** Census county subdivisions may represent minor civil
  divisions, census county divisions, or other statistical geography.
  Some are governmental townships; some are not. Do not rename every
  county subdivision as a township.
- **Cities and towns:** the Census place layer includes incorporated places
  and census-designated places (CDPs). A CDP is a statistical geography,
  not an incorporated municipality. Do not present every Census place as
  a legally incorporated city.
- **County relationships:** place GEOIDs encode the state and place codes,
  not a county. A place may cross county boundaries. The Gazetteer does
  not supply a universally authoritative place-to-county assignment, so
  place `county_geoid` stays null and `county_assignment` stays
  `UNAVAILABLE` until a separate authoritative crosswalk is validated.
- **Territory coverage:** the Census 2026 Gazetteer national files do not
  include AS, GU, MP, or VI. These require separate, explicitly sourced
  geography packages and must not be represented as absent jurisdictions.

## Church and faith-community coverage

The current national Faith Beacon file contains 752 organization records,
including 63 records categorized as `church`. In the audited file all 752
records are marked `STATE_CENTROID_ONLY`, have no verified physical-site
coordinates, and are not eligible for facility map pins. Some church or
faith records identify dioceses, denominations, or statewide organizations;
they are not a complete list of local congregations.

Accordingly:

1. Keep faith organizations and local congregation facilities as distinct
   record types. Do not convert a diocese, denomination, association, or
   statewide ministry into a local church pin.
2. A local church site needs a source-published facility name and address,
   city/locality, state, postal code where available, the official source
   URL, and validated coordinates. Keep its verification date and
   verification scope.
3. Do not claim a local site is currently operating, open, offering a
   particular service, accepting referrals, or eligible unless that claim
   has separate current evidence.
4. The IRS Tax Exempt Organization Search is not a comprehensive church
   directory: churches meeting section 501(c)(3) requirements can be
   automatically exempt and need not apply for IRS recognition. Use IRS
   records as a supplemental legal/tax reference, not as a facility
   locator or denominator for total churches.
5. OpenStreetMap may be used as a separately attributed supplemental
   source for mapped places of worship. It is community-maintained and
   must not be described as exhaustive. Any derived database distribution
   must honor ODbL attribution and share-alike obligations.
6. Faith participation remains voluntary. Access to assistance never
   depends on worship, prayer, religious instruction, or disclosure of
   religious identity.

The national church-location layer is therefore **PARTIAL / NOT
COMPREHENSIVE** until state-by-state local congregation records have been
independently checked against official congregation or denomination
directories and facility-level evidence. A lack of a registered record is
not evidence that a community has no church.

## Refresh and verification

Run the pipeline from the repository root:

```bash
python scripts/national/build_national_registry.py --out-dir site/data/national
python scripts/national/expand_county_packages.py
python scripts/national/build_faith_beacon_index.py
python scripts/national/refresh_state_readmes.py
python scripts/national/build_state_packages.py
python scripts/national/build_state_packages.py --check
python -m pytest -q tests scripts/national
```

The national geography `manifest.json` records a SHA-256 digest, byte size,
record count, and source vintage for every state/layer shard. The state
package builder verifies those digests and checks GEOID formats, state FIPS,
row counts, county-subdivision parent links, and the deliberate absence of
unsupported place-to-county assignments. If Census data cannot be fetched,
the build must fail; an old or partial dataset must never be relabeled as
the new vintage.
