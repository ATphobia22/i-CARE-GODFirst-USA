#!/usr/bin/env python3
"""expand_places_subdivisions.py — inventory national FIPS shards (source of truth).
Production: site/data/national/{FIPS}/places.json and subdivisions.json
"""
from __future__ import annotations
import argparse, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NATIONAL = ROOT / "site" / "data" / "national"
TIGER = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer"

def inventory():
    rows = []
    if not NATIONAL.exists():
        return rows
    for d in sorted(NATIONAL.iterdir()):
        if not d.is_dir() or not d.name.isdigit():
            continue
        places = d / "places.json"
        subs = d / "subdivisions.json"
        pc = sc = None
        if places.exists():
            try:
                pc = json.loads(places.read_text()).get("count")
            except Exception:
                pc = "error"
        if subs.exists():
            try:
                sc = json.loads(subs.read_text()).get("count")
            except Exception:
                sc = "error"
        rows.append({"fips": d.name, "places_count": pc, "subdivisions_count": sc})
    return rows

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--inventory", action="store_true")
    ap.add_argument("--state")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    print("TIGERweb:", TIGER)
    print("Source of truth:", NATIONAL)
    rows = inventory()
    print(f"shards={len(rows)}")
    for r in rows[:15]:
        print(r)
    if len(rows) > 15:
        print(f"... +{len(rows)-15} more")
    print("Honesty: do not invent GEOIDs. Consumers use site/data/national shards.")
    return 0

if __name__ == "__main__":
    sys.exit(main())
