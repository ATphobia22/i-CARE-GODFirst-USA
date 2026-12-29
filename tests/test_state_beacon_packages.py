import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "national" / "build_faith_beacon_index.py"
sys.path.insert(0, str(SCRIPT.parent))
SPEC = importlib.util.spec_from_file_location("faith_beacon_package_builder", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)


class StateBeaconPackageTests(unittest.TestCase):
    def test_builds_a_deterministic_package_for_every_indexed_jurisdiction(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            packages = root / "site" / "data" / "state-packages"
            for code, fips, name in (("IN", "18", "Indiana"), ("OH", "39", "Ohio"), ("DC", "11", "District of Columbia")):
                state_dir = packages / code
                state_dir.mkdir(parents=True)
                (state_dir / "sources.json").write_text(json.dumps({
                    "schema": "icare.state_package.sources.v1",
                    "state_code": code,
                    "state_fips": fips,
                    "as_of": "2026-12-28",
                    "sources": [{
                        "id": "beacon-" + code.lower() + "-community",
                        "name": name + " Community Center",
                        "category": "community_center",
                        "url": "https://example.org/" + code.lower(),
                        "verification_level": "listed"
                    }] if code == "IN" else []
                }), encoding="utf-8")
            (packages / "index.json").write_text(json.dumps({
                "schema": "icare.state_packages.index.v1",
                "as_of": "2026-12-28",
                "packages": [
                    {"code": "IN", "fips": "18", "name": "Indiana"},
                    {"code": "OH", "fips": "39", "name": "Ohio"},
                    {"code": "DC", "fips": "11", "name": "District of Columbia"}
                ]
            }), encoding="utf-8")
            index = MODULE.build_faith_beacon_index(root)
            result = MODULE.write_state_beacon_packages(root, index)

            self.assertEqual(result["jurisdiction_count"], 7)
            self.assertEqual(result["beacon_count"], 1)
            indiana = json.loads((root / "site/data/care/beacons-by-state/IN.json").read_text(encoding="utf-8"))
            ohio = json.loads((root / "site/data/care/beacons-by-state/OH.json").read_text(encoding="utf-8"))
            self.assertEqual(indiana["state_code"], "IN")
            self.assertEqual(indiana["status"], "OBSERVED")
            self.assertEqual(len(indiana["beacons"]), 1)
            self.assertEqual(ohio["status"], "NO_REGISTERED_BEACONS")
            self.assertEqual(ohio["beacons"], [])
            manifest = json.loads((root / "site/data/care/beacons-by-state/index.json").read_text(encoding="utf-8"))
            self.assertEqual([item["code"] for item in manifest["jurisdictions"]], ["AS", "DC", "GU", "IN", "MP", "OH", "VI"])
            self.assertEqual(manifest["jurisdictions"][0]["status"], "NO_REGISTERED_BEACONS")
            for code in ("AS", "GU", "MP", "VI"):
                package = json.loads((root / "site/data/care/beacons-by-state" / f"{code}.json").read_text(encoding="utf-8"))
                self.assertEqual(package["status"], "NO_REGISTERED_BEACONS")
                self.assertEqual(package["beacons"], [])

    def test_rejects_duplicate_or_invalid_jurisdiction_index_entries(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            packages = root / "site" / "data" / "state-packages"
            packages.mkdir(parents=True)
            (packages / "index.json").write_text(json.dumps({
                "schema": "icare.state_packages.index.v1",
                "packages": [
                    {"code": "IN", "fips": "18", "name": "Indiana"},
                    {"code": "IN", "fips": "18", "name": "Indiana"}
                ]
            }), encoding="utf-8")
            with self.assertRaises(ValueError):
                MODULE.write_state_beacon_packages(root, {"items": [], "schema": "icare.faith_beacons.v1"})


if __name__ == "__main__":
    unittest.main()
