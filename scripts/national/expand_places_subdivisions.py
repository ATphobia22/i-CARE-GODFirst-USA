#!/usr/bin/env python3
"""expand_places_subdivisions.py — TIGERweb Places_CouSub → per-state places.json + subdivisions.json
Love · Grace · Mercy. Evidence only. Never invent GEOIDs.

Usage:
  python expand_places_subdivisions.py --state IN
  python expand_places_subdivisions.py --all --dry-run

Data source:
  Census TIGERweb REST Places_CouSub_ConCity_SubMCD
  https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/
National counts (approx): places ~32k, county subdivisions ~36k.
Output pattern mirrors counties.json under data/states/{CODE}/
"""
from __future__ import annotations
import argparse, json, sys, urllib.request

TIGER_PLACES = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer"

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", help="State code e.g. IN")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--out-root", default="data/states")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    print("TIGERweb Places_CouSub builder")
    print("Inspect:", TIGER_PLACES + "?f=pjson")
    print("Honesty: output GEOID, NAME, NAMELSAD, INTPTLAT, INTPTLON only from Census.")
    if args.dry_run or not (args.state or args.all):
        print("Dry run / missing --state or --all. Confirm layer IDs before production write.")
        return 0
    print("TODO: confirmed layer query + write places.json / subdivisions.json")
    return 0

if __name__ == "__main__":
    sys.exit(main())
