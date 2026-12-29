# State Beacon Packages

## Purpose

The national community Beacon registry is also published as a lazily loaded jurisdiction package so resident and agency workflows can request only the selected state's records. The national source-of-truth registry remains `site/data/care/faith-beacons.json`; per-jurisdiction packages are deterministic projections of that registry, not independent records.

## Artifacts

- National registry: `site/data/care/faith-beacons.json`
- Package index: `site/data/care/beacons-by-state/index.json`
- Per-jurisdiction package: `site/data/care/beacons-by-state/{STATE}.json`
- Contract: `schemas/state-beacon-package.schema.json`

The package builder reads the canonical jurisdiction list from `site/data/state-packages/index.json` and writes one Beacon package for every indexed jurisdiction. If an observed source-backed Beacon exists for a territory represented in the national Beacon registry but not yet in the canonical jurisdiction index, the builder includes that jurisdiction using its recognized Census/FIPS code.

## Build and verify

From the repository root:

```bash
python scripts/national/build_faith_beacon_index.py
python -m pytest -q tests/test_faith_beacon_and_ncap_pipeline.py tests/test_state_beacon_packages.py
```

The repository's `site-smoke.yml` workflow rebuilds the national index and all state packages, runs the complete Python test suite, checks generated artifacts for pull requests, and persists deterministic generated data on `main`.

## Status semantics and safeguards

- `OBSERVED`: at least one registered source-backed Beacon record is present. This does not establish current operation, services, hours, capacity, geographic coverage, intake, or eligibility.
- `NO_REGISTERED_BEACONS`: no Beacon record was found in the currently registered inputs. It does not mean the jurisdiction has no organizations or services.
- Every Beacon keeps its source URL, source registry, category, and verification level. Source identity verification is not a service verification or eligibility decision.
- Availability remains `UNKNOWN`; eligibility remains `NOT_ASSESSED`.
- Faith participation is voluntary. Access to assistance must not require prayer, worship, religious instruction, or disclosure of religious identity.
- Exact map pins require a source-published street address and coordinates; unconfirmed or approximate locations are not rendered as facility pins.
- Public-facing dashboard surfaces must not display aggregate Beacon totals or KPI tiles. Counts in these machine-readable artifacts are build and validation metadata only.

## Refresh and authority

The national index is generated from registered state-package sources and the positive-Beacon registry. Add or correct a Beacon only after checking its official organization source and recording the evidence in the jurisdiction's canonical source package. Do not promote a directory listing to a partner, live feed, service claim, or verified intake location without the corresponding authorization and evidence.
