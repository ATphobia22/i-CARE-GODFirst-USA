#!/usr/bin/env python3
"""Build a verified index of per-jurisdiction 2026 county polygon artifacts."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
SOURCE_URL = "https://www2.census.gov/geo/tiger/TIGER2026/COUNTY/tl_2026_us_county.zip"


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
    return (json.dumps(value, ensure_ascii=False, indent=1, sort_keys=True) + "\n").encode("utf-8")


def build_index(root: Path, *, as_of: str) -> dict[str, Any]:
    package_index = read_json(root / "site" / "data" / "state-packages" / "index.json")
    packages = package_index.get("packages")
    if not isinstance(packages, list) or not packages:
        raise ValueError("State package index must contain jurisdiction packages")
    codes = [str(package.get("code") or "") for package in packages]
    if len(codes) != len(set(codes)):
        raise ValueError("State package index contains duplicate jurisdiction codes")

    boundary_dir = root / "site" / "data" / "county-boundaries"
    entries: list[dict[str, Any]] = []
    for package in sorted(packages, key=lambda item: str(item.get("code") or "")):
        code = str(package.get("code") or "")
        fips = str(package.get("fips") or "").zfill(2)
        if not re.fullmatch(r"[A-Z]{2}", code) or not re.fullmatch(r"\d{2}", fips):
            raise ValueError(f"Invalid jurisdiction index entry: {code!r}")
        metadata_path = boundary_dir / f"{code}.json"
        geometry_path = boundary_dir / f"{code}.geojson.gz"
        if not metadata_path.is_file() and not geometry_path.is_file():
            entries.append({
                "code": code,
                "name": str(package.get("name") or code),
                "fips": fips,
                "status": "NOT_ONBOARDED",
                "county_count_expected": package.get("county_count"),
            })
            continue
        if not metadata_path.is_file() or not geometry_path.is_file():
            raise ValueError(f"{code}: boundary metadata and geometry must be published together")
        metadata = read_json(metadata_path)
        if (
            metadata.get("schema") != "icare.county_boundary_artifact.v1"
            or metadata.get("state_code") != code
            or str(metadata.get("state_fips") or "") != fips
            or metadata.get("vintage") != 2026
            or metadata.get("file") != geometry_path.name
        ):
            raise ValueError(f"{code}: county-boundary metadata contract is invalid")
        if metadata.get("feature_count") != package.get("county_count"):
            raise ValueError(f"{code}: polygon feature count does not match canonical county package")
        content = geometry_path.read_bytes()
        if len(content) != metadata.get("size_bytes"):
            raise ValueError(f"{code}: county-boundary byte size does not match metadata")
        digest = hashlib.sha256(content).hexdigest()
        if digest != metadata.get("sha256"):
            raise ValueError(f"{code}: county-boundary SHA-256 verification failed")
        entries.append({
            "code": code,
            "name": str(package.get("name") or code),
            "fips": fips,
            "status": "PUBLISHED",
            "county_count_expected": package.get("county_count"),
            "feature_count": metadata["feature_count"],
            "vintage": metadata["vintage"],
            "legal_boundaries_as_of": metadata.get("legal_boundaries_as_of"),
            "geometry_file": geometry_path.name,
            "metadata_file": metadata_path.name,
            "sha256": digest,
            "size_bytes": len(content),
            "source_url": metadata["source_url"],
            "as_of": metadata.get("as_of"),
        })

    return {
        "schema": "icare.county_boundaries.index.v1",
        "as_of": as_of,
        "source": "U.S. Census Bureau TIGER/Line 2026 county polygon shapefile",
        "source_url": SOURCE_URL,
        "coverage_scope": "The 50 states, District of Columbia, and Puerto Rico as represented in the canonical state-package index.",
        "honesty": (
            "Published county polygons establish geographic context only. They do not establish "
            "a service area, a property boundary, a provider facility, or grant/program eligibility. "
            "NOT_ONBOARDED means no reviewed polygon artifact is published yet."
        ),
        "packages": entries,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--as-of", default=date.today().isoformat())
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", args.as_of):
        raise ValueError("--as-of must use YYYY-MM-DD")
    index = build_index(args.root, as_of=args.as_of)
    destination = args.root / "site" / "data" / "county-boundaries" / "index.json"
    expected = json_bytes(index)
    if args.check:
        if not destination.is_file() or destination.read_bytes() != expected:
            raise ValueError("County boundary index is missing or stale; rebuild without --check")
    else:
        destination.parent.mkdir(parents=True, exist_ok=True)
        temporary = destination.with_name(destination.name + ".tmp")
        try:
            temporary.write_bytes(expected)
            os.replace(temporary, destination)
        finally:
            if temporary.exists():
                temporary.unlink()
    print(
        "County boundary index verified: "
        + str(sum(item["status"] == "PUBLISHED" for item in index["packages"]))
        + " published jurisdiction packages; "
        + str(sum(item["status"] == "NOT_ONBOARDED" for item in index["packages"]))
        + " not onboarded."
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError) as exc:
        print(f"county boundary index build failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
