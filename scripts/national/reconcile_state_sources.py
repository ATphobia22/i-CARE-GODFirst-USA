#!/usr/bin/env python3
"""Reconcile canonical state-source registries with published mirrors, losslessly.

The canonical data/states/<USPS>/sources.json remains the write target.
Published site/data/state-packages/<USPS>/sources.json is treated as a
recoverable input because it may contain community records missing from the
canonical file. Optional sources_public_safety_delta.json files are applied
idempotently. Current canonical field values win conflicts, while fields that
are blank in the canonical row are retained from the published mirror.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
VALID_LEVELS = frozenset({"human_verified", "connected", "listed", "unavailable"})


def read_json(path: Path) -> dict[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except OSError as exc:
        raise ValueError(f"Cannot read {path}: {exc}") from exc
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON in {path}: {exc}") from exc
    if not isinstance(value, dict):
        raise ValueError(f"Expected a JSON object in {path}")
    return value


def json_bytes(value: Any) -> bytes:
    return (json.dumps(value, ensure_ascii=False, indent=1) + "\n").encode("utf-8")


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    try:
        temporary.write_bytes(json_bytes(value))
        temporary.replace(path)
    finally:
        if temporary.exists():
            temporary.unlink()


def summarize_verification(rows: list[dict[str, Any]]) -> dict[str, int]:
    counts: Counter[str] = Counter()
    for row in rows:
        level = str(row.get("verification_level") or "")
        if level not in VALID_LEVELS:
            raise ValueError(f"{row.get('id', '<no id>')}: invalid verification level {level!r}")
        counts[level] += 1
    return dict(sorted(counts.items()))


def _merge_values(mirror_value: Any, canonical_value: Any) -> Any:
    """Prefer non-empty canonical fields while retaining mirror-only evidence."""
    if isinstance(mirror_value, dict) and isinstance(canonical_value, dict):
        merged = dict(mirror_value)
        for key, value in canonical_value.items():
            if key in merged:
                merged[key] = _merge_values(merged[key], value)
            elif value is not None and value != "":
                merged[key] = value
        return merged
    if canonical_value is None or canonical_value == "":
        return mirror_value
    if isinstance(canonical_value, (list, dict)) and not canonical_value:
        return mirror_value
    return canonical_value


def _indexed_rows(document: dict[str, Any], label: str) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]]]:
    rows = document.get("sources")
    if not isinstance(rows, list):
        raise ValueError(f"{label}: sources must be an array")
    ordered: list[dict[str, Any]] = []
    by_id: dict[str, dict[str, Any]] = {}
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError(f"{label}: source rows must be JSON objects")
        source_id = str(row.get("id") or "").strip()
        if not source_id:
            raise ValueError(f"{label}: source row has no id")
        if source_id in by_id:
            raise ValueError(f"{label}: duplicate source id {source_id}")
        level = str(row.get("verification_level") or "")
        if level not in VALID_LEVELS:
            raise ValueError(f"{label}: {source_id} has invalid verification level {level!r}")
        clean = dict(row)
        ordered.append(clean)
        by_id[source_id] = clean
    return ordered, by_id


def merge_source_records(
    canonical: dict[str, Any],
    mirror: dict[str, Any],
    delta: dict[str, Any] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Union mirror, canonical and append-only delta records by stable source ID."""
    canonical_rows, canonical_by_id = _indexed_rows(canonical, "canonical sources")
    mirror_rows, mirror_by_id = _indexed_rows(mirror, "published mirror")
    delta_document = delta or {}
    delta_rows = delta_document.get("entries", [])
    if not isinstance(delta_rows, list):
        raise ValueError("source delta entries must be an array")

    merged_by_id: dict[str, dict[str, Any]] = {}
    ordered_ids: list[str] = []
    conflicts: set[str] = set()

    for row in mirror_rows:
        source_id = row["id"]
        merged_by_id[source_id] = dict(row)
        ordered_ids.append(source_id)

    for row in canonical_rows:
        source_id = row["id"]
        if source_id in merged_by_id:
            merged = _merge_values(merged_by_id[source_id], row)
            if merged != merged_by_id[source_id]:
                conflicts.add(source_id)
            merged_by_id[source_id] = merged
        else:
            merged_by_id[source_id] = dict(row)
            ordered_ids.append(source_id)

    delta_appended: list[str] = []
    delta_duplicates: list[str] = []
    for row in delta_rows:
        if not isinstance(row, dict):
            raise ValueError("source delta rows must be JSON objects")
        source_id = str(row.get("id") or "").strip()
        if not source_id:
            raise ValueError("source delta row has no id")
        level = str(row.get("verification_level") or "")
        if level not in VALID_LEVELS:
            raise ValueError(f"source delta {source_id} has invalid verification level {level!r}")
        if source_id in merged_by_id:
            delta_duplicates.append(source_id)
        else:
            merged_by_id[source_id] = dict(row)
            ordered_ids.append(source_id)
            delta_appended.append(source_id)

    final_rows = [merged_by_id[source_id] for source_id in ordered_ids]
    if len(final_rows) != len({row["id"] for row in final_rows}):
        raise ValueError("source union did not produce unique IDs")

    audit = {
        "canonical_source_count": len(canonical_rows),
        "published_mirror_source_count": len(mirror_rows),
        "delta_entry_count": len(delta_rows),
        "mirror_recovered_ids": sorted(set(mirror_by_id) - set(canonical_by_id)),
        "canonical_only_ids": sorted(set(canonical_by_id) - set(mirror_by_id)),
        "delta_appended_ids": sorted(delta_appended),
        "duplicate_ids": sorted(set(delta_duplicates)),
        "conflicting_ids": sorted(conflicts),
        "final_source_count": len(final_rows),
        "verification_counts": summarize_verification(final_rows),
    }
    return final_rows, audit


def reconcile_state_package(root: Path, code: str, check: bool = False) -> dict[str, Any]:
    canonical_dir = root / "data" / "states" / code
    mirror_dir = root / "site" / "data" / "state-packages" / code
    state_path = canonical_dir / "state.json"
    source_path = canonical_dir / "sources.json"
    mirror_path = mirror_dir / "sources.json"
    delta_path = canonical_dir / "sources_public_safety_delta.json"
    audit_path = canonical_dir / "sources_reconciliation.json"

    state = read_json(state_path)
    canonical = read_json(source_path)
    mirror = read_json(mirror_path)
    counties = read_json(canonical_dir / "counties.json")
    county_rows = counties.get("counties")
    if not isinstance(county_rows, list) or counties.get("count") != len(county_rows):
        raise ValueError(f"{code}: canonical county package count does not match county rows")
    if str(counties.get("state_code") or "") != code:
        raise ValueError(f"{code}: county package state_code mismatch")
    if str(counties.get("state_fips") or "") != str(state.get("state_fips") or ""):
        raise ValueError(f"{code}: county package state FIPS mismatch")
    delta = read_json(delta_path) if delta_path.is_file() else None

    require_code = str(state.get("state_code") or "")
    if require_code != code:
        raise ValueError(f"{code}: state.json identifies {require_code!r}")
    if str(canonical.get("state_code") or "") != code or str(mirror.get("state_code") or "") != code:
        raise ValueError(f"{code}: source document state_code mismatch")
    if str(canonical.get("state_fips") or "") != str(state.get("state_fips") or ""):
        raise ValueError(f"{code}: canonical source state FIPS mismatch")
    if str(mirror.get("state_fips") or "") != str(state.get("state_fips") or ""):
        raise ValueError(f"{code}: published mirror state FIPS mismatch")
    if delta and str(delta.get("state_code") or "") != code:
        raise ValueError(f"{code}: source delta state_code mismatch")

    rows, input_audit = merge_source_records(canonical, mirror, delta)
    counts = summarize_verification(rows)
    dates = [
        str(value)
        for value in (
            state.get("as_of"),
            canonical.get("as_of"),
            mirror.get("as_of"),
            delta.get("as_of") if delta else None,
        )
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(value or ""))
    ]
    as_of = max(dates) if dates else date.today().isoformat()

    reconciled_sources = dict(canonical)
    reconciled_sources["as_of"] = as_of
    reconciled_sources["count"] = len(rows)
    reconciled_sources["verification_counts"] = counts
    reconciled_sources["sources"] = rows

    reconciled_state = dict(state)
    reconciled_state["as_of"] = as_of
    reconciled_state["county_count"] = len(county_rows)
    reconciled_state["source_count"] = len(rows)
    reconciled_state["verification_counts"] = counts
    files = list(dict.fromkeys(str(item) for item in state.get("files", [])))
    for filename in ("README.md", "state.json", "counties.json", "sources.json", "sources_reconciliation.json"):
        if filename not in files:
            files.append(filename)
    if delta_path.is_file() and "sources_public_safety_delta.json" not in files:
        files.append("sources_public_safety_delta.json")
    reconciled_state["files"] = files

    audit = {
        "schema": "icare.state_sources_reconciliation.v1",
        "state_code": code,
        "as_of": as_of,
        "policy": (
            "Union published mirror + canonical source rows + optional append-only delta by stable ID; "
            "current canonical non-empty fields override mirror fields; mirror-only records are retained."
        ),
        **input_audit,
    }

    expected = {
        state_path: json_bytes(reconciled_state),
        source_path: json_bytes(reconciled_sources),
        audit_path: json_bytes(audit),
    }
    changed = [
        path.relative_to(root).as_posix()
        for path, content in expected.items()
        if not path.is_file() or path.read_bytes() != content
    ]
    if check:
        if changed:
            raise ValueError(f"{code}: source reconciliation required for {', '.join(changed)}")
    else:
        for path, content in expected.items():
            if not path.is_file() or path.read_bytes() != content:
                path.parent.mkdir(parents=True, exist_ok=True)
                temporary = path.with_name(path.name + ".tmp")
                try:
                    temporary.write_bytes(content)
                    temporary.replace(path)
                finally:
                    if temporary.exists():
                        temporary.unlink()
    return {"state": code, "sources": len(rows), "recovered": len(audit["mirror_recovered_ids"]), "delta_appended": len(audit["delta_appended_ids"]), "changed": changed}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--state", action="append", help="State USPS code; repeat to select more than one.")
    parser.add_argument("--check", action="store_true", help="Fail if any canonical source package needs reconciliation.")
    args = parser.parse_args()

    index = read_json(args.root / "site" / "data" / "state-packages" / "index.json")
    expected_codes = [str(entry.get("code") or "") for entry in index.get("packages", [])]
    if len(expected_codes) != 52 or len(set(expected_codes)) != 52:
        raise ValueError("State-package index must contain 52 unique jurisdiction codes")
    selected = [code.upper() for code in args.state] if args.state else expected_codes
    unknown = sorted(set(selected) - set(expected_codes))
    if unknown:
        raise ValueError(f"Unsupported jurisdiction codes: {', '.join(unknown)}")
    if len(selected) != len(set(selected)):
        raise ValueError("Duplicate --state selection")

    results = [reconcile_state_package(args.root, code, check=args.check) for code in selected]
    total = sum(item["sources"] for item in results)
    recovered = sum(item["recovered"] for item in results)
    changed = sum(bool(item["changed"]) for item in results)
    print(
        f"Reconciled {len(results)} jurisdictions: {total} source rows, "
        f"{recovered} mirror-only rows recovered, {changed} packages changed."
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError) as exc:
        print(f"state source reconciliation failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
