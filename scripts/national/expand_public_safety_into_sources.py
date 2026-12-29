#!/usr/bin/env python3
"""Merge national public_safety_directory trios into data/states/{CODE}/sources.json
Love · Grace · Mercy. State-level identity only. Never invent local rosters.

Usage:
  python scripts/national/expand_public_safety_into_sources.py --all
  python scripts/national/expand_public_safety_into_sources.py --state DE
"""
from __future__ import annotations
import argparse, json, sys
from pathlib import Path
from datetime import date

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / "data" / "national" / "public_safety_directory.json"
STATES = ROOT / "data" / "states"

def expand(code: str, directory: dict, as_of: str) -> tuple[int, int]:
    rec = directory["jurisdictions"].get(code)
    if not rec:
        return 0, -1
    path = STATES / code / "sources.json"
    if not path.exists():
        return 0, -1
    src = json.loads(path.read_text())
    existing = json.dumps(src).lower()
    added = 0
    for cat, key in [("ems_state_office", "ems"), ("fire_marshal", "fire_marshal"), ("state_police", "state_police")]:
        info = rec[key]
        sid = f"us-{code.lower()}-{key.replace('_', '-')}"
        if sid in existing or info["name"].lower() in existing:
            continue
        src.setdefault("sources", []).append({
            "id": sid,
            "state": code,
            "state_fips": rec.get("fips") or src.get("state_fips"),
            "category": cat,
            "name": info["name"],
            "url": info["url"],
            "official": True,
            "discovered_via": "national public_safety_directory",
            "verified_live_date": as_of,
            "verification_level": "listed",
            "notes": "State-level directory identity only. Emergencies: 911. Community: 211.",
            "purpose": f"State {cat} portal for {code}.",
            "as_of": as_of,
        })
        src.setdefault("verification_counts", {})
        src["verification_counts"]["listed"] = src["verification_counts"].get("listed", 0) + 1
        added += 1
    src["count"] = len(src["sources"])
    src["as_of"] = as_of
    path.write_text(json.dumps(src, indent=2) + "\n")
    return added, src["count"]

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--state")
    ap.add_argument("--all", action="store_true")
    args = ap.parse_args()
    directory = json.loads(DIR.read_text())
    as_of = date.today().isoformat()
    codes = [args.state.upper()] if args.state else sorted(directory.get("jurisdictions", {}))
    if not args.state and not args.all:
        print("Pass --all or --state XX")
        return 1
    total = 0
    for code in codes:
        added, count = expand(code, directory, as_of)
        print(f"{code}: added={added} total={count}")
        total += max(0, added)
    print(f"entries_added={total}")
    return 0

if __name__ == "__main__":
    sys.exit(main())
