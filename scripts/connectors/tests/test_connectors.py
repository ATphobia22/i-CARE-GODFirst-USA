"""Offline unit tests. grants_gov/openfema fixtures are trimmed recordings of
live responses captured 2026-12-25 (token stripped); generic CSV/RSS/Atom
fixtures are synthetic format examples (example.gov), not real listings.
Run: python3 -m unittest discover -s scripts/connectors/tests -v
"""
import json
import sys
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
FIXTURES = HERE / "fixtures"

from base import ConnectorError, parse_date  # noqa: E402
from generic import GenericAdapter  # noqa: E402
from grants_gov import GrantsGovAdapter  # noqa: E402
from openfema import OpenFemaAdapter  # noqa: E402
from usaspending import USASpendingAdapter  # noqa: E402
from census_tigerweb import CensusTIGERwebAdapter  # noqa: E402
from run_refresh import build_adapter, connector_config
from run_refresh import refresh  # noqa: E402


def load(name):
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


class TestGrantsGov(unittest.TestCase):
    def test_normalize_recorded_fixture(self):
        records = GrantsGovAdapter().normalize(load("grants_gov_search2.json"))
        self.assertEqual(len(records), 2)
        first = records[0]
        self.assertTrue(first["opportunity_id"].startswith("grants-gov-"))
        self.assertIn("Flood Mitigation Assistance", first["title"])
        self.assertRegex(first["close_date"], r"^\d{4}-\d{2}-\d{2}$")
        self.assertEqual(first["evidence_label"], "OBSERVED")
        self.assertIs(first["eligibility_verified"], False)
        self.assertTrue(first["url"].startswith("https://www.grants.gov/search-results-detail/"))

    def test_missing_hits_is_honest_error(self):
        with self.assertRaises(ConnectorError):
            GrantsGovAdapter().normalize({"data": {}})


class TestOpenFema(unittest.TestCase):
    def test_normalize_recorded_fixture_is_observation_not_opportunity(self):
        records = OpenFemaAdapter().normalize(load("openfema_disaster_declarations.json"))
        self.assertEqual(len(records), 2)
        first = records[0]
        self.assertEqual(first["extra"]["record_type"], "observation")
        self.assertIsNone(first["close_date"])  # never invented
        self.assertRegex(first["open_date"], r"^\d{4}-\d{2}-\d{2}$")
        self.assertEqual(first["jurisdiction_code"], "IN")
        self.assertIs(first["eligibility_verified"], False)


class TestGeneric(unittest.TestCase):
    def test_csv(self):
        adapter = GenericAdapter({"source_id": "ex-csv", "connector_type": "generic_csv",
                                  "feed_url": "https://example.gov/feed.csv", "jurisdiction_code": "IN"})
        records = adapter.normalize((FIXTURES / "generic_feed.csv").read_text())
        self.assertEqual([r["title"] for r in records],
                         ["Example Rural Water Grant", "Example Library Grant"])
        self.assertEqual(records[0]["close_date"], "2027-03-01")
        self.assertIsNone(records[1]["close_date"])

    def test_rss_and_atom(self):
        for name, ctype, title in (("generic_feed.rss", "generic_rss", "Example Broadband Grant"),
                                   ("generic_feed.atom", "generic_rss", "Example Housing Grant")):
            adapter = GenericAdapter({"source_id": "ex-feed", "connector_type": ctype,
                                      "feed_url": "https://example.gov/feed"})
            records = adapter.normalize((FIXTURES / name).read_text())
            self.assertEqual(len(records), 1, name)
            self.assertEqual(records[0]["title"], title)
            self.assertTrue(records[0]["url"].startswith("https://example.gov/"))
            self.assertRegex(records[0]["open_date"], r"^\d{4}-\d{2}-\d{2}$")

    def test_rest_list_path_and_field_map(self):
        adapter = GenericAdapter({
            "source_id": "ex-rest", "connector_type": "generic_rest",
            "feed_url": "https://example.gov/api", "list_path": "data.items",
            "field_map": {"title": "name", "close_date": "due", "url": "link", "opportunity_id": "code"},
        })
        records = adapter.normalize({"data": {"items": [
            {"code": "x1", "name": "Example Grant", "due": "03/15/2027", "link": "https://example.gov/x1"}]}})
        self.assertEqual(records[0]["opportunity_id"], "ex-rest-x1")
        self.assertEqual(records[0]["close_date"], "2027-03-15")

    def test_api_key_config_refused(self):
        with self.assertRaises(ConnectorError):
            GenericAdapter({"source_id": "ex", "connector_type": "generic_rest",
                            "feed_url": "https://example.gov/api", "auth": "api_key"})


class TestEvidenceAndDates(unittest.TestCase):
    def test_write_evidence_snapshot(self):
        adapter = GrantsGovAdapter()
        records = adapter.normalize(load("grants_gov_search2.json"))
        with tempfile.TemporaryDirectory() as tmp:
            evidence = adapter.write_evidence(records, tmp)
            snapshot = json.loads((Path(tmp) / "grants_gov.json").read_text())
            ev_file = json.loads((Path(tmp) / "grants_gov.evidence.json").read_text())
        self.assertEqual(snapshot["record_count"], 2)
        self.assertEqual(snapshot["evidence_label"], "OBSERVED")
        self.assertIs(snapshot["eligibility_verified"], False)
        self.assertIn("T", snapshot["VerifiedAt"])
        self.assertTrue(snapshot["SourceURL"].startswith("https://api.grants.gov/"))
        self.assertEqual(len(evidence), 2)
        self.assertEqual(len(ev_file["evidence"]), 2)
        self.assertTrue(all(e.eligibility_verified is False for e in evidence))

    def test_parse_date_never_invents(self):
        self.assertEqual(parse_date("02/26/2027"), "2027-02-26")
        self.assertEqual(parse_date("2026-12-02T00:00:00.000Z"), "2026-12-02")
        self.assertIsNone(parse_date("not a date"))
        self.assertIsNone(parse_date(None))


class TestRunRefresh(unittest.TestCase):
    def test_dry_run_and_honest_skips_no_network(self):
        registry = {"entries": [
            {"id": "us-fed-grants-gov-search", "params": {"keyword": "flood", "rows": 2}},
            {"id": "needs-key", "connector_type": "generic_rest", "auth": "api_key",
             "feed_url": "https://example.gov/api"},
            {"id": "manual-one", "connector_type": "manual", "auth": "manual"},
            {"id": "listed-only", "url": "https://example.gov/grants"},
            {"id": "generic-no-feed", "connector_type": "generic_rss"},
        ]}
        with tempfile.TemporaryDirectory() as tmp:
            reg = Path(tmp) / "registry.json"
            reg.write_text(json.dumps(registry))
            out = Path(tmp) / "out"
            report = refresh(reg, out, out / "connector-state.json", dry_run=True)
            self.assertFalse(out.exists())  # dry-run writes nothing
        self.assertEqual(report["summary"], {"ran": 1, "skipped": 4, "errors": 0})
        reasons = " ".join(s["reason"] for s in report["skipped"])
        self.assertIn("not-connected", reasons)
        self.assertTrue(report["ran"][0]["dry_run"])
        self.assertEqual(len(report["source_status"]), 5)
        self.assertEqual({item["status"] for item in report["source_status"]}, {"DRY_RUN", "NOT_CONNECTED"})


if __name__ == "__main__":
    unittest.main()

class TestNationalReferenceAdapters(unittest.TestCase):
    def test_usaspending_award_is_observation_not_open_grant(self):
        adapter = USASpendingAdapter()
        rows = adapter.normalize({"results": [{
            "Award ID": "CONT_AWD_123_0000_0000",
            "Recipient Name": "Example County",
            "Award Amount": 125000,
            "Start Date": "2026-01-01",
            "End Date": "2027-01-01",
            "Awarding Agency": "U.S. Department of Agriculture",
            "Award Type": "Grant",
            "Description": "Historical rural development award",
            "Place of Performance State Code": "IN",
            "Place of Performance State Name": "Indiana"
        }]})
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["extra"]["record_type"], "award_observation")
        self.assertEqual(rows[0]["extra"]["recipient"], "Example County")
        self.assertIs(rows[0]["eligibility_verified"], False)
        self.assertEqual(rows[0]["status"], "historical_award")

    def test_usaspending_request_includes_required_award_type_codes(self):
        adapter = USASpendingAdapter()
        with patch("usaspending.http_post_json", return_value={"results": []}) as request:
            adapter.fetch({"start_date": "2026-01-01", "end_date": "2026-12-28", "limit": 20})
        payload = request.call_args.args[1]
        self.assertIn("award_type_codes", payload["filters"])
        self.assertIn("04", payload["filters"]["award_type_codes"])
        # One award-type group only (USAspending 422s on mixed groups);
        # grants group = 02/03/04/05, no loan/insurance/F-codes mixed in.
        self.assertLessEqual(set(payload["filters"]["award_type_codes"]),
                             {"02", "03", "04", "05"})
        self.assertEqual(payload["limit"], 20)

    def test_census_tigerweb_metadata_is_reference_only(self):
        adapter = CensusTIGERwebAdapter()
        rows = adapter.normalize({"mapName":"State_County","currentVersion":11.5,"layers":[
            {"id":0,"name":"States","geometryType":"esriGeometryPolygon"},
            {"id":1,"name":"Counties","geometryType":"esriGeometryPolygon"}
        ]})
        self.assertEqual(rows[0]["extra"]["record_type"], "reference_metadata")
        self.assertEqual(len(rows[0]["extra"]["layers"]), 2)
        self.assertIs(rows[0]["eligibility_verified"], False)

    def test_registry_connector_config_selects_authorized_adapters(self):
        usa = connector_config({"source_id":"us-fed-usaspending","connector":"usaspending","base_url":"https://api.usaspending.gov/api/v2/","auth_type":"none"})
        census = connector_config({"source_id":"us-fed-census-acs-tiger","connector":"census","base_url":"https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/","auth_type":"none"})
        self.assertEqual(type(build_adapter(usa)).__name__, "USASpendingAdapter")
        self.assertEqual(type(build_adapter(census)).__name__, "CensusTIGERwebAdapter")


class TestRefreshResilience(unittest.TestCase):
    """2026-12-28 usa-source-refresh red runs: healthy connectors not-due,
    the one always-due connector erroring must not fail the scheduled run."""

    def test_exit_code_zero_when_only_due_connector_errors(self):
        from run_refresh import exit_code_for_report
        report = {
            "ran": [],
            "skipped": [{"source_id": "healthy", "reason": "not-due: interval 168h"}],
            "errors": [{"source_id": "dead-feed", "error": "HTTP 422"}],
            "load_warnings": [],
        }
        self.assertEqual(exit_code_for_report(report), 0)

    def test_exit_code_zero_when_healthy_and_degraded_mixed(self):
        from run_refresh import exit_code_for_report
        report = {"ran": [{"source_id": "ok"}], "skipped": [],
                  "errors": [{"source_id": "dead", "error": "boom"}],
                  "load_warnings": [{"path": "x.json", "error": "bad json"}]}
        self.assertEqual(exit_code_for_report(report), 0)

    def test_refresh_degraded_health_and_not_due_skip_no_network(self):
        # One due generic connector with an unreachable feed (mocked to fail
        # fast offline) + one not-due healthy connector: report is honest,
        # health=degraded, and main-style exit code stays 0.
        from run_refresh import exit_code_for_report
        from datetime import datetime, timezone
        registry = {"entries": [
            {"id": "dead-feed", "connector_type": "generic_rest",
             "feed_url": "https://example.gov/api", "refresh_hours": 1},
            {"id": "healthy-not-due", "connector_type": "generic_rest",
             "feed_url": "https://example.gov/ok", "refresh_hours": 168},
        ]}
        with tempfile.TemporaryDirectory() as tmp:
            reg = Path(tmp) / "registry.json"
            reg.write_text(json.dumps(registry))
            out = Path(tmp) / "out"
            out.mkdir()
            state = {"healthy-not-due": {
                "last_checked": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
                "status": "ok"}}
            (out / "connector-state.json").write_text(json.dumps(state))
            with patch("generic.http_request", side_effect=ConnectorError("HTTP 422 test")):
                report = refresh(reg, out, out / "connector-state.json")
            saved_state = json.loads((out / "connector-state.json").read_text())
        self.assertEqual(report["summary"], {"ran": 0, "skipped": 1, "errors": 1})
        self.assertEqual(report["health"], "degraded")
        self.assertEqual(exit_code_for_report(report), 0)
        self.assertIn("last_error", saved_state["dead-feed"])
        statuses = {i["source_id"]: i["status"] for i in report["source_status"]}
        self.assertEqual(statuses["dead-feed"], "ERROR")
        self.assertEqual(statuses["healthy-not-due"], "NOT_DUE")

    def test_load_entries_skips_non_manifests_and_warns_on_bad_json(self):
        from run_refresh import load_entries
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "federal").mkdir()
            (root / "agents").mkdir()
            (root / "federal" / "usaspending.json").write_text(json.dumps(
                {"source_id": "us-fed-usaspending", "connector": "usaspending"}))
            (root / "source-ledger.json").write_text(json.dumps(
                {"entries": [{"source_id": "phantom-ledger-entry"}]}))
            (root / "state-funding.json").write_text(json.dumps(
                {"entries": [{"source_id": "phantom-funding-entry"}]}))
            (root / "index.json").write_text(json.dumps({"entries": [{"id": "phantom-index"}]}))
            (root / "agents" / "FEDERAL.json").write_text(json.dumps(
                {"id": "phantom-agent", "sources_owned": ["us-fed-usaspending"]}))
            (root / "federal" / "broken.json").write_text("{not json")
            warnings = []
            entries = load_entries(root, warnings=warnings)
        self.assertEqual([e["source_id"] for e in entries], ["us-fed-usaspending"])
        self.assertEqual(len(warnings), 1)
        self.assertIn("broken.json", warnings[0]["path"])

    def test_empty_registry_is_total_inability(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "source-ledger.json").write_text(json.dumps({"entries": []}))
            with self.assertRaises(ConnectorError):
                refresh(root, root / "out", root / "out" / "connector-state.json")
