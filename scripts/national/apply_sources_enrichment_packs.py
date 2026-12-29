#!/usr/bin/env python3
"""Apply sources enrichment packs into data/states/{CODE}/sources.json
Usage:
  python scripts/national/apply_sources_enrichment_packs.py --all
  python scripts/national/apply_sources_enrichment_packs.py --state IN
"""
from __future__ import annotations
import argparse, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PACK_DIR = ROOT / "data" / "national"
STATES = ROOT / "data" / "states"


def load_packs():
    packs = []
    patterns = [
        "sources_enrichment_pack_p*.json",
        "sources_enrichment_pack_part*.json",
    ]
    seen = set()
    for pattern in patterns:
        for p in sorted(PACK_DIR.glob(pattern)):
            if p.name in seen:
                continue
            seen.add(p.name)
            packs.append(json.loads(p.read_text()))
    return packs


def apply_state(code: str, entries: list) -> tuple[int, int]:
    path = STATES / code / "sources.json"
    if not path.exists():
        return 0, -1
    text = path.read_text().strip()
    if text in ("", "PLACEHOLDER"):
        src = {
            "schema": "icare.state_package.sources.v1",
            "state_code": code,
            "as_of": "2026-12-29",
            "honesty": "Listed/connected/human_verified describe source identity only. Emergencies: 911. Community: 211.",
            "count": 0,
            "verification_counts": {},
            "sources": [],
        }
    else:
        src = json.loads(text)
    existing = json.dumps(src).lower()
    added = 0
    for e in entries:
        eid = e.get("id", "")
        if not eid or eid.lower() in existing or e.get("name", "").lower() in existing:
            continue
        src.setdefault("sources", []).append(e)
        existing += " " + eid.lower()
        lvl = e.get("verification_level", "listed")
        src.setdefault("verification_counts", {})
        src["verification_counts"][lvl] = src["verification_counts"].get(lvl, 0) + 1
        added += 1
    src["count"] = len(src.get("sources", []))
    src["as_of"] = "2026-12-29"
    path.write_text(json.dumps(src, indent=2) + "\n")
    return added, src["count"]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--state")
    ap.add_argument("--all", action="store_true")
    args = ap.parse_args()
    packs = load_packs()
    if not packs:
        print("No sources_enrichment_pack_p*.json or part*.json found under data/national/")
        return 1
    merged = {}
    for pack in packs:
        for code, block in pack.get("states", {}).items():
            merged.setdefault(code, {"entries": []})
            # dedupe by id when merging packs
            seen = {e.get("id") for e in merged[code]["entries"] if e.get("id")}
            for e in block.get("entries", []):
                eid = e.get("id")
                if eid and eid not in seen:
                    merged[code]["entries"].append(e)
                    seen.add(eid)
    codes = [args.state.upper()] if args.state else sorted(merged.keys())
    if not args.state and not args.all:
        print("Pass --all or --state XX")
        return 1
    total = 0
    for code in codes:
        block = merged.get(code)
        if not block:
            print(f"{code}: no pack entries")
            continue
        added, count = apply_state(code, block.get("entries", []))
        print(f"{code}: added={added} total={count}")
        total += max(0, added)
    print(f"entries_added={total}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
