#!/usr/bin/env python3
"""Compile one jurisdiction's 2026 TIGER/Line county polygons into deterministic GeoJSON.

This is a polygon-boundary build, not a Gazetteer-centroid conversion. It
requires the exact county GEOID set from the canonical jurisdiction package,
then emits a gzip-compressed GeoJSON FeatureCollection and a SHA-256 sidecar.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
import zipfile
from contextlib import contextmanager
from datetime import date
from pathlib import Path, PurePosixPath
from typing import Any, Iterator

import shapefile

ROOT = Path(__file__).resolve().parents[2]
TIGER_YEAR = 2026
TIGER_SOURCE_URL = "https://www2.census.gov/geo/tiger/TIGER2026/COUNTY/tl_2026_us_county.zip"
TIGER_METADATA_URL = "https://www.census.gov/geographies/mapping-files/2026/geo/tiger-line-file.html"
SHAPEFILE_STEM = "tl_2026_us_county"
REQUIRED_FIELDS = ("STATEFP", "COUNTYFP", "GEOID", "NAME", "NAMELSAD", "LSAD", "ALAND", "AWATER")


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


def atomic_write(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    try:
        temporary.write_bytes(content)
        os.replace(temporary, path)
    finally:
        if temporary.exists():
            temporary.unlink()


def json_bytes(value: Any) -> bytes:
    return (json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n").encode("utf-8")


@contextmanager
def extract_tiger_county_shapefile(archive_path: Path, extraction_dir: Path) -> Iterator[Path]:
    """Extract only the expected shapefile components, ignoring unsafe ZIP paths."""
    archive_path = Path(archive_path)
    extraction_dir = Path(extraction_dir)
    if not archive_path.is_file():
        raise ValueError(f"TIGER archive does not exist: {archive_path}")
    extraction_dir.mkdir(parents=True, exist_ok=True)
    expected_extensions = (".shp", ".shx", ".dbf", ".prj", ".cpg")
    extracted: dict[str, Path] = {}
    try:
        with zipfile.ZipFile(archive_path) as archive:
            if archive.testzip() is not None:
                raise ValueError("TIGER county archive failed ZIP CRC validation")
            members: dict[str, list[zipfile.ZipInfo]] = {}
            for info in archive.infolist():
                if info.is_dir():
                    continue
                basename = PurePosixPath(info.filename.replace("\\", "/")).name
                members.setdefault(basename.lower(), []).append(info)
            for extension in expected_extensions:
                filename = (SHAPEFILE_STEM + extension).lower()
                matches = members.get(filename, [])
                if not matches and extension in {".shp", ".shx", ".dbf"}:
                    raise ValueError(f"TIGER archive is missing {SHAPEFILE_STEM + extension}")
                if len(matches) > 1:
                    raise ValueError(f"TIGER archive contains ambiguous {SHAPEFILE_STEM + extension} members")
                if matches:
                    target = extraction_dir / (SHAPEFILE_STEM + extension)
                    with archive.open(matches[0]) as source, target.open("wb") as destination:
                        shutil.copyfileobj(source, destination, length=1024 * 1024)
                    extracted[extension] = target
    except zipfile.BadZipFile as exc:
        raise ValueError(f"Invalid TIGER county ZIP archive: {exc}") from exc
    yield extracted[".shp"]


def compile_state_boundaries(
    shapefile_path: Path,
    state_code: str,
    state_fips: str,
    expected_counties: dict[str, str],
    output_dir: Path,
    *,
    as_of: str,
) -> dict[str, Any]:
    """Build a verified state FeatureCollection from the 2026 county polygon layer."""
    code = str(state_code).upper().strip()
    fips = str(state_fips).zfill(2)
    if not re.fullmatch(r"[A-Z]{2}", code):
        raise ValueError(f"Invalid USPS jurisdiction code: {code!r}")
    if not re.fullmatch(r"\d{2}", fips):
        raise ValueError(f"{code}: state FIPS must be exactly two digits")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", as_of):
        raise ValueError(f"{code}: as_of must use YYYY-MM-DD")
    if not expected_counties:
        raise ValueError(f"{code}: canonical county GEOID set is empty")
    for geoid in expected_counties:
        if not re.fullmatch(r"\d{5}", geoid) or not geoid.startswith(fips):
            raise ValueError(f"{code}: expected county GEOID {geoid!r} is invalid for FIPS {fips}")

    reader = shapefile.Reader(str(shapefile_path), encoding="utf-8")
    field_names = [str(field[0]).upper() for field in reader.fields[1:]]
    missing_fields = sorted(set(REQUIRED_FIELDS) - set(field_names))
    if missing_fields:
        raise ValueError(f"TIGER county shapefile is missing required fields: {', '.join(missing_fields)}")
    field_index = {name: field_names.index(name) for name in REQUIRED_FIELDS}
    features: list[dict[str, Any]] = []
    seen: set[str] = set()

    try:
        for shape_record in reader.iterShapeRecords():
            values = list(shape_record.record)
            record_state = str(values[field_index["STATEFP"]]).zfill(2)
            if record_state != fips:
                continue
            county_fips = str(values[field_index["COUNTYFP"]]).zfill(3)
            geoid = str(values[field_index["GEOID"]]).zfill(5)
            if geoid != fips + county_fips or not re.fullmatch(r"\d{5}", geoid):
                raise ValueError(f"{code}: TIGER row has inconsistent county GEOID {geoid!r}")
            if geoid in seen:
                raise ValueError(f"{code}: duplicate county GEOID {geoid}")
            if geoid not in expected_counties:
                raise ValueError(f"{code}: TIGER county GEOID {geoid} is not in the canonical county package")
            geometry = shape_record.shape.__geo_interface__
            if geometry.get("type") not in {"Polygon", "MultiPolygon"}:
                raise ValueError(f"{code}: {geoid} has unsupported polygon geometry {geometry.get('type')!r}")
            name = str(values[field_index["NAME"]]).strip()
            namelsad = str(values[field_index["NAMELSAD"]]).strip()
            feature = {
                "type": "Feature",
                "id": geoid,
                "properties": {
                    "GEOID": geoid,
                    "STATEFP": fips,
                    "COUNTYFP": county_fips,
                    "NAME": name,
                    "NAMELSAD": namelsad,
                    "LSAD": str(values[field_index["LSAD"]]).strip(),
                    "ALAND": int(values[field_index["ALAND"]]),
                    "AWATER": int(values[field_index["AWATER"]]),
                    "USPS": code,
                    "usps": code,
                    "vintage": TIGER_YEAR,
                    "provenance": "OBSERVED",
                },
                "geometry": geometry,
            }
            features.append(feature)
            seen.add(geoid)
    finally:
        reader.close()

    expected = set(expected_counties)
    if seen != expected:
        missing = sorted(expected - seen)
        unexpected = sorted(seen - expected)
        raise ValueError(
            f"{code}: TIGER county GEOIDs do not match canonical county package; "
            f"missing={missing[:12]}, unexpected={unexpected[:12]}"
        )
    features.sort(key=lambda feature: feature["id"])
    collection = {
        "type": "FeatureCollection",
        "name": f"{code} 2026 Census TIGER/Line County Boundaries",
        "metadata": {
            "schema": "icare.county_boundaries.geojson.v1",
            "state_code": code,
            "state_fips": fips,
            "vintage": TIGER_YEAR,
            "legal_boundaries_as_of": "2026-01-01",
            "as_of": as_of,
            "source_url": TIGER_SOURCE_URL,
            "notice": (
                "County polygons identify legal Census county and county-equivalent boundaries. "
                "They do not establish property containment, service coverage, provider locations, "
                "or grant eligibility."
            ),
        },
        "features": features,
    }
    uncompressed = json_bytes(collection)
    compressed_file = Path(output_dir) / f"{code}.geojson.gz"
    Path(output_dir).mkdir(parents=True, exist_ok=True)
    temporary = compressed_file.with_name(compressed_file.name + ".tmp")
    try:
        with temporary.open("wb") as raw:
            with gzip.GzipFile(filename="", mode="wb", fileobj=raw, compresslevel=9, mtime=0) as stream:
                stream.write(uncompressed)
        os.replace(temporary, compressed_file)
    finally:
        if temporary.exists():
            temporary.unlink()

    compressed = compressed_file.read_bytes()
    metadata = {
        "schema": "icare.county_boundary_artifact.v1",
        "state_code": code,
        "state_fips": fips,
        "vintage": TIGER_YEAR,
        "legal_boundaries_as_of": "2026-01-01",
        "as_of": as_of,
        "source": "U.S. Census Bureau 2026 TIGER/Line Shapefiles",
        "source_url": TIGER_SOURCE_URL,
        "documentation_url": TIGER_METADATA_URL,
        "file": compressed_file.name,
        "media_type": "application/geo+json",
        "content_encoding": "gzip",
        "feature_count": len(features),
        "sha256": hashlib.sha256(compressed).hexdigest(),
        "size_bytes": len(compressed),
        "county_geoids_match_canonical_package": True,
        "geometry_types": sorted({feature["geometry"]["type"] for feature in features}),
        "provenance": "OBSERVED",
        "honesty": (
            "Polygon boundaries are geographic reference data only. They are not a parcel survey, "
            "provider service area, eligibility determination, or evidence of assistance availability."
        ),
    }
    atomic_write(Path(output_dir) / f"{code}.json", json_bytes(metadata))
    return metadata


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True, help="Official tl_2026_us_county.zip archive")
    parser.add_argument("--state", required=True, help="USPS jurisdiction code, for example TX")
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--output-dir", type=Path, help="Defaults to site/data/county-boundaries")
    parser.add_argument("--as-of", default=date.today().isoformat())
    args = parser.parse_args()

    code = args.state.strip().upper()
    index = read_json(args.root / "site" / "data" / "state-packages" / "index.json")
    package = next((item for item in index.get("packages", []) if item.get("code") == code), None)
    if package is None:
        raise ValueError(f"{code}: no canonical jurisdiction package exists")
    state_doc = read_json(args.root / "data" / "states" / code / "state.json")
    county_doc = read_json(args.root / "data" / "states" / code / "counties.json")
    if state_doc.get("state_code") != code or county_doc.get("state_code") != code:
        raise ValueError(f"{code}: canonical state/county package jurisdiction mismatch")
    state_fips = str(state_doc.get("state_fips") or "")
    expected = {
        str(row.get("geoid") or ""): str(row.get("name") or "")
        for row in county_doc.get("counties", [])
        if isinstance(row, dict)
    }
    output_dir = args.output_dir or (args.root / "site" / "data" / "county-boundaries")
    with tempfile.TemporaryDirectory(prefix="icare-tiger-2026-") as temporary_dir:
        with extract_tiger_county_shapefile(args.archive, Path(temporary_dir)) as shp_path:
            metadata = compile_state_boundaries(
                shp_path, code, state_fips, expected, output_dir, as_of=args.as_of
            )
    print(
        f"{code}: compiled {metadata['feature_count']} official county polygons "
        f"from Census TIGER/Line {TIGER_YEAR}; sha256={metadata['sha256']}"
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, shapefile.ShapefileException, zipfile.BadZipFile) as exc:
        print(f"county boundary build failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
