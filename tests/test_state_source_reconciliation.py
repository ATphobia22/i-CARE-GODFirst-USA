from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "national"))

from collections import Counter

from reconcile_state_sources import merge_source_records, summarize_verification


def test_published_mirror_records_are_recovered_without_overwriting_current_fields():
    canonical = {
        "sources": [
            {"id": "source-a", "name": "Current name", "url": "https://current.example", "verification_level": "human_verified"},
            {"id": "source-b", "name": "Canonical only", "verification_level": "listed"},
        ]
    }
    mirror = {
        "sources": [
            {"id": "source-a", "name": "Older name", "url": "https://older.example", "notes": "retained context", "verification_level": "listed"},
            {"id": "source-c", "name": "Recovered community Beacon", "verification_level": "human_verified"},
        ]
    }
    delta = {
        "entries": [
            {"id": "source-c", "name": "Duplicate delta", "verification_level": "listed"},
            {"id": "source-d", "name": "New public-safety directory", "verification_level": "listed"},
        ]
    }

    merged, audit = merge_source_records(canonical, mirror, delta)

    rows = {row["id"]: row for row in merged}
    assert set(rows) == {"source-a", "source-b", "source-c", "source-d"}
    assert len(merged) == 4
    assert rows["source-a"]["name"] == "Current name"
    assert rows["source-a"]["url"] == "https://current.example"
    assert rows["source-a"]["notes"] == "retained context"
    assert rows["source-c"]["name"] == "Recovered community Beacon"
    assert rows["source-d"]["name"] == "New public-safety directory"
    assert audit["mirror_recovered_ids"] == ["source-c"]
    assert audit["delta_appended_ids"] == ["source-d"]
    assert audit["duplicate_ids"] == ["source-c"]


def test_verification_summary_is_derived_from_merged_rows_only():
    rows = [
        {"id": "a", "verification_level": "human_verified"},
        {"id": "b", "verification_level": "human_verified"},
        {"id": "c", "verification_level": "connected"},
        {"id": "d", "verification_level": "listed"},
    ]

    assert summarize_verification(rows) == {
        "connected": 1,
        "human_verified": 2,
        "listed": 1,
    }

def test_all_52_jurisdictions_have_reconciled_source_metadata_and_audit():
    import json
    from collections import Counter
    from pathlib import Path

    root = Path(__file__).resolve().parents[1]
    index = json.loads((root / "site/data/state-packages/index.json").read_text(encoding="utf-8"))
    assert len(index["packages"]) == 52
    for package in index["packages"]:
        code = package["code"]
        state_dir = root / "data/states" / code
        state = json.loads((state_dir / "state.json").read_text(encoding="utf-8"))
        sources = json.loads((state_dir / "sources.json").read_text(encoding="utf-8"))
        counties = json.loads((state_dir / "counties.json").read_text(encoding="utf-8"))
        audit = json.loads((state_dir / "sources_reconciliation.json").read_text(encoding="utf-8"))
        rows = sources["sources"]
        assert state["county_count"] == counties["count"] == len(counties["counties"]), code
        levels = dict(sorted(Counter(row["verification_level"] for row in rows).items()))
        ids = [row["id"] for row in rows]
        assert len(ids) == len(set(ids)), code
        assert sources["count"] == state["source_count"] == len(rows), code
        assert sources["verification_counts"] == state["verification_counts"] == levels, code
        assert audit["state_code"] == code
        assert audit["final_source_count"] == len(rows)
        assert audit["verification_counts"] == levels
        assert set(audit["mirror_recovered_ids"]) <= set(ids)
        assert set(audit["delta_appended_ids"]) <= set(ids)
