import importlib.util
import io
import json
import unittest
import tempfile
import zipfile
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "national" / "build_community_provider_snapshot.py"
SPEC = importlib.util.spec_from_file_location("provider_builder", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)

class ProviderBuilderTests(unittest.TestCase):
    def test_header_normalization_ignores_blank_and_punctuation_only_columns(self):
        result = MODULE.normalized_headers(["LIBNAME", "", "  ", "---", "ZIP"])
        self.assertEqual(result, {"LIBNAME": "LIBNAME", "ZIP": "ZIP"})

    def test_indiana_caa_directory_uses_state_zip_not_five_digit_street_number(self):
        html = b"""
        <html><body>
        <h3>Hamilton</h3><div class="et_pb_toggle_content">
          <p><strong>Good Samaritan Network of Hamilton County</strong><br>
          <a href="https://www.incap.org/area-iv">Area IV Agency on Aging and Community Action Programs</a><br>
          12933 Parkside Drive<br>Fishers, IN 46038<br>(317) 842-2603<br>
          Fax: (317) 842-4766<br>M-F 9:00a-4:30p<br>
          <a href="https://www.gsnlive.org/">www.gsnlive.org</a></p>
        </div>
        </body></html>
        """
        rows = MODULE.read_indiana_caa_directory(html, "2026-12-27")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["county"], "Hamilton County")
        self.assertEqual(rows[0]["zip"], "46038")
        self.assertEqual(rows[0]["city"], "Fishers")
        self.assertIn("12933 Parkside Drive", rows[0]["address"])
        self.assertNotEqual(rows[0]["zip"], "12933")
        self.assertEqual(rows[0]["phone"], "(317) 842-2603")

    def test_indiana_caa_directory_preserves_multiple_offices_in_one_county(self):
        html = b"""
        <h3>Posey</h3><div class="et_pb_toggle_content">
          <p><a href="https://incaa.memberclicks.net/community-action-program-of-evansville-and-vanderburgh-county">Community Action Program of Evansville and Vanderburgh County, Inc.</a><br>
          1113 Main St.<br>Mt. Vernon, IN 47620<br>(812) 838-4839</p>
          <p><a href="https://incaa.memberclicks.net/pace-community-action-program">Pace Community Action Agency</a><br>
          22 Main Street<br>Poseyville, IN 47633<br>(812) 555-0123</p>
        </div>
        """
        rows = MODULE.read_indiana_caa_directory(html, "2026-12-27")
        self.assertEqual(len(rows), 2)
        self.assertEqual({row["zip"] for row in rows}, {"47620", "47633"})
        self.assertEqual({row["county"] for row in rows}, {"Posey County"})
        self.assertEqual(len({row["id"] for row in rows}), 2)

    def test_indiana_county_heading_matching_is_case_insensitive(self):
        html = b"""
        <h3>Laporte</h3><div class="et_pb_toggle_content">
          <p><a href="https://incaa.memberclicks.net/north-central-community-action-agencies">North Central Community Action Agencies, Inc.</a><br>
          301 E. 8th Street, Suite 107<br>Michigan City, IN 46360<br>(219) 872-1201</p>
        </div>
        """
        rows = MODULE.read_indiana_caa_directory(html, "2026-12-27")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["county"], "LaPorte County")
        self.assertEqual(rows[0]["zip"], "46360")

    def test_indiana_caa_directory_does_not_promote_five_digit_street_number_to_zip(self):
        html = b"""
        <h3>Hamilton</h3><div class="et_pb_toggle_content">
          <p><a href="https://www.incap.org/area-iv">Area IV Agency</a><br>
          12933 Parkside Drive<br>Fishers, IN<br>(317) 842-2603</p>
        </div>
        """
        rows = MODULE.read_indiana_caa_directory(html, "2026-12-27")
        self.assertEqual(len(rows), 1)
        self.assertIsNone(rows[0]["zip"])
        self.assertIn("12933 Parkside Drive", rows[0]["address"])


    def test_normalizes_imls_outlet_row_and_stable_id(self):
        row = {"LIBNAME": "Posey County Public Library", "ADDRESS": "100 Main St", "CITY": "Mount Vernon",
               "STABR": "IN", "ZIP": "47620", "PHONE": "8125550100", "LATITUDE": "37.932",
               "LONGITUD": "-87.895", "FSCSKEY": "IN0001", "FSCS_SEQ": "001", "STATSTRU": "00"}
        first = MODULE.make_provider("imls-pls-fy2024", "https://www.imls.gov/", "library", row, "FY2024")
        second = MODULE.make_provider("imls-pls-fy2024", "https://www.imls.gov/", "library", row, "FY2024")
        self.assertIsNotNone(first)
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(first["zip"], "47620")
        self.assertEqual(first["geocode_precision"], "SOURCE_COORDINATES")
        self.assertEqual(first["availability_status"], "UNKNOWN")

    def test_normalizes_full_state_names_to_postal_codes(self):
        row = {"LIBNAME": "Example Library", "STATE": "Indiana", "ZIP": "47620"}
        provider = MODULE.make_provider("imls-pls-fy2024", "https://www.imls.gov/", "library", row, "FY2024")
        self.assertEqual(provider["state"], "IN")

    def test_does_not_publish_temporarily_closed_library(self):
        row = {"LIBNAME": "Closed Library", "STABR": "IN", "ZIP": "47620", "STATSTRU": "23"}
        self.assertIsNone(MODULE.make_provider("imls-pls-fy2024", "https://www.imls.gov/", "library", row, "FY2024"))

    def test_reads_census_zcta_centroid_file(self):
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w") as archive:
            archive.writestr("2026_Gaz_zcta_national.txt", "GEOID|ALAND|AWATER|ALAND_SQMI|AWATER_SQMI|INTPTLAT|INTPTLONG\n47620|1|0|1|0|37.932|-87.895\n")
        result = MODULE.read_zcta_centroids(output.getvalue())
        self.assertEqual(result["47620"]["precision"], "CENSUS_ZCTA_CENTROID")
        self.assertAlmostEqual(result["47620"]["lat"], 37.932)

    def test_imls_outlet_sequence_produces_unique_branch_ids(self):
        base = {"LIBNAME": "County Library", "ADDRESS": "1 Main", "STABR": "IN", "ZIP": "47620", "FSCSKEY": "IN0001"}
        first = MODULE.make_provider("imls-pls-fy2024", "https://www.imls.gov/", "library", {**base, "FSCS_SEQ": "001"}, "FY2024")
        second = MODULE.make_provider("imls-pls-fy2024", "https://www.imls.gov/", "library", {**base, "FSCS_SEQ": "002"}, "FY2024")
        self.assertNotEqual(first["id"], second["id"])

    def test_zcta_county_crosswalk_uses_largest_land_overlap_and_fips_state(self):
        data = "GEOID_ZCTA5_20|GEOID_COUNTY_20|NAMELSAD_COUNTY_20|AREALAND_PART\n47620|18129|Posey County|100\n47620|18163|Warrick County|250\n"
        result = MODULE.read_zcta_county_crosswalk(data.encode("utf-8"))
        self.assertEqual(result["47620"]["state"], "IN")
        self.assertEqual(result["47620"]["county_fips"], "18163")
        self.assertEqual(result["47620"]["county"], "Warrick County")

    def test_rejects_invalid_coordinate_and_zip(self):
        row = {"LIBNAME": "Example Library", "STABR": "IN", "ZIP": "12", "LATITUDE": "999", "LONGITUD": "-87"}
        provider = MODULE.make_provider("imls-pls-fy2024", "https://www.imls.gov/", "library", row, "FY2024")
        self.assertIsNotNone(provider)
        self.assertIsNone(provider["lat"])
        self.assertIsNone(provider["lon"])
        self.assertIsNone(provider["zip"])

    def test_provider_snapshot_policy_never_claims_live_availability(self):
        self.assertIn("UNKNOWN", MODULE.make_provider("x", "https://example.gov/", "library",
            {"LIBNAME": "Test", "ZIP": "47620"}, "FY2024")["availability_status"])

if __name__ == "__main__":
    unittest.main()
