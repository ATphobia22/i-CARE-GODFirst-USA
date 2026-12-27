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
    assert connecticut["source_url"] == "https://portal.ct.gov/demhs/emergency-management/recovery-and-hazard-mitigation-resilience-unit/recovery-and-resilience/hazard-mitigation-and-resiliency/flood-mitigation-assistance/apply"
    assert connecticut["http_status"] == 200
    assert connecticut["receipt_title"] == "Apply"
    assert connecticut["final_url"] == connecticut["source_url"]
    assert connecticut["receipt_source_url"] == "https://Portal.ct.gov/demhs/grants/flood-mitigation-assistance"
    assert "not_found_title" not in connecticut["review_flags"]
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


def test_known_official_source_replacement_is_proposed_without_auto_verification() -> None:
    queue = json.loads(QUEUE.read_text(encoding="utf-8"))
    row = next(item for item in queue["records"] if item["program_id"] == "ct-flood-mitigation-assistance")
    correction = row["source_correction"]
    assert correction["decision_status"] == "pending_human_approval"
    assert correction["original_source_url"] == row["source_url"]
    assert correction["proposed_source_url"].startswith("https://portal.ct.gov/")
    assert correction["proposed_apply_url"].endswith("/flood-mitigation-assistance/apply")
    assert correction["proposed_deadline"] == "2027-01-29"
    assert correction["deadline_scope"] == "Connecticut DEMHS state sub-application deadline for FY2026 FMA"
    assert correction["source_verification_change"] is None
    assert correction["eligibility_verified"] is False
    assert "not the separate DEEP state grant" in correction["legal_distinction"]


def test_supplemental_source_receipt_preserves_original_scrape_export() -> None:
    supplement = json.loads(
        (ROOT / "evidence" / "state-funding-reopen-2026-12-27" / "supplemental-receipts.json").read_text(encoding="utf-8")
    )
    receipt = next(item for item in supplement["records"] if item["program_id"] == "ct-flood-mitigation-assistance")
    assert receipt["http_status"] == 200
    assert receipt["source_url"].endswith("/flood-mitigation-assistance/apply")
    assert receipt["supersedes_url"] == "https://Portal.ct.gov/demhs/grants/flood-mitigation-assistance"
    batch = (ROOT / "evidence" / "state-funding-reopen-2026-12-27" / "batch-1-al-through-la.csv").read_text(encoding="utf-8-sig")
    assert "https://Portal.ct.gov/demhs/grants/flood-mitigation-assistance,404 error,," in batch
