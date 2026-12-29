from __future__ import annotations

import gzip
import hashlib
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "national"))
from build_county_boundary_index import build_index


def test_boundary_index_marks_missing_jurisdictions_and_verifies_published_artifact(tmp_path: Path) -> None:
    packages = [
        {"code": "TX", "name": "Texas", "fips": "48", "county_count": 1},
        {"code": "FL", "name": "Florida", "fips": "12", "county_count": 1},
    ]
    package_index = {
        "schema": "icare.state_packages.index.v1",
        "as_of": "2026-12-29",
        "count": 2,
        "packages": packages,
    }
    index_path = tmp_path / "site/data/state-packages/index.json"
    index_path.parent.mkdir(parents=True)
    index_path.write_text(json.dumps(package_index), encoding="utf-8")
    boundary_dir = tmp_path / "site/data/county-boundaries"
    boundary_dir.mkdir(parents=True)
    payload = gzip.compress(b'{"type":"FeatureCollection","features":[]}', mtime=0)
    (boundary_dir / "TX.geojson.gz").write_bytes(payload)
    metadata = {
        "schema": "icare.county_boundary_artifact.v1",
        "state_code": "TX",
        "state_fips": "48",
        "vintage": 2026,
        "feature_count": 1,
        "file": "TX.geojson.gz",
        "sha256": hashlib.sha256(payload).hexdigest(),
        "size_bytes": len(payload),
        "source_url": "https://www2.census.gov/geo/tiger/TIGER2026/COUNTY/tl_2026_us_county.zip",
    }
    (boundary_dir / "TX.json").write_text(json.dumps(metadata), encoding="utf-8")

    result = build_index(tmp_path, as_of="2026-12-29")
    rows = {row["code"]: row for row in result["packages"]}
    assert rows["TX"]["status"] == "PUBLISHED"
    assert rows["TX"]["feature_count"] == 1
    assert rows["FL"]["status"] == "NOT_ONBOARDED"
    assert result["schema"] == "icare.county_boundaries.index.v1"


def test_boundary_index_rejects_a_corrupt_published_artifact(tmp_path: Path) -> None:
    index_path = tmp_path / "site/data/state-packages/index.json"
    index_path.parent.mkdir(parents=True)
    index_path.write_text(json.dumps({"packages":[{"code":"TX","name":"Texas","fips":"48","county_count":1}]}), encoding="utf-8")
    boundary_dir = tmp_path / "site/data/county-boundaries"
    boundary_dir.mkdir(parents=True)
    (boundary_dir / "TX.geojson.gz").write_bytes(b"corrupt")
    (boundary_dir / "TX.json").write_text(json.dumps({
        "schema":"icare.county_boundary_artifact.v1","state_code":"TX","state_fips":"48",
        "vintage":2026,"feature_count":1,"file":"TX.geojson.gz","sha256":"0"*64,
        "size_bytes":7,"source_url":"https://example.gov/source.zip"
    }), encoding="utf-8")
    with pytest.raises(ValueError, match="SHA-256"):
        build_index(tmp_path, as_of="2026-12-29")
