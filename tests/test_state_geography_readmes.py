from __future__ import annotations

import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "national" / "refresh_state_readmes.py"
SPEC = importlib.util.spec_from_file_location("refresh_state_readmes", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)

STATE_CODES = (
    "AK AL AR AZ CA CO CT DC DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI "
    "MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA PR RI SC SD TN TX UT "
    "VA VT WA WI WV WY"
).split()
STATE_FIPS = {
    "AK":"02","AL":"01","AR":"05","AZ":"04","CA":"06","CO":"08","CT":"09",
    "DC":"11","DE":"10","FL":"12","GA":"13","HI":"15","IA":"19","ID":"16",
    "IL":"17","IN":"18","KS":"20","KY":"21","LA":"22","MA":"25","MD":"24",
    "ME":"23","MI":"26","MN":"27","MO":"29","MS":"28","MT":"30","NC":"37",
    "ND":"38","NE":"31","NH":"33","NJ":"34","NM":"35","NV":"32","NY":"36",
    "OH":"39","OK":"40","OR":"41","PA":"42","PR":"72","RI":"44","SC":"45",
    "SD":"46","TN":"47","TX":"48","UT":"49","VA":"51","VT":"50","WA":"53",
    "WI":"55","WV":"54","WY":"56",
}


def write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, sort_keys=True), encoding="utf-8")


def create_fixture_root(root: Path, invalid_place_county: bool = False) -> None:
    packages = []
    source_name = "U.S. Census Bureau 2026 Gazetteer Files"
    as_of = "2026-12-29"
    for code in STATE_CODES:
        fips = STATE_FIPS[code]
        packages.append({"code": code, "fips": fips, "name": code})
        write_json(root / "data" / "states" / code / "state.json", {
            "state_code": code,
            "state_fips": fips,
            "name": code + " State",
            "county_count": 1,
        })
        (root / "data" / "states" / code / "README.md").write_text(
            "# " + code + "\n\nCensus 2024 Gazetteer. NOT PUSHED — staged.\n\nGeography also records 675 places and 586 subdivisions for " + code + ".\n",
            encoding="utf-8",
        )
        common = {"state_geoid": fips, "provenance": "OBSERVED"}
        county_geoid = fips + "001"
        place = {
            **common, "id": "place:" + fips + "00001", "geoid": fips + "00001",
            "parent_geoid": fips, "county_geoid": county_geoid if invalid_place_county and code == "AL" else None,
            "county_assignment": "UNAVAILABLE", "name": "Example Place",
            "lsad": "57", "place_classification": "CENSUS_DESIGNATED_PLACE",
            "incorporation_status": "NOT_INCORPORATED_CDP",
        }
        county = {
            **common, "id": "county:" + county_geoid, "geoid": county_geoid,
            "parent_geoid": fips, "county_geoid": county_geoid, "name": "Example County",
        }
        subdivision_geoid = fips + "00100001"
        subdivision = {
            **common, "id": "subdivision:" + subdivision_geoid, "geoid": subdivision_geoid,
            "parent_geoid": county_geoid, "county_geoid": county_geoid,
            "name": "Example County Subdivision", "funcstat": "A",
            "governmental_status": "ACTIVE_GOVERNMENT",
            "name_type": "OTHER_CENSUS_SUBDIVISION",
            "legal_township_status": "NOT_INDEPENDENTLY_VERIFIED",
        }
        for kind, record in (("counties", county), ("places", place), ("subdivisions", subdivision)):
            write_json(root / "site" / "data" / "national" / fips / f"{kind}.json", {
                "kind": kind, "state_geoid": fips, "as_of": as_of, "count": 1,
                "source": {"vintage": 2026}, "records": [record],
            })
        write_json(root / "site" / "data" / "care" / "beacons-by-state" / f"{code}.json", {
            "schema": "icare.state_beacon_package.v1",
            "state_code": code,
            "state_fips": fips,
            "faith_participation_policy": "VOLUNTARY_ONLY",
            "service_access_policy": "NO_RELIGIOUS_TEST_OR_WORSHIP_REQUIREMENT",
            "count": 1,
            "beacons": [{
                "id": "church-" + code.lower(),
                "category": "church",
                "map_eligible": True,
                "location_precision": "SOURCE_COORDINATES",
            }],
        })
    write_json(root / "site" / "data" / "state-packages" / "index.json", {"packages": packages})
    write_json(root / "site" / "data" / "national" / "manifest.json", {
        "schema_version": "v3-national",
        "status": "AVAILABLE",
        "as_of": as_of,
        "source": source_name,
    })


class StateGeographyReadmeTests(unittest.TestCase):
    def test_all_52_state_readmes_are_generated_and_idempotent(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            create_fixture_root(root)
            first = MODULE.build(root)
            self.assertEqual(first, {"jurisdictions": 52, "readmes_updated": 52, "vintage": 2026})
            georgia = (root / "data" / "states" / "GA" / "README.md").read_text(encoding="utf-8")
            self.assertIn("Census Gazetteer (current vintage: 2026)", georgia)
            self.assertIn("Census places", georgia)
            self.assertIn("Census county subdivisions", georgia)
            self.assertIn("Local congregation directory completeness:** **NOT VERIFIED**", georgia)
            self.assertIn("PARTIAL_NOT_COMPREHENSIVE", georgia)
            self.assertIn("1 records have LSAD codes that identify", georgia)
            self.assertIn("1 records have an", georgia)
            self.assertNotIn("675 places", georgia)
            self.assertNotIn("NOT PUSHED", georgia)
            second = MODULE.build(root)
            self.assertEqual(second["readmes_updated"], 0)

    def test_place_county_is_never_inferred_for_state_readmes(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            create_fixture_root(root, invalid_place_county=True)
            with self.assertRaisesRegex(ValueError, "unsupported place county assignment"):
                MODULE.build(root)


if __name__ == "__main__":
    unittest.main(verbosity=2)
