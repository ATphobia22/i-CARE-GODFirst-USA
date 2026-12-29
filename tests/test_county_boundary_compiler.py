from __future__ import annotations

import gzip
import json
import sys
import zipfile
from pathlib import Path

import pytest
import shapefile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "national"))
from compile_county_boundaries import compile_state_boundaries, extract_tiger_county_shapefile


def make_county_shapefile(path: Path, rows: list[tuple[str, str, str]]) -> Path:
    writer = shapefile.Writer(str(path), shapeType=shapefile.POLYGON, encoding="utf-8")
    writer.field("STATEFP", "C", size=2)
    writer.field("COUNTYFP", "C", size=3)
    writer.field("GEOID", "C", size=5)
    writer.field("NAME", "C", size=100)
    writer.field("NAMELSAD", "C", size=100)
    writer.field("LSAD", "C", size=2)
    writer.field("ALAND", "N", size=14, decimal=0)
    writer.field("AWATER", "N", size=14, decimal=0)
    for state_fips, county_fips, name in rows:
        writer.poly([[(-100.0, 40.0), (-99.0, 40.0), (-99.0, 41.0), (-100.0, 41.0), (-100.0, 40.0)]])
        writer.record(state_fips, county_fips, state_fips + county_fips, name, name + " County", "06", 123456, 7890)
    writer.close()
    return path.with_suffix(".shp")


def test_compile_state_county_boundaries_to_deterministic_gzip_geojson(tmp_path: Path) -> None:
    shp_path = make_county_shapefile(
        tmp_path / "tl_2026_us_county",
        [("48", "001", "Anderson"), ("48", "003", "Andrews")],
    )
    output = tmp_path / "out"
    metadata = compile_state_boundaries(
        shp_path,
        "TX",
        "48",
        {"48001": "Anderson", "48003": "Andrews"},
        output,
        as_of="2026-12-29",
    )

    artifact = output / "TX.geojson.gz"
    assert artifact.is_file()
    assert metadata["schema"] == "icare.county_boundary_artifact.v1"
    assert metadata["state_code"] == "TX"
    assert metadata["state_fips"] == "48"
    assert metadata["vintage"] == 2026
    assert metadata["feature_count"] == 2
    assert metadata["file"] == "TX.geojson.gz"
    collection = json.loads(gzip.decompress(artifact.read_bytes()).decode("utf-8"))
    assert collection["type"] == "FeatureCollection"
    assert [feature["properties"]["GEOID"] for feature in collection["features"]] == ["48001", "48003"]
    assert collection["features"][0]["geometry"]["type"] == "Polygon"
    first_bytes = artifact.read_bytes()

    second = compile_state_boundaries(
        shp_path,
        "TX",
        "48",
        {"48001": "Anderson", "48003": "Andrews"},
        output,
        as_of="2026-12-29",
    )
    assert artifact.read_bytes() == first_bytes
    assert second["sha256"] == metadata["sha256"]


def test_boundary_compiler_rejects_wrong_state_fips_and_unmatched_counties(tmp_path: Path) -> None:
    shp_path = make_county_shapefile(tmp_path / "tl_2026_us_county", [("48", "001", "Anderson")])
    with pytest.raises(ValueError, match="not valid for FIPS 06"):
        compile_state_boundaries(shp_path, "CA", "06", {"48001": "Anderson"}, tmp_path / "bad-state", as_of="2026-12-29")
    with pytest.raises(ValueError, match="do not match canonical county package"):
        compile_state_boundaries(shp_path, "TX", "48", {"48001": "Anderson", "48003": "Andrews"}, tmp_path / "bad-set", as_of="2026-12-29")


def test_tiger_archive_extraction_requires_official_county_shapefile(tmp_path: Path) -> None:
    shp_path = make_county_shapefile(tmp_path / "tl_2026_us_county", [("48", "001", "Anderson")])
    archive = tmp_path / "tiger.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as zipped:
        for extension in (".shp", ".shx", ".dbf"):
            component = shp_path.with_suffix(extension)
            zipped.write(component, "nested/" + component.name)
    with extract_tiger_county_shapefile(archive, tmp_path / "extract") as extracted:
        assert extracted.is_file()
        assert extracted.name == "tl_2026_us_county.shp"
