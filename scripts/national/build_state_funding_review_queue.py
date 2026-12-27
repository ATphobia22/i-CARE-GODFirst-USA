#!/usr/bin/env python3
"""Build a deterministic, non-promoting human-review queue for listed state funding sources."""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_INDEX = ROOT / "site" / "data" / "state-funding" / "index.json"
DEFAULT_EVIDENCE_DIR = ROOT / "evidence" / "state-funding-reopen-2026-12-27"
DEFAULT_OUTPUT = DEFAULT_EVIDENCE_DIR / "review-queue.json"
BATCH_ROWS = {
    "batch-1-al-through-la.csv": 30,
    "batch-2-ma-through-nj.csv": 23,
    "batch-3-nv-through-wy.csv": 20,
}
SCHEMA = "icare.state_funding_source_review_queue.v1"
POLICY = (
    "A reopened URL is not verification. Missing transport evidence, page titles, "
    "and generic/error titles require human review. Source verification and "
    "eligibility remain unchanged until an authorized reviewer records evidence."
)


def read_json(path: Path) -> dict[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except OSError as exc:
        raise ValueError(f"Cannot read {path}: {exc}") from exc
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON in {path}: {exc}") from exc
    if not isinstance(value, dict):
        raise ValueError(f"Expected a JSON object in {path}")
    return value


def read_receipts(evidence_dir: Path) -> dict[str, dict[str, str]]:
    receipts: dict[str, dict[str, str]] = {}
    for filename, expected_rows in BATCH_ROWS.items():
        path = evidence_dir / filename
        try:
            with path.open("r", encoding="utf-8-sig", newline="") as stream:
                reader = csv.DictReader(stream)
                expected_fields = ["url", "title", "metadata.statusCode", "metadata.finalUrl"]
                if reader.fieldnames != expected_fields:
                    raise ValueError(
                        f"{filename}: expected columns {expected_fields!r}, got {reader.fieldnames!r}"
                    )
                rows = list(reader)
        except OSError as exc:
            raise ValueError(f"Cannot read {path}: {exc}") from exc
        if len(rows) != expected_rows:
            raise ValueError(f"{filename}: expected {expected_rows} rows, found {len(rows)}")
        for row in rows:
            url = (row.get("url") or "").strip()
            if not url:
                raise ValueError(f"{filename}: receipt has an empty URL")
            if url in receipts:
                raise ValueError(f"Duplicate receipt URL across batches: {url}")
            receipts[url] = {
                "title": (row.get("title") or "").strip(),
                "status_code": (row.get("metadata.statusCode") or "").strip(),
                "final_url": (row.get("metadata.finalUrl") or "").strip(),
            }
    if len(receipts) != sum(BATCH_ROWS.values()):
        raise ValueError("Receipt count does not reconcile to the expected 73 URLs")
    return receipts


def review_flags(url: str, title: str, status_code: str, final_url: str) -> list[str]:
    flags: list[str] = []
    if not status_code:
        flags.append("http_status_missing")
    if not final_url:
        flags.append("final_url_missing")
    if not title:
        flags.append("title_missing")
    normalized = re.sub(r"\s+", " ", title).strip().casefold()
    if normalized and re.search(r"\b404\b|page not found|not found|access denied|forbidden", normalized):
        flags.append("not_found_title")
    if normalized in {"grant details", "grant detail", "funding sources", "grants"} or normalized.startswith("grant details |"):
        flags.append("generic_title")
    if url.casefold().split("?", 1)[0].endswith(".pdf") and not title:
        flags.append("pdf_title_missing")
    return flags


def build_queue(index_path: Path, evidence_dir: Path) -> dict[str, Any]:
    index = read_json(index_path)
    states = index.get("states")
    if not isinstance(states, list):
        raise ValueError("State funding index must contain a states array")
    receipts = read_receipts(evidence_dir)
    supplemental_doc = read_json(evidence_dir / "supplemental-receipts.json")
    if supplemental_doc.get("schema") != "icare.state_funding_supplemental_source_receipts.v1":
        raise ValueError("Unexpected supplemental source-receipt schema")
    supplements: dict[str, dict[str, Any]] = {}
    for supplemental in supplemental_doc.get("records", []):
        program_id = str(supplemental.get("program_id") or "")
        if not program_id or program_id in supplements:
            raise ValueError(f"Missing or duplicate supplemental receipt program id: {program_id!r}")
        if not str(supplemental.get("source_url") or "").startswith("https://"):
            raise ValueError(f"Supplemental source receipt requires an HTTPS URL: {program_id}")
        if not str(supplemental.get("supersedes_url") or "").startswith(("https://", "http://")):
            raise ValueError(f"Supplemental receipt requires an archived source URL: {program_id}")
        if not isinstance(supplemental.get("http_status"), int) or not 200 <= supplemental["http_status"] < 400:
            raise ValueError(f"Supplemental receipt requires a successful observed HTTP status: {program_id}")
        if not supplemental.get("title") or not supplemental.get("final_url"):
            raise ValueError(f"Supplemental receipt requires title and final URL: {program_id}")
        supplements[program_id] = supplemental
    used_supplements: set[str] = set()
    consumed_receipts: set[str] = set()
    correction_doc = read_json(evidence_dir / "source-corrections.json")
    if correction_doc.get("schema") != "icare.state_funding_source_correction_proposals.v1":
        raise ValueError("Unexpected source-correction proposal schema")
    corrections: dict[str, dict[str, Any]] = {}
    for correction in correction_doc.get("records", []):
        program_id = str(correction.get("program_id") or "")
        if not program_id or program_id in corrections:
            raise ValueError(f"Missing or duplicate source-correction program id: {program_id!r}")
        if correction.get("decision_status") != "pending_human_approval":
            raise ValueError(f"Source correction must remain pending human approval: {program_id}")
        if correction.get("source_verification_change") is not None:
            raise ValueError(f"Source correction cannot change verification: {program_id}")
        if correction.get("eligibility_verified") is not False:
            raise ValueError(f"Source correction cannot certify eligibility: {program_id}")
        if not str(correction.get("proposed_source_url") or "").startswith("https://"):
            raise ValueError(f"Source correction requires an HTTPS proposal: {program_id}")
        corrections[program_id] = correction

    records: list[dict[str, Any]] = []
    seen_program_urls: set[str] = set()
    seen_program_ids: set[str] = set()

    for state_entry in states:
        state_code = str(state_entry.get("state") or "")
        shard_name = str(state_entry.get("shard") or "")
        if not state_code or not shard_name or Path(shard_name).name != shard_name:
            raise ValueError(f"Invalid state shard entry: {state_entry!r}")
        shard = read_json(index_path.parent / shard_name)
        for program in shard.get("programs", []):
            if program.get("verification") != "listed":
                continue
            url = str(program.get("url") or "").strip()
            if not url:
                raise ValueError(f"Listed program has no source URL: {program.get('id')}")
            if url in seen_program_urls:
                raise ValueError(f"Duplicate listed program URL: {url}")
            seen_program_urls.add(url)
            program_id = str(program.get("id") or "")
            seen_program_ids.add(program_id)
            receipt = receipts.get(url)
            receipt_source_url = url
            if receipt is None:
                supplement = supplements.get(program_id)
                if supplement is None or supplement["source_url"] != url:
                    raise ValueError(f"No reopen receipt or exact supplemental receipt for listed source URL: {url}")
                receipt_source_url = supplement["supersedes_url"]
                if receipt_source_url not in receipts:
                    raise ValueError(f"Supplemental receipt does not supersede an archived receipt: {program_id}")
                receipt = {
                    "title": supplement["title"],
                    "status_code": str(supplement["http_status"]),
                    "final_url": supplement["final_url"],
                }
                used_supplements.add(program_id)
            consumed_receipts.add(receipt_source_url)
            title = receipt["title"]
            flags = review_flags(url, title, receipt["status_code"], receipt["final_url"])
            record = {
                    "program_id": program_id,
                    "state": state_code,
                    "state_name": str(state_entry.get("state_name") or ""),
                    "program_name": str(program.get("program") or program.get("name") or ""),
                    "agency": str(program.get("agency") or ""),
                    "funding_type": str(program.get("funding_type") or ""),
                    "source_url": url,
                    "receipt_source_url": receipt_source_url,
                    "receipt_title": title or None,
                    "http_status": int(receipt["status_code"]) if receipt["status_code"].isdigit() else None,
                    "final_url": receipt["final_url"] or None,
                    "source_verification": "listed",
                    "review_state": "pending_human_review",
                    "human_review_required": True,
                    "eligibility_verified": False,
                    "review_flags": flags,
                }
            correction = corrections.get(program_id)
            if correction:
                if correction.get("original_source_url") != url:
                    raise ValueError(f"Correction original URL does not match listed program: {program_id}")
                record["source_correction"] = correction
            records.append(record)

    if set(corrections) - seen_program_ids:
        raise ValueError(f"Source corrections reference unknown listed programs: {sorted(set(corrections) - seen_program_ids)}")
    if consumed_receipts != set(receipts):
        missing = sorted(set(receipts) - consumed_receipts)
        raise ValueError(f"Receipts do not map one-to-one to listed programs: {missing[:5]}")
    if used_supplements != set(supplements):
        unused = sorted(set(supplements) - used_supplements)
        raise ValueError(f"Supplemental receipts do not map one-to-one to listed programs: {unused[:5]}")
    records.sort(key=lambda row: (row["state"], row["program_id"]))
    flag_counts: Counter[str] = Counter(
        flag for record in records for flag in record["review_flags"]
    )
    evidence_manifest = read_json(evidence_dir / "manifest.json")
    totals = {
        "records": len(records),
        "pending_human_review": len(records),
        "human_verified": 0,
        "eligibility_verified": 0,
    }
    return {
        "schema": SCHEMA,
        "evidence_as_of": evidence_manifest.get("as_of"),
        "source_index_as_of": index.get("as_of"),
        "generated_by": "scripts/national/build_state_funding_review_queue.py",
        "purpose": "Human-review work queue; not a verification decision or eligibility assessment.",
        "verification_policy": POLICY,
        "totals": totals,
        "review_flag_counts": dict(sorted(flag_counts.items())),
        "records": records,
    }


def json_bytes(value: dict[str, Any]) -> bytes:
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--index", type=Path, default=DEFAULT_INDEX)
    parser.add_argument("--evidence-dir", type=Path, default=DEFAULT_EVIDENCE_DIR)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--check", action="store_true", help="validate generated output without writing")
    args = parser.parse_args(argv)
    try:
        queue = build_queue(args.index.resolve(), args.evidence_dir.resolve())
        expected = json_bytes(queue)
        if args.check:
            if not args.output.is_file():
                raise ValueError(f"Review queue is missing: {args.output}")
            actual = args.output.read_bytes()
            if actual != expected:
                raise ValueError("Review queue is stale; run the builder without --check")
        else:
            args.output.parent.mkdir(parents=True, exist_ok=True)
            args.output.write_bytes(expected)
    except (OSError, ValueError) as exc:
        print(f"state funding review queue failed: {exc}", file=sys.stderr)
        return 1
    action = "validated" if args.check else "built"
    print(f"{action} {queue['totals']['records']} listed state-funding review records")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
