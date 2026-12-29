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

    def test_acf_csbg_contact_import_covers_states_dc_and_territories_with_public_program_contacts(self):
        html = b"""
        <h3>Indiana</h3><table><tr><th>State CSBG Official</th><th>State CSBG Program Contact</th></tr>
        <tr><td>Director<br>Indiana Housing Authority<br>30 S. Meridian Street<br>Indianapolis, IN 46204<br>Phone: 317-232-2447</td>
        <td>Community Programs Manager<br>Indiana Housing Authority<br>30 S. Meridian Street, Suite 900<br>Indianapolis, IN 46204<br>Phone: 317-234-7143<br>Email: csbg@ihcda.in.gov<br>Web: <a href="https://www.in.gov/ihcda/">IHCDA</a></td></tr></table>
        <h3>District Of Columbia</h3><table><tr><td>Official<br>DC DHS<br>64 New York Avenue<br>Washington, DC 20002<br>Phone: 202-671-4200</td>
        <td>CSBG Program Manager<br>DC Department of Human Services<br>64 New York Avenue NE<br>Washington, DC 20002<br>Phone: 202-671-4339<br>Email: csbg@dc.gov<br>Web: <a href="https://dhs.dc.gov/">DHS</a></td></tr></table>
        <h3>Puerto Rico</h3><table><tr><td>Official<br>ODSEC<br>San Juan, PR 00920<br>Phone: 787-977-7060</td>
        <td>Program Director<br>ODSEC<br>1208 Roosevelt Ave.<br>San Juan, PR 00920<br>Phone: 787-977-7060<br>Email: csbg@odsec.pr.gov<br>Web: <a href="https://www.odsec.pr.gov/">ODSEC</a></td></tr></table>
        <h3>American Samoa</h3><table><tr><td>Official<br>Department<br>Pago Pago, AS 96799</td>
        <td>CSBG Program Contact<br>Department of Human Services<br>Pago Pago, AS 96799<br>Phone: 684-633-4116<br>Web: <a href="https://www.americansamoa.gov/">American Samoa</a></td></tr></table>
        <h3>Commonwealth of the Northern Mariana Islands</h3><table><tr><td>Official<br>Department<br>Saipan, MP 96950</td>
        <td>CSBG Program Contact<br>Department of Community and Cultural Affairs<br>Saipan, MP 96950<br>Phone: 670-664-2570<br>Web: <a href="https://dcca.gov.mp/">DCCA</a></td></tr></table>
        <h3>Virgin Islands</h3><table><tr><td>Official<br>Department<br>Charlotte Amalie, VI 00802</td>
        <td>CSBG Program Contact<br>Department of Human Services<br>Charlotte Amalie, VI 00802<br>Phone: 340-774-0930<br>Web: <a href="https://dhs.gov.vi/">DHS</a></td></tr></table>
        """
        rows = MODULE.read_acf_csbg_contacts(html, "2026-12-26")
        by_state = {row["state"]: row for row in rows}
        self.assertEqual(set(by_state), {"IN", "DC", "PR", "AS", "MP", "VI"})
        self.assertEqual(by_state["IN"]["phone"], "317-234-7143")
        self.assertEqual(by_state["IN"]["email"], "csbg@ihcda.in.gov")
        self.assertEqual(by_state["IN"]["zip"], "46204")
        self.assertEqual(by_state["IN"]["service_states"], ["IN"])
        self.assertEqual(by_state["PR"]["zip"], "00920")
        self.assertEqual(by_state["AS"]["zip"], "96799")
        self.assertEqual(by_state["MP"]["zip"], "96950")
        self.assertEqual(by_state["VI"]["zip"], "00802")
        self.assertTrue(all(row["availability_status"] == "UNKNOWN" for row in rows))
        self.assertTrue(all(row["category"] == "community-action-state-office" for row in rows))

    def test_acf_csbg_import_uses_official_contact_when_program_contact_has_no_phone_or_email(self):
        html = b"""
        <h3>Alabama</h3><table><tr><td>Official<br>ADECA<br>401 Adams Avenue<br>Montgomery, AL 36103<br>Phone: 334-242-8672</td>
        <td>Program contact<br>ADECA<br>401 Adams Avenue<br>Montgomery, AL 36103<br>Web: <a href="https://adeca.alabama.gov/">ADECA</a></td></tr></table>
        """
        rows = MODULE.read_acf_csbg_contacts(html, "2026-12-26")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["phone"], "334-242-8672")
        self.assertEqual(rows[0]["state"], "AL")

    def test_service_coverage_counts_territories_when_authoritative_source_records_exist(self):
        providers = [{"state": code, "category": "community-action-state-office"} for code in ["IN", "DC", "PR", "AS", "GU", "MP", "VI"]]
        coverage, missing = MODULE.summarize_state_coverage(providers)
        self.assertEqual(set(coverage), {"IN", "DC", "PR", "AS", "GU", "MP", "VI"})
        self.assertEqual(missing, sorted(code for code in MODULE.STATE_FIPS_TO_CODE.values() if code not in coverage))


    def test_acf_csbg_checked_in_snapshot_has_all_56_authoritative_jurisdictions(self):
        artifact = Path(__file__).resolve().parents[1] / "data" / "community" / "acf-csbg-state-territory-contacts.json"
        records = MODULE.read_acf_csbg_contacts(artifact.read_bytes(), "2026-12-27")
        by_state = {row["state"]: row for row in records}
        self.assertEqual(len(records), 56)
        self.assertTrue({"AL", "AK", "CA", "DC", "PR", "AS", "GU", "MP", "VI"}.issubset(by_state))
        self.assertEqual(by_state["IN"]["source_id"], "acf-csbg-state-territory-contacts")
        self.assertEqual(by_state["PR"]["service_states"], ["PR"])
        self.assertTrue(all(row["availability_status"] == "UNKNOWN" for row in records))
        self.assertTrue(all(row["eligibility_status"] == "NOT_ASSESSED" for row in records))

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
        self.assertEqual(first["partner_state"], "NOT_PARTNERED")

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

    def test_zcta_county_crosswalk_retains_all_candidates_and_land_overlap_shares(self):
        data = "GEOID_ZCTA5_20|GEOID_COUNTY_20|NAMELSAD_COUNTY_20|AREALAND_PART\n47620|18129|Posey County|100\n47620|18163|Warrick County|250\n"
        result = MODULE.read_zcta_county_crosswalk(data.encode("utf-8"))
        self.assertEqual(result["47620"]["state"], "IN")
        self.assertEqual(result["47620"]["county_fips"], "18163")
        self.assertEqual(result["47620"]["county"], "Warrick County")
        self.assertEqual(result["47620"]["county_assignment"], "LARGEST_LAND_OVERLAP_APPROXIMATION")
        candidates = result["47620"]["county_candidates"]
        self.assertEqual([row["county"] for row in candidates], ["Warrick County", "Posey County"])
        self.assertEqual([row["county_fips"] for row in candidates], ["18163", "18129"])
        self.assertEqual(candidates[0]["land_overlap_ratio"], 0.714286)
        self.assertEqual(candidates[1]["land_overlap_ratio"], 0.285714)

    def test_rejects_invalid_coordinate_and_zip(self):
        row = {"LIBNAME": "Example Library", "STABR": "IN", "ZIP": "12", "LATITUDE": "999", "LONGITUD": "-87"}
        provider = MODULE.make_provider("imls-pls-fy2024", "https://www.imls.gov/", "library", row, "FY2024")
        self.assertIsNotNone(provider)
        self.assertIsNone(provider["lat"])
        self.assertIsNone(provider["lon"])
        self.assertIsNone(provider["zip"])


    def test_ncap_locator_normalizes_public_contact_and_never_claims_service_availability(self):
        raw = [{
            "id": 86320, "store": "Community Action Program of Evansville &#038; Vanderburgh Co., Inc. (CAPE)",
            "address": "401 S.E. 6th Street", "address2": "Suite 001", "city": "Evansville",
            "state": "IN", "zip": "47713-1234", "phone": "(812) 492-3952",
            "email": "info@capeevansville.org", "url": "http://capeevansville.org/",
            "permalink": "https://communityactionpartnership.com/stores/cape/",
            "lat": "37.9682", "lng": "-87.566729",
        }]
        rows = MODULE.read_ncap_locator_records(raw, "2026-12-27T12:00:00+00:00")
        self.assertEqual(len(rows), 1)
        item = rows[0]
        self.assertEqual(item["id"], "ncap-caa:86320")
        self.assertIn("&", item["name"])
        self.assertEqual(item["address"], "401 S.E. 6th Street, Suite 001")
        self.assertEqual(item["zip"], "47713")
        self.assertAlmostEqual(item["lat"], 37.9682)
        self.assertEqual(item["source_id"], "ncap-find-a-cap")
        self.assertEqual(item["services"], ["community-action-network-referral"])
        self.assertEqual(item["availability_status"], "UNKNOWN")
        self.assertEqual(item["eligibility_status"], "NOT_ASSESSED")
        self.assertEqual(item["contact_status"], "NOT_INDEPENDENTLY_CONFIRMED")
        self.assertEqual(item["service_counties"], [])
        self.assertEqual(item["service_states"], [])

    def test_ncap_locator_discards_records_without_trusted_state_or_coordinates(self):
        raw = [
            {"id": 1, "store": "No Coordinates", "state": "IN", "lat": "", "lng": "-87.5"},
            {"id": 2, "store": "Unknown State", "state": "XX", "lat": "37.9", "lng": "-87.5"},
        ]
        self.assertEqual(MODULE.read_ncap_locator_records(raw, "2026-12-27"), [])

    def test_ncap_locator_fetch_deduplicates_grid_results_and_reports_completeness(self):
        raw = [
            {"id": 101, "store": "Agency One", "address": "1 Main St", "city": "Evansville",
             "state": "IN", "zip": "47701", "lat": "37.97", "lng": "-87.57",
             "permalink": "https://communityactionpartnership.com/stores/agency-one/"},
            {"id": 102, "store": "Agency Two", "address": "2 Main St", "city": "Henderson",
             "state": "KY", "zip": "42420", "lat": "37.84", "lng": "-87.59",
             "permalink": "https://communityactionpartnership.com/stores/agency-two/"},
        ]
        calls = []
        def fake_http_get(url):
            calls.append(url)
            if "wp-json/wp/v2/wpsl_stores" in url:
                return 200, {"X-WP-Total": "2"}, b"[]"
            return 200, {}, json.dumps(raw).encode("utf-8")
        records, metadata = MODULE.fetch_ncap_locator_records("2026-12-27T12:00:00+00:00", fake_http_get, sleep=lambda _: None)
        self.assertEqual(len(records), 2)
        self.assertEqual(metadata["status"], "OBSERVED")
        self.assertEqual(metadata["source_total"], 2)
        self.assertEqual(metadata["coverage_ratio"], 1.0)
        self.assertEqual(metadata["query_points"], len(MODULE.NCAP_LOCATOR_GRID))
        self.assertGreater(len(calls), 40)

    def test_ncap_locator_partial_coverage_is_explicit_not_misreported_as_complete(self):
        raw = [{"id": 101, "store": "Agency One", "state": "IN", "lat": "37.97", "lng": "-87.57"}]
        def fake_http_get(url):
            if "wp-json/wp/v2/wpsl_stores" in url:
                return 200, {"X-WP-Total": "2"}, b"[]"
            return 200, {}, json.dumps(raw).encode("utf-8")
        records, metadata = MODULE.fetch_ncap_locator_records("2026-12-27T12:00:00+00:00", fake_http_get)
        self.assertEqual(len(records), 1)
        self.assertEqual(metadata["status"], "PARTIAL")
        self.assertEqual(metadata["coverage_ratio"], 0.5)

    def test_provider_snapshot_policy_never_claims_live_availability(self):
        self.assertIn("UNKNOWN", MODULE.make_provider("x", "https://example.gov/", "library",
            {"LIBNAME": "Test", "ZIP": "47620"}, "FY2024")["availability_status"])

if __name__ == "__main__":
    unittest.main()
