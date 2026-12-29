from __future__ import annotations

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
