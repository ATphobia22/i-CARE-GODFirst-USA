import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "national" / "build_community_provider_snapshot.py"
SPEC = importlib.util.spec_from_file_location("provider_builder_for_beacons", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)


class NationalCommunityExpansionTests(unittest.TestCase):
    def test_ncap_state_association_parser_extracts_public_organization_contacts_only(self):
        source = """
        STATE ASSOCIATIONS
        ## Alabama:
        Community Action Association of Alabama
        Region IV
        Executive Director
        PO Box 365
        Birmingham, Alabama 35201-0395
        Phone: (205) 227-7688
        E-mail: executive@example.org
        Web: https://www.caaalabama.org
        ## Connecticut
        Connecticut Association for Community Action
        Region I
        Executive Director
        515 Centerpoint Dr., Suite 414
        Middletown, CT 06457
        Phone: (860) 832-9438
        E-mail: director@example.org
        Web: https://www.cafca.org
        ## Tennessee:
        Tennessee Association of Community Action
        Region IV
        Executive Director
        PO Box 51650
        Knoxville, Tennessee 37950-1650
        E-mail: director@example.org
        Web: http://www.tncommunityaction.org
        """
        records = MODULE.parse_ncap_state_association_text(source, "2026-12-27")
        by_state = {record["state"]: record for record in records}
        self.assertEqual(set(by_state), {"AL", "CT", "TN"})
        self.assertEqual(by_state["AL"]["name"], "Community Action Association of Alabama")
        self.assertEqual(by_state["AL"]["phone"], "(205) 227-7688")
        self.assertEqual(by_state["CT"]["website"], "https://www.cafca.org")
        self.assertIsNone(by_state["TN"]["website"])
        self.assertTrue(all(record["category"] == "community-action-state-association" for record in records))
        self.assertTrue(all(record["availability_status"] == "UNKNOWN" for record in records))
        self.assertTrue(all(record["eligibility_status"] == "NOT_ASSESSED" for record in records))
        self.assertTrue(all("executive@example.org" not in json.dumps(record) for record in records))
        self.assertTrue(all("Executive Director" not in json.dumps(record) for record in records))

    def test_ncap_parser_does_not_publish_duplicate_or_unknown_state_headings(self):
        source = """
        ## Alabama:
        Community Action Association of Alabama
        Phone: 205-227-7688
        Web: https://www.caaalabama.org
        ## Atlantis:
        Imaginary Community Action Association
        Phone: 555-555-5555
        Web: https://example.org
        ## Alabama:
        Community Action Association Duplicate
        Phone: 205-000-0000
        Web: https://example.org
        """
        records = MODULE.parse_ncap_state_association_text(source, "2026-12-27")
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["name"], "Community Action Association of Alabama")

    def test_faith_beacon_index_aggregates_all_state_packages_without_inventing_site_coordinates(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            package = root / "site" / "data" / "state-packages" / "IN"
            package.mkdir(parents=True)
            (package / "sources.json").write_text(json.dumps({
                "schema": "icare.state_package.sources.v1",
                "state_code": "IN",
                "sources": [
                    {"id": "church-in-1", "name": "Point Township Church", "category": "church",
                     "url": "https://church.example.org", "verification_level": "human_verified"},
                    {"id": "faith-in-1", "name": "Interfaith Council", "category": "faith_community",
                     "url": "https://faith.example.org", "verification_level": "connected"},
                    {"id": "grant-in-1", "name": "Grant Portal", "category": "grants_spoc",
                     "url": "https://grants.example.gov", "verification_level": "human_verified"},
                    {"id": "bad-in-1", "name": "Bad URL", "category": "church",
                     "url": "javascript:alert(1)", "verification_level": "listed"}
                ]
            }), encoding="utf-8")
            care = root / "site" / "data" / "care"
            care.mkdir(parents=True)
            (care / "positive-beacons.json").write_text(json.dumps({
                "schema": "icare.care.positive-beacons/v1",
                "items": [
                    {"name": "Point Township Church", "state": "IN", "category": "church",
                     "url": "https://church.example.org", "pillar": "grace",
                     "verification": "human_verified", "source": "official source"},
                    {"name": "Second Harvest", "state": "LA", "category": "food_bank",
                     "url": "https://food.example.org", "pillar": "love",
                     "verification": "human_verified", "source": "official source"}
                ]
            }), encoding="utf-8")
            result = MODULE.build_faith_beacon_index(root)
        self.assertEqual(result["counts"]["items"], 3)
        self.assertEqual(result["counts"]["church"], 1)
        self.assertEqual(result["counts"]["faith_community"], 1)
        self.assertEqual(result["counts"]["food_bank"], 1)
        church = next(item for item in result["items"] if item["id"] == "church-in-1")
        self.assertEqual(church["state"], "IN")
        self.assertEqual(church["verification_level"], "human_verified")
        self.assertEqual(church["partner_state"], "NOT_PARTNERED")
        self.assertIsNone(church["lat"])
        self.assertIsNone(church["lon"])
        self.assertFalse(church["map_eligible"])
        self.assertEqual(church["location_precision"], "STATE_CENTROID_ONLY")
        self.assertEqual(result["map_location_policy"], "SOURCE_COORDINATES_WITH_PUBLIC_STREET_ADDRESS_ONLY; OTHERWISE_STATE_CENTROID_SUMMARY")


    def test_faith_beacon_index_publishes_source_address_and_coordinates_as_nonconfirmed_site_pin(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            package = root / "site" / "data" / "state-packages" / "IN"
            package.mkdir(parents=True)
            (package / "sources.json").write_text(json.dumps({
                "state_code": "IN",
                "sources": [{
                    "id": "church-in-exact", "name": "Community Church", "category": "church",
                    "url": "https://church.example.org", "source_url": "https://church.example.org/locations",
                    "address": "100 Main Street", "city": "Mount Vernon", "zip": "47620",
                    "phone": "812-555-0100", "lat": "37.932", "lon": "-87.895",
                    "service_counties": ["Gibson County", "Posey County", "Vanderburgh County"],
                    "service_localities": ["Mount Vernon"],
                    "service_subdivisions": ["Point Township"],
                    "service_area_scope": "COUNTY_LIST",
                    "verification_level": "human_verified"
                }]
            }), encoding="utf-8")
            care = root / "site" / "data" / "care"
            care.mkdir(parents=True)
            (care / "positive-beacons.json").write_text('{"items":[]}', encoding="utf-8")
            result = MODULE.build_faith_beacon_index(root)
        item = result["items"][0]
        self.assertTrue(item["map_eligible"])
        self.assertEqual(item["location_precision"], "SOURCE_COORDINATES")
        self.assertEqual(item["location_verification_status"], "SOURCE_ADDRESS_AND_COORDINATES_NOT_INDEPENDENTLY_CONFIRMED")
        self.assertEqual(item["address"], "100 Main Street")
        self.assertEqual(item["zip"], "47620")
        self.assertEqual(item["city"], "Mount Vernon")
        self.assertEqual(item["service_counties"], ["Gibson County", "Posey County", "Vanderburgh County"])
        self.assertEqual(item["service_localities"], ["Mount Vernon"])
        self.assertEqual(item["service_subdivisions"], ["Point Township"])
        self.assertEqual(item["service_area_scope"], "COUNTY_LIST")
        self.assertAlmostEqual(item["lat"], 37.932)
        self.assertAlmostEqual(item["lon"], -87.895)
        self.assertEqual(item["availability_status"], "UNKNOWN")
        self.assertEqual(item["eligibility_status"], "NOT_ASSESSED")
        self.assertEqual(item["partner_state"], "NOT_PARTNERED")
        self.assertEqual(item["faith_participation_policy"], "VOLUNTARY_ONLY")
        self.assertEqual(result["counts"]["map_eligible"], 1)

    def test_faith_beacon_index_never_maps_po_boxes_or_coordinate_only_records(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            package = root / "site" / "data" / "state-packages" / "IN"
            package.mkdir(parents=True)
            (package / "sources.json").write_text(json.dumps({
                "state_code": "IN",
                "sources": [
                    {"id": "po-box", "name": "Church PO Box", "category": "church",
                     "url": "https://church.example.org", "address": "P.O. Box 42",
                     "lat": "37.932", "lon": "-87.895"},
                    {"id": "coordinate-only", "name": "No Street Address", "category": "church",
                     "url": "https://church2.example.org", "lat": "37.932", "lon": "-87.895"}
                ]
            }), encoding="utf-8")
            care = root / "site" / "data" / "care"
            care.mkdir(parents=True)
            (care / "positive-beacons.json").write_text('{"items":[]}', encoding="utf-8")
            result = MODULE.build_faith_beacon_index(root)
        self.assertEqual(result["counts"]["map_eligible"], 0)
        self.assertTrue(all(not item["map_eligible"] and item["lat"] is None and item["lon"] is None for item in result["items"]))

    def test_faith_beacon_index_rejects_records_without_valid_state_or_https_source(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            package = root / "site" / "data" / "state-packages" / "IN"
            package.mkdir(parents=True)
            (package / "sources.json").write_text(json.dumps({
                "state_code": "ZZ",
                "sources": [
                    {"id": "no-state", "name": "No state", "category": "church",
                     "url": "https://church.example.org", "verification_level": "listed"},
                    {"id": "http-only", "name": "HTTP church", "category": "church",
                     "url": "http://church.example.org", "verification_level": "listed"}
                ]
            }), encoding="utf-8")
            care = root / "site" / "data" / "care"
            care.mkdir(parents=True)
            (care / "positive-beacons.json").write_text('{"items":[]}', encoding="utf-8")
            result = MODULE.build_faith_beacon_index(root)
        self.assertEqual(result["counts"]["items"], 0)


if __name__ == "__main__":
    unittest.main()
