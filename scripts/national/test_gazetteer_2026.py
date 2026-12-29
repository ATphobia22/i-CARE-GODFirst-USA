#!/usr/bin/env python3
"""Regression tests for the 2026 Census Gazetteer ingestion and manifest."""

from __future__ import annotations

import importlib.util
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location(
    "build_national_registry_2026", HERE / "build_national_registry.py"
)
registry = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(registry)


class Gazetteer2026Tests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.fixtures = self.root / "fixtures"
        self.output = self.root / "output"
        self.fixtures.mkdir()

    def tearDown(self) -> None:
        self.temp.cleanup()

    def write_fixture(self, kind: str, contents: str) -> None:
        filename = registry.GAZETTEER_FILES[kind].replace(".zip", ".txt")
        (self.fixtures / filename).write_text(contents, encoding="utf-8")

    def write_2026_pipe_fixtures(self) -> None:
        self.write_fixture(
            "states",
            "USPS|GEOID|GEOIDFQ|NAME|ALAND_SQMI|AWATER_SQMI|INTPTLAT|INTPTLONG\n"
            "GA|13|0400000US13|Georgia|57906.73|1533.98|32.6415|-83.4426\n",
        )
        self.write_fixture(
            "counties",
            "USPS|GEOID|GEOIDFQ|ANSICODE|NAME|ALAND_SQMI|AWATER_SQMI|INTPTLAT|INTPTLONG\n"
            "GA|13001|0500000US13001|00349113|Appling County|508.263|3.999|31.739726|-82.290102\n",
        )
        self.write_fixture(
            "places",
            "USPS|GEOID|GEOIDFQ|ANSICODE|NAME|LSAD|FUNCSTAT|ALAND_SQMI|AWATER_SQMI|INTPTLAT|INTPTLONG\n"
            "GA|1304000|1600000US1304000|00349113|Atlanta city|25|A|134.00|2.00|33.749|-84.388\n",
        )
        self.write_fixture(
            "subdivisions",
            "USPS|GEOID|GEOIDFQ|ANSICODE|NAME|FUNCSTAT|ALAND_SQMI|AWATER_SQMI|INTPTLAT|INTPTLONG\n"
            "GA|1300100001|0600000US1300100001|00349113|Appling County subdivision|A|508.263|3.999|31.739726|-82.290102\n",
        )

    def test_2026_source_vintage_and_exact_file_names(self) -> None:
        self.assertEqual(registry.GAZETTEER_YEAR, 2026)
        self.assertIn("2026_Gaz_counties_national.zip", registry.source_url("counties"))
        self.assertIn("2026_Gaz_place_national.zip", registry.source_url("places"))
        self.assertIn("2026_Gaz_cousubs_national.zip", registry.source_url("subdivisions"))
        self.assertIn("2026_Gaz_state_national.zip", registry.source_url("states"))

    def test_utf8_bom_is_removed_from_2026_header(self) -> None:
        rows = registry._rows_from_text(
            "\\ufeffUSPS|GEOID|NAME\\nGA|13001|Appling County\\n"
        )
        self.assertEqual(rows[0]["USPS"], "GA")
        self.assertEqual(rows[0]["GEOID"], "13001")
        self.assertEqual(rows[0]["NAME"], "Appling County")

    def test_pipe_delimited_2026_rows_and_tab_delimited_legacy_rows(self) -> None:
        pipe_rows = registry._rows_from_text(
            "USPS|GEOID|NAME\nGA|13001|Appling County\n"
        )
        tab_rows = registry._rows_from_text(
            "USPS\tGEOID\tNAME\nGA\t13001\tAppling County\n"
        )
        self.assertEqual(pipe_rows[0]["GEOID"], "13001")
        self.assertEqual(tab_rows[0]["GEOID"], "13001")

    def test_place_and_subdivision_legal_semantics_are_explicit(self) -> None:
        places = registry.build_place_records([
            {"GEOID": "1304000", "NAME": "Atlanta city", "LSAD": "25", "FUNCSTAT": "A"},
            {"GEOID": "1304200", "NAME": "Example CDP", "LSAD": "57", "FUNCSTAT": "S"},
        ])
        by_geoid = {row["geoid"]: row for row in places}
        self.assertEqual(by_geoid["1304200"]["place_classification"], "CENSUS_DESIGNATED_PLACE")
        self.assertEqual(by_geoid["1304200"]["incorporation_status"], "NOT_INCORPORATED_CDP")
        self.assertEqual(by_geoid["1304000"]["place_classification"], "NON_CDP_CENSUS_PLACE")
        self.assertEqual(by_geoid["1304000"]["incorporation_status"], "UNVERIFIED")
        self.assertEqual(by_geoid["1304000"]["lsad"], "25")

        subdivisions = registry.build_subdivision_records([
            {"GEOID": "1300100001", "NAME": "Example township", "FUNCSTAT": "A"},
            {"GEOID": "1300100002", "NAME": "Example CCD", "FUNCSTAT": "S"},
        ])
        by_subdivision = {row["geoid"]: row for row in subdivisions}
        self.assertEqual(by_subdivision["1300100001"]["governmental_status"], "ACTIVE_GOVERNMENT")
        self.assertEqual(by_subdivision["1300100001"]["name_type"], "TOWNSHIP_NAMED")
        self.assertEqual(by_subdivision["1300100001"]["legal_township_status"], "NOT_INDEPENDENTLY_VERIFIED")
        self.assertEqual(by_subdivision["1300100002"]["governmental_status"], "STATISTICAL_ENTITY")
        self.assertEqual(by_subdivision["1300100002"]["name_type"], "CENSUS_DIVISION_NAMED")

    def test_full_2026_build_preserves_types_and_emits_auditable_manifest(self) -> None:
        self.write_2026_pipe_fixtures()
        summary = registry.build(
            out_dir=self.output,
            fixture_dir=self.fixtures,
            as_of="2026-12-29",
        )
        self.assertEqual(summary["states"], 1)
        self.assertEqual(summary["shards"]["counties"]["records"], 1)
        self.assertEqual(summary["shards"]["places"]["records"], 1)
        self.assertEqual(summary["shards"]["subdivisions"]["records"], 1)

        places = json.loads((self.output / "13" / "places.json").read_text(encoding="utf-8"))
        self.assertEqual(places["source"]["vintage"], 2026)
        self.assertEqual(places["records"][0]["lsad"], "25")
        self.assertEqual(places["records"][0]["funcstat"], "A")
        self.assertIsNone(places["records"][0]["county_geoid"])
        self.assertEqual(places["records"][0]["county_assignment"], "UNAVAILABLE")
        self.assertEqual(places["records"][0]["place_classification"], "NON_CDP_CENSUS_PLACE")
        self.assertEqual(places["records"][0]["incorporation_status"], "UNVERIFIED")

        subdivisions = json.loads(
            (self.output / "13" / "subdivisions.json").read_text(encoding="utf-8")
        )
        self.assertEqual(subdivisions["records"][0]["county_geoid"], "13001")
        self.assertEqual(subdivisions["records"][0]["parent_geoid"], "13001")
        self.assertEqual(subdivisions["records"][0]["governmental_status"], "ACTIVE_GOVERNMENT")
        self.assertEqual(subdivisions["records"][0]["name_type"], "OTHER_CENSUS_SUBDIVISION")
        self.assertEqual(subdivisions["records"][0]["legal_township_status"], "NOT_INDEPENDENTLY_VERIFIED")

        manifest_path = self.output / "manifest.json"
        self.assertTrue(manifest_path.is_file())
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        self.assertEqual(manifest["source"], "U.S. Census Bureau 2026 Gazetteer Files")
        self.assertEqual(manifest["as_of"], "2026-12-29")
        self.assertEqual(manifest["totals"]["states"], 1)
        self.assertEqual(manifest["totals"]["counties"], 1)
        self.assertEqual(manifest["totals"]["places"], 1)
        self.assertEqual(manifest["totals"]["subdivisions"], 1)

        shard = next(item for item in manifest["shards"] if item["path"] == "13/places.json")
        digest = hashlib.sha256((self.output / shard["path"]).read_bytes()).hexdigest()
        self.assertEqual(shard["sha256"], digest)
        self.assertEqual(shard["count"], 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
