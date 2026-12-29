#!/usr/bin/env python3
"""Reconcile jurisdiction source records and state-package metadata without data loss.

Canonical records win when the same stable ID has conflicting field values.
Unique mirror-only and delta-only records are restored to canonical state data.
No record is deleted, reclassified, or silently upgraded. The normal state
package builder subsequently regenerates published mirrors and SHA-256 hashes.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SOURCE_DIR = ROOT / "data" / "states"
DEFAULT_MIRROR_DIR = ROOT / "site" / "data" / "state-packages"
AS_OF = date.today().isoformat()


def read_json(path: Path) -> dict[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except OSError as exc:
        raise ValueError(f"Cannot read {path}: {exc}") from exc
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON in {path}: {exc}") from exc
    if not isinstance(value, dict):
        raise ValueError(f"Expected JSON object in {path}")
    return value


def atomic_write(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    try:
        temporary.write_text(content, encoding="utf-8")
        os.replace(temporary, path)
    finally:
        if temporary.exists():
            temporary.unlink()


def normalized_counts(rows: list[dict[str, Any]]) -> dict[str, int]:
    counts = Counter(str(row.get("verification_level") or "") for row in rows)
    if "" in counts:
        raise ValueError("A source record is missing verification_level")
    return dict(sorted(counts.items()))


def unique_rows(rows: list[dict[str, Any]], origin: str) -> dict[str, dict[str, Any]]:
    result: dict[str, dict[str, Any]] = {}
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError(f"{origin}: source row must be an object")
        source_id = str(row.get("id") or "").strip()
        if not source_id:
            raise ValueError(f"{origin}: source row has no stable id")
        if source_id in result:
            raise ValueError(f"{origin}: duplicate source id {source_id}")
        result[source_id] = row
    return result


def merge_source_records(
    canonical_rows: list[dict[str, Any]],
    mirror_rows: list[dict[str, Any]],
    delta_rows: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    canonical = unique_rows(canonical_rows, "canonical")
    mirror = unique_rows(mirror_rows, "published mirror")
    delta = unique_rows(delta_rows, "append-only delta")
    merged = dict(canonical)
    conflicts: list[str] = []
    restored_mirror: list[str] = []
    restored_delta: list[str] = []

    for source_id, row in delta.items():
        if source_id not in merged:
            merged[source_id] = row
            restored_delta.append(source_id)
        elif merged[source_id] != row:
            conflicts.append(source_id)

    for source_id, row in mirror.items():
        if source_id not in merged:
            merged[source_id] = row
            restored_mirror.append(source_id)
        elif merged[source_id] != row:
            conflicts.append(source_id)

    # Keep canonical ordering stable; append restored records in stable ID order.
    ordered = list(canonical.values())
    appended_ids = sorted((set(restored_delta) | set(restored_mirror)) - set(canonical))
    ordered.extend(merged[source_id] for source_id in appended_ids)
    audit = {
        "canonical_rows_before": len(canonical),
        "published_mirror_rows_before": len(mirror),
        "delta_rows_seen": len(delta),
        "mirror_rows_restored": len(restored_mirror),
        "mirror_ids_restored": sorted(restored_mirror),
        "delta_rows_restored": len(restored_delta),
        "delta_ids_restored": sorted(restored_delta),
        "conflicting_ids_canonical_preferred": sorted(set(conflicts)),
        "rows_after": len(ordered),
    }
    return ordered, audit


def reconcile_package(code: str, source_dir: Path, mirror_dir: Path, apply: bool) -> dict[str, Any]:
    package_dir = source_dir / code
    canonical_path = package_dir / "sources.json"
    state_path = package_dir / "state.json"
    mirror_path = mirror_dir / code / "sources.json"
    canonical_doc = read_json(canonical_path)
    state_doc = read_json(state_path)
    mirror_doc = read_json(mirror_path)
    counties_doc = read_json(package_dir / "counties.json")
    county_rows = counties_doc.get("counties")
    if not isinstance(county_rows, list) or not county_rows:
        raise ValueError(f"{code}: canonical county records are missing")
    if counties_doc.get("count") != len(county_rows):
        raise ValueError(f"{code}: county document count does not match its rows")
    if counties_doc.get("state_code") != code:
        raise ValueError(f"{code}: county document state_code mismatch")
    state_fips = str(state_doc.get("state_fips") or "")
    county_geoids = [str(row.get("geoid") or "") for row in county_rows]
    if any(len(geoid) != 5 or not geoid.isdigit() or not geoid.startswith(state_fips) for geoid in county_geoids):
        raise ValueError(f"{code}: county GEOID is invalid or outside its state FIPS")
    if len(county_geoids) != len(set(county_geoids)):
        raise ValueError(f"{code}: duplicate county GEOID")
    county_count = len(county_rows)

    canonical_rows = canonical_doc.get("sources")
    mirror_rows = mirror_doc.get("sources")
    if not isinstance(canonical_rows, list) or not isinstance(mirror_rows, list):
        raise ValueError(f"{code}: canonical and published sources must be arrays")

    delta_rows: list[dict[str, Any]] = []
    delta_files: list[str] = []
    for delta_path in sorted(package_dir.glob("sources*_delta.json")):
        delta_doc = read_json(delta_path)
        if delta_doc.get("state_code") != code:
            raise ValueError(f"{code}: delta jurisdiction mismatch in {delta_path.name}")
        entries = delta_doc.get("entries")
        if not isinstance(entries, list):
            raise ValueError(f"{code}: delta entries must be an array in {delta_path.name}")
        if delta_doc.get("operation") != "append_if_missing":
            raise ValueError(f"{code}: unsupported delta operation in {delta_path.name}")
        delta_rows.extend(entries)
        delta_files.append(delta_path.name)

    merged, audit = merge_source_records(canonical_rows, mirror_rows, delta_rows)
    counts = normalized_counts(merged)
    rows_changed = merged != canonical_rows
    metadata_changed = (
        canonical_doc.get("count") != len(merged)
        or canonical_doc.get("verification_counts") != counts
        or state_doc.get("source_count") != len(merged)
        or state_doc.get("verification_counts") != counts
        or state_doc.get("county_count") != county_count
    )
    canonical_doc["sources"] = merged
    canonical_doc["count"] = len(merged)
    canonical_doc["verification_counts"] = counts
    state_doc["source_count"] = len(merged)
    state_doc["verification_counts"] = counts
    state_doc["county_count"] = county_count
    if rows_changed or metadata_changed:
        canonical_doc["as_of"] = max(str(canonical_doc.get("as_of") or ""), AS_OF)
        state_doc["as_of"] = max(str(state_doc.get("as_of") or ""), AS_OF)
        state_doc["source_reconciliation"] = {
            "as_of": AS_OF,
            "policy": "canonical_preferred_union_of_canonical_published_mirror_and_append_only_deltas",
            "delta_files": delta_files,
            **audit,
        }

    canonical_content = json.dumps(canonical_doc, ensure_ascii=False, indent=1) + "\n"
    state_content = json.dumps(state_doc, ensure_ascii=False, indent=1) + "\n"
    changed = (
        canonical_path.read_text(encoding="utf-8") != canonical_content
        or state_path.read_text(encoding="utf-8") != state_content
    )
    if apply and changed:
        atomic_write(canonical_path, canonical_content)
        atomic_write(state_path, state_content)
    if not apply and changed:
        raise ValueError(
            f"{code}: source reconciliation required; run scripts/national/reconcile_state_sources.py --apply"
        )
    return {"code": code, "changed": changed, **audit, "verification_counts": counts}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, default=DEFAULT_SOURCE_DIR)
    parser.add_argument("--mirror-dir", type=Path, default=DEFAULT_MIRROR_DIR)
    parser.add_argument("--state", help="Reconcile one USPS jurisdiction code; default is every package")
    parser.add_argument("--apply", action="store_true", help="Write canonical source and state metadata")
    args = parser.parse_args()

    if args.state:
        codes = [args.state.strip().upper()]
    else:
        codes = sorted(path.name for path in args.source_dir.iterdir() if path.is_dir())

    # Preflight the complete national merge before writing any jurisdiction.
    # A late global-ID collision must never leave a partially reconciled tree.
    global_ids: dict[str, str] = {}
    for code in codes:
        package_dir = args.source_dir / code
        canonical_doc = read_json(package_dir / "sources.json")
        mirror_doc = read_json(args.mirror_dir / code / "sources.json")
        state_doc = read_json(package_dir / "state.json")
        counties_doc = read_json(package_dir / "counties.json")
        county_rows = counties_doc.get("counties")
        state_fips = str(state_doc.get("state_fips") or "")
        if (
            not isinstance(county_rows, list)
            or not county_rows
            or counties_doc.get("count") != len(county_rows)
            or counties_doc.get("state_code") != code
        ):
            raise ValueError(f"{code}: county package count or jurisdiction contract is invalid")
        county_geoids = [str(row.get("geoid") or "") for row in county_rows]
        if (
            any(len(geoid) != 5 or not geoid.isdigit() or not geoid.startswith(state_fips) for geoid in county_geoids)
            or len(county_geoids) != len(set(county_geoids))
        ):
            raise ValueError(f"{code}: county GEOIDs are invalid or duplicated")
        delta_rows: list[dict[str, Any]] = []
        for delta_path in sorted(package_dir.glob("sources*_delta.json")):
            delta_doc = read_json(delta_path)
            if delta_doc.get("state_code") != code or delta_doc.get("operation") != "append_if_missing":
                raise ValueError(f"{code}: invalid append-only delta contract in {delta_path.name}")
            entries = delta_doc.get("entries")
            if not isinstance(entries, list):
                raise ValueError(f"{code}: delta entries must be an array in {delta_path.name}")
            delta_rows.extend(entries)
        merged, _ = merge_source_records(
            canonical_doc.get("sources") or [],
            mirror_doc.get("sources") or [],
            delta_rows,
        )
        for row in merged:
            source_id = str(row["id"])
            previous = global_ids.get(source_id)
            if previous and previous != code:
                raise ValueError(f"Duplicate source id across jurisdictions: {source_id} ({previous}, {code})")
            global_ids[source_id] = code

    results = [
        reconcile_package(code, args.source_dir, args.mirror_dir, args.apply)
        for code in codes
    ]

    changed = sum(1 for item in results if item["changed"])
    affected_jurisdictions = sum(
        1 for item in results
        if item["mirror_rows_restored"] or item["delta_rows_restored"]
    )
    mirror_restored = sum(item["mirror_rows_restored"] for item in results)
    delta_restored = sum(item["delta_rows_restored"] for item in results)
    conflicts = sum(len(item["conflicting_ids_canonical_preferred"]) for item in results)
    total_rows = sum(item["rows_after"] for item in results)
    verification_totals: Counter[str] = Counter()
    for code in codes:
        source_doc = read_json(args.source_dir / code / "sources.json")
        verification_totals.update(normalized_counts(source_doc["sources"]))
    print(
        f"source reconciliation: {len(results)} jurisdictions; {changed} changed; "
        f"{affected_jurisdictions} jurisdictions with restored records; "
        f"{mirror_restored} published-only rows restored; {delta_restored} delta rows restored; "
        f"{conflicts} canonical-preferred conflicts; {total_rows} source rows; "
        f"verification_counts={json.dumps(dict(sorted(verification_totals.items())), sort_keys=True)}"
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError) as exc:
        print(f"source reconciliation failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
