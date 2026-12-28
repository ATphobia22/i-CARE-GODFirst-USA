"""Connector snapshots preserve their semantic type when consumed by the Grant Matrix."""
import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts" / "national"))
from build_us_grant_matrix import connector_records


def test_historical_awards_and_census_metadata_never_become_grant_opportunities(tmp_path):
    snapshot = {
        "schema": "tristate.connector-snapshot.v1",
        "VerifiedAt": "2026-12-28T00:00:00Z",
        "records": [
            {"opportunity_id": "award-1", "title": "Historic county award", "url": "https://www.usaspending.gov/award/award-1", "extra": {"record_type": "award_observation"}},
            {"opportunity_id": "census-1", "title": "Census TIGERweb geography service", "url": "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer", "extra": {"record_type": "reference_metadata"}},
            {"opportunity_id": "grant-1", "title": "Open funding opportunity", "url": "https://www.grants.gov/search-results-detail/grant-1"}
        ]
    }
    (tmp_path / "sample.json").write_text(json.dumps(snapshot), encoding="utf-8")
    records, used = connector_records(tmp_path, date(2026, 12, 28))
    assert used == ["sample.json"]
    assert len(records) == 1
    assert records[0]["title"] == "Open funding opportunity"
    assert records[0]["layer"] == "connector_opportunity"
