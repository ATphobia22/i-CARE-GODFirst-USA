#!/usr/bin/env python3
"""Validate committed jurisdiction packages and rebuild their public mirrors.

The canonical input is data/states/<USPS> in this repository. The public
site/data/state-packages tree is generated from that input. No private
workstation paths, external staged directories, network calls, or inferred
source evidence are used.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SOURCE_DIR = ROOT / "data" / "states"
DEFAULT_OUTPUT_DIR = ROOT / "site" / "data" / "state-packages"
DEFAULT_INDEX_TEMPLATE = DEFAULT_OUTPUT_DIR / "index.json"
PACKAGE_FILES = ("state.json", "counties.json", "sources.json")
EXPECTED_CODES = frozenset(
    "AK AL AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN "
    "MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA "
    "WA WV WI WY DC PR".split()
)
VALID_VERIFICATION_LEVELS = frozenset(
    {"human_verified", "connected", "listed", "unavailable"}
)


def read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except OSError as exc:
        raise ValueError(f"Cannot read {path}: {exc}") from exc
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON in {path}: {exc}") from exc


def json_bytes(value: Any) -> bytes:
    return (json.dumps(value, ensure_ascii=False, indent=1) + "\n").encode("utf-8")


def atomic_write(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp_path = path.with_name(path.name + ".tmp")
    try:
        temp_path.write_bytes(content)
        os.replace(temp_path, path)
    finally:
        if temp_path.exists():
            temp_path.unlink()


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def validate_package(code: str, source_dir: Path) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any], dict[str, bytes]]:
    package_dir = source_dir / code
    for filename in ("README.md", *PACKAGE_FILES):
        require((package_dir / filename).is_file(), f"{code}: missing {filename}")

    state = read_json(package_dir / "state.json")
    counties = read_json(package_dir / "counties.json")
    sources = read_json(package_dir / "sources.json")

    require(state.get("schema") == "icare.state_package.v1", f"{code}: unexpected state schema")
    require(state.get("state_code") == code, f"{code}: state_code mismatch")
    fips = str(state.get("state_fips") or "")
    require(re.fullmatch(r"\d{2}", fips) is not None, f"{code}: state_fips must be two digits")
    require(state.get("data_status") == "complete", f"{code}: state data is not complete")
    require(state.get("package_status") == "complete", f"{code}: package status is not complete")

    require(counties.get("schema") == "icare.state_package.counties.v2", f"{code}: county schema is not v2")
    require(counties.get("state_code") == code, f"{code}: county state_code mismatch")
    require(str(counties.get("state_fips") or "") == fips, f"{code}: county state_fips mismatch")
    county_rows = counties.get("counties")
    require(isinstance(county_rows, list) and county_rows, f"{code}: county records are missing")
    require(counties.get("count") == len(county_rows), f"{code}: county count does not match rows")
    require(state.get("county_count") == len(county_rows), f"{code}: state county_count does not match rows")

    county_geoids: set[str] = set()
    for row in county_rows:
        geoid = str(row.get("geoid") or "")
        require(re.fullmatch(r"\d{5}", geoid) is not None, f"{code}: invalid county GEOID {geoid!r}")
        require(geoid.startswith(fips), f"{code}: county GEOID {geoid} is outside state FIPS {fips}")
        require(str(row.get("state_fips") or "") == fips, f"{code}: county row state_fips mismatch for {geoid}")
        require(str(row.get("usps") or "") == code, f"{code}: county row USPS mismatch for {geoid}")
        require(geoid not in county_geoids, f"{code}: duplicate county GEOID {geoid}")
        county_geoids.add(geoid)

    require(sources.get("schema") == "icare.state_package.sources.v1", f"{code}: unexpected sources schema")
    require(sources.get("state_code") == code, f"{code}: sources state_code mismatch")
    require(str(sources.get("state_fips") or "") == fips, f"{code}: sources state_fips mismatch")
    source_rows = sources.get("sources")
    require(isinstance(source_rows, list), f"{code}: sources must be an array")
    require(sources.get("count") == len(source_rows), f"{code}: source count does not match rows")
    require(state.get("source_count") == len(source_rows), f"{code}: state source_count does not match rows")

    source_ids: set[str] = set()
    verification_counts: Counter[str] = Counter()
    for row in source_rows:
        source_id = str(row.get("id") or "").strip()
        require(source_id, f"{code}: source has no id")
        require(source_id not in source_ids, f"{code}: duplicate source id {source_id}")
        source_ids.add(source_id)
        level = str(row.get("verification_level") or "")
        require(level in VALID_VERIFICATION_LEVELS, f"{code}: invalid verification level {level!r}")
        verification_counts[level] += 1
    expected_counts = dict(sorted(verification_counts.items()))
    require(
        dict(sorted((sources.get("verification_counts") or {}).items())) == expected_counts,
        f"{code}: sources verification_counts do not match source rows",
    )
    require(
        dict(sorted((state.get("verification_counts") or {}).items())) == expected_counts,
        f"{code}: state verification_counts do not match source rows",
    )

    payloads = {name: (package_dir / name).read_bytes() for name in PACKAGE_FILES}
    return state, counties, sources, payloads


def validate_faith_site_coverage(code: str, fips: str, care_dir: Path) -> dict[str, Any]:
    """Attach church and faith coverage without implying a complete directory."""
    package_path = care_dir / "beacons-by-state" / f"{code}.json"
    package = read_json(package_path)
    require(package.get("schema") == "icare.state_beacon_package.v1", f"{code}: unexpected faith Beacon package schema")
    require(str(package.get("state_code") or "") == code, f"{code}: faith Beacon package state code mismatch")
    require(str(package.get("state_fips") or "") == fips, f"{code}: faith Beacon package FIPS mismatch")
    require(package.get("faith_participation_policy") == "VOLUNTARY_ONLY", f"{code}: faith participation must remain voluntary")
    require(package.get("service_access_policy") == "NO_RELIGIOUS_TEST_OR_WORSHIP_REQUIREMENT", f"{code}: assistance access cannot require worship")
    records = package.get("beacons")
    require(isinstance(records, list), f"{code}: faith Beacon records are missing")
    require(package.get("count") == len(records), f"{code}: faith Beacon package count mismatch")
    church_records = [
        record for record in records
        if isinstance(record, dict) and str(record.get("category") or "").lower() == "church"
    ]
    map_eligible_churches = [
        record for record in church_records
        if record.get("map_eligible") is True
        and record.get("location_precision") == "SOURCE_COORDINATES"
    ]
    return {
        "status": "PARTIAL_NOT_COMPREHENSIVE",
        "directory_completeness": "NOT_VERIFIED",
        "local_congregation_directory": "NOT_VERIFIED_COMPLETE",
        "registered_organization_records": len(records),
        "church_category_records": len(church_records),
        "map_eligible_church_sites": len(map_eligible_churches),
        "package_path": f"data/care/beacons-by-state/{code}.json",
        "faith_participation_policy": package["faith_participation_policy"],
        "service_access_policy": package["service_access_policy"],
        "honesty": (
            "Registered organization records are not a comprehensive census of congregations. "
            "A denomination or diocese is not a local church facility. No record is evidence "
            "of current operating status, service availability, or eligibility."
        ),
    }


def validate_geography_layers(code: str, fips: str, national_dir: Path) -> tuple[dict[str, Any], dict[str, int]]:
    """Validate the three Census geography shards linked by one state package."""
    manifest_path = national_dir / "manifest.json"
    manifest = read_json(manifest_path)
    require(manifest.get("status") == "AVAILABLE", "National geography manifest is not AVAILABLE")
    require(manifest.get("schema_version") == "v3-national", "Unexpected national geography manifest schema")
    manifest_rows = manifest.get("shards")
    require(isinstance(manifest_rows, list), "National geography manifest has no shard list")
    manifest_by_path = {
        str(row.get("path") or ""): row
        for row in manifest_rows
        if isinstance(row, dict)
    }

    layer_specs = (
        ("counties", "counties", r"\d{5}"),
        ("places", "places", r"\d{7}"),
        ("county_subdivisions", "subdivisions", r"\d{10}"),
    )
    layers: dict[str, dict[str, Any]] = {}
    totals: dict[str, int] = {}
    source_name = str(manifest.get("source") or "")
    vintage = 0
    as_of_values: set[str] = set()
    for layer_name, filename, geoid_pattern in layer_specs:
        relative = f"{fips}/{filename}.json"
        path = national_dir / relative
        require(path.is_file(), f"{code}: missing national geography shard {relative}")
        content = path.read_bytes()
        expected = manifest_by_path.get(relative)
        require(isinstance(expected, dict), f"{code}: {relative} is absent from national manifest")
        digest = hashlib.sha256(content).hexdigest()
        require(digest == expected.get("sha256"), f"{code}: checksum mismatch for {relative}")
        payload = json.loads(content.decode("utf-8"))
        require(payload.get("schema_version") == "v3-national", f"{code}: {relative} schema mismatch")
        require(payload.get("kind") == filename, f"{code}: {relative} kind mismatch")
        require(str(payload.get("state_geoid") or "") == fips, f"{code}: {relative} state GEOID mismatch")
        records = payload.get("records")
        require(isinstance(records, list), f"{code}: {relative} records are missing")
        require(payload.get("count") == len(records), f"{code}: {relative} count mismatch")
        require(expected.get("count") == len(records), f"{code}: {relative} manifest count mismatch")
        source = payload.get("source")
        require(isinstance(source, dict), f"{code}: {relative} source provenance is missing")
        this_vintage = source.get("vintage")
        require(isinstance(this_vintage, int), f"{code}: {relative} vintage is not an integer")
        require(str(source.get("name") or "") == source_name, f"{code}: {relative} source name mismatch")
        if vintage == 0:
            vintage = this_vintage
        require(this_vintage == vintage, f"{code}: mixed Census vintages in state geography shards")
        as_of = str(payload.get("as_of") or "")
        require(as_of, f"{code}: {relative} as_of is missing")
        as_of_values.add(as_of)

        seen_geoids: set[str] = set()
        for row in records:
            require(isinstance(row, dict), f"{code}: non-object geography row in {relative}")
            geoid = str(row.get("geoid") or "")
            require(re.fullmatch(geoid_pattern, geoid) is not None, f"{code}: invalid {filename} GEOID {geoid!r}")
            require(geoid.startswith(fips), f"{code}: {geoid} is outside state FIPS {fips}")
            require(str(row.get("state_geoid") or "") == fips, f"{code}: {geoid} state GEOID mismatch")
            require(geoid not in seen_geoids, f"{code}: duplicate GEOID {geoid} in {relative}")
            seen_geoids.add(geoid)
            if filename == "subdivisions":
                require(str(row.get("county_geoid") or "") == geoid[:5], f"{code}: subdivision parent county mismatch for {geoid}")
                require(str(row.get("parent_geoid") or "") == geoid[:5], f"{code}: subdivision parent GEOID mismatch for {geoid}")
                require(row.get("legal_township_status") == "NOT_INDEPENDENTLY_VERIFIED", f"{code}: unsupported legal township claim for {geoid}")
                require(row.get("governmental_status") in {
                    "ACTIVE_GOVERNMENT",
                    "ACTIVE_PARTIALLY_CONSOLIDATED_GOVERNMENT",
                    "STATISTICAL_ENTITY",
                    "GEOGRAPHY_HIERARCHY_FILLER",
                    "INACTIVE_GOVERNMENT",
                    "NONFUNCTIONING_LEGAL_ENTITY",
                    "UNAVAILABLE",
                }, f"{code}: invalid subdivision functional classification for {geoid}")
                require(row.get("name_type") in {
                    "CHARTER_TOWNSHIP_NAMED", "TOWNSHIP_NAMED", "TOWN_NAMED",
                    "BOROUGH_NAMED", "CITY_NAMED", "VILLAGE_NAMED",
                    "CENSUS_DIVISION_NAMED", "OTHER_CENSUS_SUBDIVISION",
                }, f"{code}: missing subdivision source-name classification for {geoid}")
            elif filename == "places":
                require(row.get("parent_geoid") == fips, f"{code}: place parent must remain the state for {geoid}")
                require(row.get("county_geoid") is None, f"{code}: do not infer a county for place {geoid}")
                require(row.get("county_assignment") == "UNAVAILABLE", f"{code}: place county assignment must remain UNAVAILABLE")
                is_cdp = str(row.get("lsad") or "") in {"55", "57", "62"}
                expected_class = "CENSUS_DESIGNATED_PLACE" if is_cdp else "NON_CDP_CENSUS_PLACE"
                expected_incorporation = "NOT_INCORPORATED_CDP" if is_cdp else "UNVERIFIED"
                require(row.get("place_classification") == expected_class, f"{code}: place classification does not match Census LSAD for {geoid}")
                require(row.get("incorporation_status") == expected_incorporation, f"{code}: incorrect incorporation status for {geoid}")
            else:
                require(str(row.get("parent_geoid") or "") == fips, f"{code}: county parent GEOID mismatch for {geoid}")

        totals[layer_name] = len(records)
        layers[layer_name] = {
            "path": f"data/national/{relative}",
            "count": len(records),
            "schema": payload["schema_version"],
        }

    require(len(as_of_values) == 1, f"{code}: geography shards have inconsistent as_of dates")
    as_of = next(iter(as_of_values))
    target_vintage = 2026
    status = "CURRENT" if vintage >= target_vintage else "STALE"
    geography = {
        "status": status,
        "source": source_name,
        "source_url": str(manifest.get("source_url") or ""),
        "vintage": vintage,
        "as_of": as_of,
        "layers": layers,
        "semantics": {
            "county_subdivisions": "Census county subdivisions; FUNCSTAT distinguishes active governmental, statistical, and other entities; not every subdivision is a governmental township.",
            "subdivision_legal_township_status": "NOT_INDEPENDENTLY_VERIFIED unless separate state/local legal-government evidence is joined.",
            "places": "Census places; LSAD 55, 57, and 62 identify Census-designated places; other records remain non-CDP Census places without a separate incorporation confirmation.",
            "place_incorporation_status": "UNVERIFIED for non-CDP places unless separately matched to Census Boundary and Annexation Survey/TIGER legal-place evidence.",
            "place_county_assignment": "UNAVAILABLE unless supplied by a separate authoritative spatial crosswalk; places can cross county boundaries.",
        },
    }
    return geography, totals


def prepare_build(source_dir: Path, output_dir: Path, index_template: Path) -> tuple[dict[str, Any], dict[str, Any], dict[str, bytes], dict[str, int]]:
    require(source_dir.is_dir(), f"Source directory does not exist: {source_dir}")
    index = read_json(index_template)
    entries = index.get("packages")
    require(isinstance(entries, list), f"Index template has no packages array: {index_template}")

    indexed_codes = [str(entry.get("code") or "") for entry in entries]
    require(len(indexed_codes) == len(set(indexed_codes)), "Index contains duplicate jurisdiction codes")
    require(set(indexed_codes) == EXPECTED_CODES, "Index must contain exactly the 50 states, DC, and Puerto Rico")
    source_codes = {path.name for path in source_dir.iterdir() if path.is_dir()}
    require(source_codes == EXPECTED_CODES, "Source directory does not contain exactly the 52 expected jurisdiction packages")

    normalized_index = json.loads(json.dumps(index))
    entry_by_code = {entry["code"]: entry for entry in normalized_index["packages"]}
    manifest_hashes: dict[str, str] = {}
    totals: Counter[str] = Counter()
    county_total = 0
    source_total = 0
    global_source_ids: set[str] = set()
    payload_by_code: dict[str, dict[str, bytes]] = {}
    national_dir = output_dir.parent / "national"
    care_dir = output_dir.parent / "care"
    geography_totals: Counter[str] = Counter()
    geography_vintages: set[int] = set()

    for code in sorted(EXPECTED_CODES):
        state, counties, sources, payloads = validate_package(code, source_dir)
        geography, geographic_counts = validate_geography_layers(
            code, str(state["state_fips"]), national_dir
        )
        faith_site_coverage = validate_faith_site_coverage(
            code, str(state["state_fips"]), care_dir
        )
        require(
            geography["layers"]["counties"]["count"] == len(counties["counties"]),
            f"{code}: state county package differs from national county shard",
        )
        payload_by_code[code] = payloads
        package_entry = entry_by_code[code]
        package_entry["name"] = str(state["name"])
        package_entry["fips"] = str(state["state_fips"])
        package_entry["status"] = "complete"
        package_entry["county_count"] = len(counties["counties"])
        package_entry["source_count"] = len(sources["sources"])
        package_entry["verification_counts"] = dict(sorted(sources["verification_counts"].items()))
        package_entry["completeness_scope"] = "STATE_PROFILE_COUNTY_PACKAGE_AND_REGISTERED_SOURCES"
        package_entry["coverage_gaps"] = {
            "municipal_incorporation_status": "PARTIAL_UNTIL_OFFICIAL_BOUNDARY_AND_ANNEXATION_SURVEY_OR_TIGER_JOIN",
            "legal_township_status": "NOT_INDEPENDENTLY_VERIFIED",
            "place_to_county_crosswalk": "UNAVAILABLE_UNTIL_AUTHORITATIVE_SPATIAL_JOIN",
            "local_congregation_directory": "NOT_VERIFIED_COMPLETE",
        }
        package_entry["geography"] = geography
        package_entry["faith_site_coverage"] = faith_site_coverage
        geography_totals.update(geographic_counts)
        geography_vintages.add(int(geography["vintage"]))

        for source in sources["sources"]:
            source_id = str(source["id"])
            require(source_id not in global_source_ids, f"Duplicate source id across jurisdictions: {source_id}")
            global_source_ids.add(source_id)
        totals.update(sources["verification_counts"])
        county_total += len(counties["counties"])
        source_total += len(sources["sources"])

        for filename, content in payloads.items():
            relative = f"{code}/{filename}"
            mirror_relative = f"site/data/state-packages/{relative}"
            manifest_hashes[mirror_relative] = hashlib.sha256(content).hexdigest()

    require(len(geography_vintages) == 1, "State packages do not share one national geography vintage")
    national_vintage = next(iter(geography_vintages))
    normalized_index["count"] = len(EXPECTED_CODES)
    normalized_index["geography"] = {
        "status": "CURRENT" if national_vintage >= 2026 else "STALE",
        "source": "U.S. Census Bureau " + str(national_vintage) + " Gazetteer Files",
        "vintage": national_vintage,
        "jurisdictions": len(EXPECTED_CODES),
        "layers": {
            "counties": geography_totals["counties"],
            "places": geography_totals["places"],
            "county_subdivisions": geography_totals["county_subdivisions"],
        },
        "semantics": "County subdivisions are not always governmental townships; Census places can include census-designated places and are not all incorporated municipalities.",
    }
    normalized_index["coverage_scope"] = {
        "core_state_package": "COMPLETE",
        "geography_vintage": national_vintage,
        "municipal_incorporation_status": "PARTIAL_UNTIL_OFFICIAL_BOUNDARY_AND_ANNEXATION_SURVEY_OR_TIGER_JOIN",
        "legal_township_status": "NOT_INDEPENDENTLY_VERIFIED",
        "place_to_county_crosswalk": "UNAVAILABLE_UNTIL_AUTHORITATIVE_SPATIAL_JOIN",
        "local_congregation_directory": "NOT_VERIFIED_COMPLETE",
    }
    normalized_index["faith_site_coverage"] = {
        "status": "PARTIAL_NOT_COMPREHENSIVE",
        "jurisdictions": len(EXPECTED_CODES),
        "directory_completeness": "NOT_VERIFIED",
        "standard": "Local congregation completeness requires independent official source review and facility-level evidence.",
        "faith_participation_policy": "VOLUNTARY_ONLY",
        "service_access_policy": "NO_RELIGIOUS_TEST_OR_WORSHIP_REQUIREMENT",
    }
    summary = normalized_index.setdefault("totals", {})
    summary["sources"] = source_total
    for level in sorted(VALID_VERIFICATION_LEVELS):
        summary[level] = totals[level]

    manifest = {
        "as_of": normalized_index.get("as_of"),
        "sha256": dict(sorted(manifest_hashes.items())),
    }
    metrics = {
        "jurisdictions": len(EXPECTED_CODES),
        "counties": county_total,
        "sources": source_total,
        "human_verified": totals["human_verified"],
        "connected": totals["connected"],
        "listed": totals["listed"],
        "unavailable": totals["unavailable"],
        "manifest_entries": len(manifest_hashes),
        "places": geography_totals["places"],
        "county_subdivisions": geography_totals["county_subdivisions"],
        "geography_vintage": national_vintage,
    }
    return normalized_index, manifest, payload_by_code, metrics


def build(source_dir: Path, output_dir: Path, index_template: Path, check: bool) -> dict[str, int]:
    index, manifest, payloads, metrics = prepare_build(source_dir, output_dir, index_template)
    expected_index = json_bytes(index)
    expected_manifest = json_bytes(manifest)

    if check:
        actual_codes = {path.name for path in output_dir.iterdir() if path.is_dir()} if output_dir.exists() else set()
        require(actual_codes == EXPECTED_CODES, "Published mirror does not contain exactly 52 jurisdiction directories")
        for code, files in payloads.items():
            for filename, expected in files.items():
                destination = output_dir / code / filename
                require(destination.is_file(), f"Published mirror is missing {destination}")
                require(destination.read_bytes() == expected, f"Published mirror differs from canonical data: {destination}")
        actual_index = read_json(output_dir / "index.json")
        actual_manifest = read_json(output_dir / "manifest.json")
        require(actual_index == index, "Published state-package index is stale; run the builder without --check")
        require(actual_manifest == manifest, "Published SHA-256 manifest is stale; run the builder without --check")
    else:
        for code, files in payloads.items():
            for filename, content in files.items():
                atomic_write(output_dir / code / filename, content)
        atomic_write(output_dir / "index.json", expected_index)
        atomic_write(output_dir / "manifest.json", expected_manifest)

    return metrics


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, default=DEFAULT_SOURCE_DIR)
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR)
    parser.add_argument("--index-template", type=Path, default=DEFAULT_INDEX_TEMPLATE)
    parser.add_argument("--check", action="store_true", help="validate the existing public mirror without writing files")
    args = parser.parse_args(argv)
    try:
        metrics = build(
            args.source_dir.resolve(),
            args.output_dir.resolve(),
            args.index_template.resolve(),
            args.check,
        )
    except (OSError, ValueError) as exc:
        print(f"state package build failed: {exc}", file=sys.stderr)
        return 1
    mode = "validated" if args.check else "built"
    print(
        f"{mode} {metrics['jurisdictions']} jurisdiction packages, "
        f"{metrics['counties']} counties, {metrics['sources']} sources, "
        f"{metrics['manifest_entries']} SHA-256 entries"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
