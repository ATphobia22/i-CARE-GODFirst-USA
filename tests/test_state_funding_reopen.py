"""Audit the official-source reopening evidence for listed state funding programs."""
from __future__ import annotations

import csv
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = ROOT / "evidence" / "state-funding-reopen-2026-12-27"
DATA = ROOT / "site" / "data" / "state-funding"
EXPECTED_FILES = {
    "batch-1-al-through-la.csv": 30,
    "batch-2-ma-through-nj.csv": 23,
    "batch-3-nv-through-wy.csv": 20,
}


def test_reopened_source_receipts_reconcile_exactly_to_listed_programs() -> None:
    index = json.loads((DATA / "index.json").read_text(encoding="utf-8"))
    listed_urls: Counter[str] = Counter()
    listed_programs: list[dict[str, object]] = []
    remediation_doc = json.loads((EVIDENCE / "source-remediations.json").read_text(encoding="utf-8"))
    remediations = {item["program_id"]: item for item in remediation_doc["remediations"]}

    for state in index["states"]:
        shard = json.loads((DATA / state["shard"]).read_text(encoding="utf-8"))
        for program in shard.get("programs", []):
            if program.get("verification") == "listed":
                url = str(program.get("url") or "").strip()
                assert url, f"Listed program lacks official URL: {program.get('id')}"
                remediation = remediations.get(str(program.get("id")))
                if remediation:
                    assert url == remediation["replacement_url"]
                    receipt_url = remediation["previous_url"]
                else:
                    receipt_url = url
                listed_urls[receipt_url] += 1
                listed_programs.append(program)
                assert program.get("eligibility_verified") is not True, (
                    f"Source reopen must not certify eligibility: {program.get('id')}"
                )

    manifest = json.loads((EVIDENCE / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["source_index_as_of"] == index["as_of"]
    assert manifest["totals"]["listed_before_reopen"] == len(listed_programs) == 73
    assert manifest["totals"]["listed_source_urls_submitted"] == 73
    assert manifest["totals"]["scrape_operations_completed"] == 73
    assert manifest["totals"]["scrape_operations_failed"] == 0
    assert manifest["verification_policy"].startswith("listed != verified")

    receipt_urls: Counter[str] = Counter()
    expected_fields = ["url", "title", "metadata.statusCode", "metadata.finalUrl"]

    for filename, expected_rows in EXPECTED_FILES.items():
        path = EVIDENCE / filename
        assert path.is_file(), f"Missing evidence export: {filename}"
        with path.open("r", encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream)
            assert reader.fieldnames == expected_fields
            rows = list(reader)
        assert len(rows) == expected_rows
        for row in rows:
            url = str(row.get("url") or "").strip()
            assert url, f"Empty source URL in {filename}"
            receipt_urls[url] += 1
            # Export did not provide these fields. Keep that limitation explicit.
            assert not row.get("metadata.statusCode")
            assert not row.get("metadata.finalUrl")

    assert sum(EXPECTED_FILES.values()) == 73
    assert receipt_urls == listed_urls, "Reopened source URLs must reconcile exactly with listed state-funding records"


def test_reopen_evidence_does_not_promote_source_verification() -> None:
    manifest = json.loads((EVIDENCE / "manifest.json").read_text(encoding="utf-8"))
    limitations = manifest["limitations"]
    assert "empty metadata.statusCode" in limitations["http_status"]
    assert "empty metadata.finalUrl" in limitations["final_url"]
    assert "must remain listed" in limitations["verification"]
    assert "No eligibility inference" in limitations["eligibility"]
def test_source_remediation_records_old_failure_and_new_official_page() -> None:
    remediation_doc = json.loads((EVIDENCE / "source-remediations.json").read_text(encoding="utf-8"))
    assert remediation_doc["schema"] == "icare.state_funding_source_remediation.v1"
    assert len(remediation_doc["remediations"]) == 1
    item = remediation_doc["remediations"][0]
    assert item["previous_source_check"]["http_status"] == 404
    assert item["replacement_source_check"]["http_status"] == 200
    assert item["deadline"]["value"] == "2027-01-29"
    assert item["program_evidence"]["verification"] == "listed"
    assert item["program_evidence"]["eligibility_verified"] is False
