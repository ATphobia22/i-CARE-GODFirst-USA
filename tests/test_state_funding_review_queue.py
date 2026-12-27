"""Regression tests for the deterministic state-funding human-review queue."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BUILDER = ROOT / "scripts" / "national" / "build_state_funding_review_queue.py"
QUEUE = ROOT / "evidence" / "state-funding-reopen-2026-12-27" / "review-queue.json"


def test_review_queue_builder_check_mode_is_reproducible() -> None:
    result = subprocess.run(
        [sys.executable, str(BUILDER), "--check"],
        cwd=ROOT,
        check=False,
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert "validated 73 listed state-funding review records" in result.stdout


def test_review_queue_keeps_every_record_pending_without_promoting_verification() -> None:
    queue = json.loads(QUEUE.read_text(encoding="utf-8"))
    assert queue["schema"] == "icare.state_funding_source_review_queue.v1"
    assert queue["totals"] == {
        "records": 73,
        "pending_human_review": 73,
        "human_verified": 0,
        "eligibility_verified": 0,
    }
    assert len(queue["records"]) == 73
    assert all(row["review_state"] == "pending_human_review" for row in queue["records"])
    assert all(row["source_verification"] == "listed" for row in queue["records"])
    assert all(row["eligibility_verified"] is False for row in queue["records"])
    assert all(row["human_review_required"] is True for row in queue["records"])


def test_review_queue_flags_missing_transport_evidence_and_known_title_triage() -> None:
    queue = json.loads(QUEUE.read_text(encoding="utf-8"))
    by_program = {row["program_id"]: row for row in queue["records"]}
    connecticut = by_program["ct-flood-mitigation-assistance"]
    assert "http_status_missing" in connecticut["review_flags"]
    assert "final_url_missing" in connecticut["review_flags"]
    assert "not_found_title" in connecticut["review_flags"]
    pennsylvania = [
        row for row in queue["records"]
        if row["state"] == "PA" and "generic_title" in row["review_flags"]
    ]
    assert len(pennsylvania) == 2
    assert all(row["review_state"] == "pending_human_review" for row in pennsylvania)


def test_review_queue_contains_exact_source_and_receipt_identity() -> None:
    queue = json.loads(QUEUE.read_text(encoding="utf-8"))
    assert queue["source_index_as_of"] == "2026-12-26"
    assert queue["evidence_as_of"] == "2026-12-27"
    assert queue["verification_policy"].startswith("A reopened URL is not verification")
    assert all(row["program_id"] and row["state"] and row["program_name"] for row in queue["records"])
    assert all(row["source_url"].startswith(("https://", "http://")) for row in queue["records"])
    assert all(row["receipt_title"] is None or isinstance(row["receipt_title"], str) for row in queue["records"])
