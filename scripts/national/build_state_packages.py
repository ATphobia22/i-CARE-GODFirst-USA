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


def reconcile_published_sources(
    state_code: str,
    canonical_sources: dict[str, Any],
    published_path: Path,
) -> dict[str, Any]:
    """Preserve previously published source rows until canonical retirement.

    Canonical rows always win on a stable source ID. A row found only in the
    current public mirror remains visible, but is explicitly downgraded to
    listed and marked as not reconfirmed. A canonical retired_source_ids
    entry is the only automatic way to remove a legacy-only row.
    """
    state_code = str(state_code).upper()
    merged = json.loads(json.dumps(canonical_sources))
    require(
        merged.get("schema") == "icare.state_package.sources.v1",
        f"{state_code}: canonical source schema is invalid",
    )
    require(merged.get("state_code") == state_code, f"{state_code}: canonical state_code mismatch")
    canonical_rows = merged.get("sources")
    require(isinstance(canonical_rows, list), f"{state_code}: canonical sources must be an array")

    retired_value = merged.get("retired_source_ids", [])
    require(isinstance(retired_value, list), f"{state_code}: retired_source_ids must be an array")
    retired_ids: set[str] = set()
    for raw_id in retired_value:
        source_id = str(raw_id or "").strip()
        require(source_id, f"{state_code}: retired_source_ids contains an empty id")
        require(source_id not in retired_ids, f"{state_code}: duplicate retired source id {source_id}")
        retired_ids.add(source_id)

    canonical_by_id: dict[str, dict[str, Any]] = {}
    for row in canonical_rows:
        require(isinstance(row, dict), f"{state_code}: canonical source row must be an object")
        source_id = str(row.get("id") or "").strip()
        require(source_id, f"{state_code}: canonical source row has no id")
        require(source_id not in canonical_by_id, f"{state_code}: duplicate canonical source id {source_id}")
        canonical_by_id[source_id] = row
    conflicts = sorted(retired_ids.intersection(canonical_by_id))
    require(not conflicts, f"{state_code}: source ids cannot be both canonical and retired: {conflicts}")

    retained_rows: list[dict[str, Any]] = []
    if published_path.is_file():
        published = read_json(published_path)
        require(
            published.get("schema") == "icare.state_package.sources.v1",
            f"{state_code}: published source mirror schema is invalid: {published_path}",
        )
        require(
            published.get("state_code") == state_code,
            f"{state_code}: published source mirror state_code mismatch",
        )
        require(
            str(published.get("state_fips") or "") == str(merged.get("state_fips") or ""),
            f"{state_code}: published source mirror state_fips mismatch",
        )
        published_rows = published.get("sources")
        require(isinstance(published_rows, list), f"{state_code}: published sources must be an array")
        published_ids: set[str] = set()
        for row in published_rows:
            require(isinstance(row, dict), f"{state_code}: published source row must be an object")
            source_id = str(row.get("id") or "").strip()
            require(source_id, f"{state_code}: published source row has no id")
            require(source_id not in published_ids, f"{state_code}: duplicate source id in published mirror: {source_id}")
            published_ids.add(source_id)
            if source_id in canonical_by_id or source_id in retired_ids:
                continue

            retained = json.loads(json.dumps(row))
            prior_level = str(
                retained.get("prior_verification_level")
                or retained.get("verification_level")
                or "listed"
            )
            require(
                prior_level in VALID_VERIFICATION_LEVELS,
                f"{state_code}: invalid prior verification level for retained source {source_id}",
            )
            retained["prior_verification_level"] = prior_level
            retained["verification_level"] = "listed"
            retained["record_lineage"] = "LEGACY_PUBLISHED_SNAPSHOT_RETAINED"
            retained["source_freshness"] = "NOT_RECONFIRMED"
            retained_rows.append(retained)

    retained_rows.sort(key=lambda row: str(row["id"]))
    effective_rows = list(canonical_rows) + retained_rows
    verification_counts = dict(sorted(Counter(
        str(row.get("verification_level") or "") for row in effective_rows
    ).items()))
    merged["sources"] = effective_rows
    merged["count"] = len(effective_rows)
    merged["verification_counts"] = verification_counts
    if retained_rows:
        merged["retained_legacy_count"] = len(retained_rows)
    else:
        merged.pop("retained_legacy_count", None)
    return merged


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

    for code in sorted(EXPECTED_CODES):
        state, counties, canonical_sources, canonical_payloads = validate_package(code, source_dir)
        published_sources_path = output_dir / code / "sources.json"
        sources = reconcile_published_sources(code, canonical_sources, published_sources_path)
        payloads = dict(canonical_payloads)
        if sources != canonical_sources:
            payloads["sources.json"] = json_bytes(sources)

        state_output = dict(state)
        state_output["source_count"] = len(sources["sources"])
        state_output["verification_counts"] = dict(sorted(sources["verification_counts"].items()))
        if state_output != state:
            payloads["state.json"] = json_bytes(state_output)

        payload_by_code[code] = payloads
        package_entry = entry_by_code[code]
        package_entry["name"] = str(state["name"])
        package_entry["fips"] = str(state["state_fips"])
        package_entry["status"] = "complete"
        package_entry["county_count"] = len(counties["counties"])
        package_entry["source_count"] = len(sources["sources"])
        package_entry["verification_counts"] = dict(sorted(sources["verification_counts"].items()))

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

    normalized_index["count"] = len(EXPECTED_CODES)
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
