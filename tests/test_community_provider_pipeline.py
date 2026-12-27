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

    def test_indiana_caa_directory_parser_extracts_county_scoped_referral(self):
        html = b"""
        <html><body><h3>Posey</h3>
        <a href="https://incaa.memberclicks.net/cape">Community Action Program of Evansville and Vanderburgh County, Inc.</a>
        <br>1113 Main St.<br>Mt. Vernon, IN 47620<br>(812) 838-4839<br>
        <a href="https://www.capeevansville.org">www.capeevansville.org</a>
        <h3>Other</h3><p>Ignore this section.</p></body></html>
        """
        rows = MODULE.read_indiana_caa_directory(html, "2026-12-27")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["county"], "Posey County")
        self.assertEqual(rows[0]["zip"], "47620")
        self.assertEqual(rows[0]["phone"], "(812) 838-4839")
        self.assertEqual(rows[0]["availability_status"], "UNKNOWN")
        self.assertIn("2024-2025", rows[0]["source_as_of"])

    def test_hrsa_site_data_dictionary_field_names_are_mapped(self):
        row = {
            "Site Name": "Family Health Center", "Site Address": "1 Fordham Plz",
            "Site City": "Bronx", "Site State Abbreviation": "NY", "Site Postal Code": "10458-5871",
            "Site Telephone Number": "718-933-2400", "Site Web Address": "https://www.montefiore.org",
            "Geocoding Artifact Address Primary X Coordinate": "-73.89",
            "Geocoding Artifact Address Primary Y Coordinate": "40.86",
            "Complete County Name": "Bronx County", "BPHC Assigned Number": "BPS-H80-015078",
            "Site Status Description": "Active"
        }
        provider = MODULE.make_provider("hrsa-health-centers", "https://data.hrsa.gov/", "health-center", row, "2026-09-02")
        self.assertEqual(provider["zip"], "10458")
        self.assertEqual(provider["state"], "NY")
        self.assertEqual(provider["phone"], "718-933-2400")
        self.assertEqual(provider["lat"], 40.86)
        self.assertEqual(provider["lon"], -73.89)
        self.assertEqual(provider["county"], "Bronx County")

    def test_hud_pha_parser_only_uses_high_precision_source_coordinates(self):
        csv_data = "PARTICIPANT_CODE,FORMAL_PARTICIPANT_NAME,HA_PHN_NUM,STD_ADDR,STD_CITY,STD_ST,STD_ZIP5,CURCNTY_NM,STATE2KX,CURCNTY,LAT,LON,LVL2KX\nIN001,Example Housing Authority,8125550100,100 Main St,Mount Vernon,IN,47620,Posey County,18,129,37.932,-87.895,R\nIN002,ZIP Centroid Housing Authority,8125550101,200 Main St,Evansville,IN,47708,Vanderburgh County,18,163,37.9,-87.5,Z\n"
        rows = MODULE.read_hud_phas(csv_data.encode("utf-8"), "https://data.hud.gov/pha.csv", "2026-10-25")
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["category"], "housing-authority")
        self.assertEqual(rows[0]["county_fips"], "18129")
        self.assertEqual(rows[0]["geocode_precision"], "HUD_ROOFTOP_OR_ZIP4")
        self.assertIsNone(rows[1]["lat"])
        self.assertEqual(rows[1]["geocode_precision"], "ZIP_CENTROID_PENDING")
        self.assertEqual(rows[1]["availability_status"], "UNKNOWN")

    def test_careeronestop_download_discovery_finds_official_xlsx_files(self):
        ajc_page = b'<h1>AJC Data Downloads</h1><a href="/TridionMultimedia/tcm24-51446_XLS_AJC_Data_ACC.xlsx">XLS_AJC_Data_ACC.xlsx</a>'
        wdb_page = b'<h1>Local WDBs Data Downloads</h1><a href="/TridionMultimedia/tcm24-54603_XLS_Local_WDB_ACC.xlsx">XLS_Local_WDB_ACC.xlsx</a>'
        ajc, wdb = MODULE.discover_careeronestop_downloads(ajc_page, wdb_page)
        self.assertEqual(ajc, "https://www.careeronestop.org/TridionMultimedia/tcm24-51446_XLS_AJC_Data_ACC.xlsx")
        self.assertEqual(wdb, "https://www.careeronestop.org/TridionMultimedia/tcm24-54603_XLS_Local_WDB_ACC.xlsx")

    def test_careeronestop_ajc_workbook_schema_and_closed_center_filter(self):
        from openpyxl import Workbook
        workbook = Workbook()
        sheet = workbook.active
        sheet.append(["ID", "Name of Center", "Program Type", "Address1", "Address2", "City", "State", "Zip Code", "Phone", "Email Address", "Web Site URL", "Latitiude", "Longitude", "Center Closure Y/N", "Center Status"])
        sheet.append([44089, "Mount Vernon American Job Center", "Affiliate American Job Center", "123 Main St", "", "Mount Vernon", "IN", "47620", "812-555-0100", "help@example.gov", "https://example.gov", 37.932, -87.895, "N", ""])
        sheet.append([44090, "Closed Employment Office", "Affiliate American Job Center", "10 Closed Rd", "", "Mount Vernon", "IN", "47620", "812-555-0101", "", "", 37.93, -87.89, "Y", ""])
        buffer = io.BytesIO()
        workbook.save(buffer)
        rows = MODULE.read_careeronestop_dataset(buffer.getvalue(), "dol-american-job-centers", "https://www.careeronestop.org/TridionMultimedia/ajc.xlsx", "american-job-center", "2026-09")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["name"], "Mount Vernon American Job Center")
        self.assertEqual(rows[0]["zip"], "47620")
        self.assertEqual(rows[0]["lat"], 37.932)
        self.assertEqual(rows[0]["lon"], -87.895)
        self.assertEqual(rows[0]["phone"], "812-555-0100")
        self.assertEqual(rows[0]["services"][0], "job-search")

    def test_careeronestop_local_wdb_workbook_schema_does_not_infer_statewide_service(self):
        from openpyxl import Workbook
        workbook = Workbook()
        sheet = workbook.active
        sheet.append(["EMAIL_LIST_ID", "ADDRESS_ID", "WDB Name", "Local Executive Director Name", "Address1", "Address2", "City", "State", "Zip Code", "Phone", "Fax", "Local Chair Name"])
        sheet.append([12998, 1, "Central Six AlabamaWorks!", "Executive Director", "50 North Ripley St.", "", "Montgomery", "AL", "36130", "334-242-5154", "", "Chair"])
        buffer = io.BytesIO()
        workbook.save(buffer)
        rows = MODULE.read_careeronestop_dataset(buffer.getvalue(), "dol-local-workforce-boards", "https://www.careeronestop.org/TridionMultimedia/wdb.xlsx", "workforce-board", "2026-09")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["name"], "Central Six AlabamaWorks!")
        self.assertEqual(rows[0]["state"], "AL")
        self.assertEqual(rows[0]["zip"], "36130")
        self.assertEqual(rows[0]["phone"], "334-242-5154")
        self.assertEqual(rows[0]["service_states"], [])

    def test_optional_directory_download_failure_does_not_abort_provider_build(self):
        def unavailable(url, timeout=30):
            raise TimeoutError("upstream directory timed out")
        self.assertEqual(MODULE.download_optional("https://nascsp.org/about/state-contacts/", downloader=unavailable), b"")
        self.assertEqual(MODULE.read_nascsp_state_contacts(b"", "2026-12-27"), [])

    def test_nascsp_state_contacts_build_statewide_referral_records(self):
        index = b'<a href="/state-contacts/indiana/">Indiana</a><a href="/state-contacts/ohio/">Ohio</a><a href="/state-contacts/district-of-columbia/">District of Columbia</a>'
        records = MODULE.read_nascsp_state_contacts(index, "2026-12-27")
        self.assertEqual([row["state"] for row in records], ["DC", "IN", "OH"])
        self.assertEqual(records[1]["service_states"], ["IN"])
        self.assertEqual(records[1]["geocode_precision"], "STATEWIDE_REFERRAL")
        self.assertIsNone(records[1]["phone"])
        self.assertEqual(records[1]["website"], "https://nascsp.org/state-contacts/indiana/")

    def test_state_coverage_counts_source_classes_and_reports_gaps(self):
        coverage, missing = MODULE.summarize_state_coverage([
            {"state": "IN", "category": "library"},
            {"state": "IN", "category": "community-action"},
            {"state": "IN", "category": "community-action-state-office"},
            {"state": "IN", "category": "housing-authority"},
            {"state": "NY", "category": "health-center"},
        ])
        self.assertEqual(coverage["IN"]["providers"], 4)
        self.assertEqual(coverage["IN"]["community_action_sites"], 1)
        self.assertEqual(coverage["IN"]["community_action_state_offices"], 1)
        self.assertEqual(coverage["NY"]["health_centers"], 1)
        self.assertIn("CA", missing)
        self.assertNotIn("IN", missing)

    def test_snapshot_artifacts_are_sharded_by_state_and_include_zip_centroids(self):
        snapshot = {
            "schema": "icare.community_providers.v1", "generated_at": "2026-12-27T00:00:00+00:00",
            "sources": {}, "counts": {"providers": 2}, "coverage_by_state": {"IN": {}},
            "states_without_source_records": [], "zip_centroids": {"47620": {"lat": 37.9, "lon": -87.9, "precision": "CENSUS_ZCTA_CENTROID"}},
            "providers": [
                {"id": "x:1", "state": "IN", "name": "Indiana"},
                {"id": "x:2", "state": "OH", "name": "Ohio"}
            ]
        }
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "site" / "data" / "community"
            output = root / "providers.json.gz"
            manifest_path = root / "providers-manifest.json"
            manifest = MODULE.write_snapshot_artifacts(snapshot, output, manifest_path)
            self.assertEqual(manifest["shard_count"], 2)
            self.assertIn("IN", manifest["provider_shards"])
            self.assertTrue((root / "providers-by-state" / "IN.json.gz").exists())
            self.assertTrue((root / "zip-centroids.json.gz").exists())
            self.assertEqual(manifest["artifact"], "data/community/providers.json.gz")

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
