#!/usr/bin/env python3
"""Merge data/national/pack_deltas/{CODE}.json (or pack_deltas_all.json) into data/states/{CODE}/sources.json"""
from __future__ import annotations
import argparse, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PACK_DIR = ROOT / "data" / "national" / "pack_deltas"
ALL_FILE = ROOT / "data" / "national" / "pack_deltas_all.json"
STATES = ROOT / "data" / "states"


def load_entries_for(code: str) -> list:
    p = PACK_DIR / f"{code}.json"
    if p.exists():
        return json.loads(p.read_text()).get("entries", [])
    if ALL_FILE.exists():
        return json.loads(ALL_FILE.read_text()).get("states", {}).get(code, [])
    return []


def apply_state(code: str) -> tuple[int, int]:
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
    for e in load_entries_for(code):
        eid = e.get("id", "")
        if not eid or eid.lower() in existing or (e.get("name") or "").lower() in existing:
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
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--state")
    args = ap.parse_args()
    codes = []
    if args.state:
        codes = [args.state.upper()]
    elif args.all:
        codes = sorted({p.stem for p in PACK_DIR.glob("*.json")})
        if ALL_FILE.exists():
            codes = sorted(set(codes) | set(json.loads(ALL_FILE.read_text()).get("states", {}).keys()))
    else:
        print("Pass --all or --state XX")
        return 1
    total = 0
    for code in codes:
        added, count = apply_state(code)
        print(f"{code}: added={added} total={count}")
        total += max(0, added)
    print(f"entries_added={total}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
