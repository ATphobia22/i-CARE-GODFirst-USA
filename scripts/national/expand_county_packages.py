#!/usr/bin/env python3
"""Expand every state county package from the current national Gazetteer shards.

Reads each jurisdiction's Census counties, places, and county-subdivision
shards, requires a single current-vintage registry with a valid national
manifest, then writes canonical county-package mirrors and state-level
geography links. Counts are derived from the source shards rather than
hard-coded. County seats remain UNAVAILABLE because the Gazetteer does not
publish them; place-to-county assignments remain UNAVAILABLE unless a
separate authoritative crosswalk is validated.
"""
import argparse, hashlib, json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TARGET_GAZETTEER_YEAR = 2026
FIELDS = ["id","geoid","fips","county_fips","state_fips","state_geoid","county_geoid",
          "parent_geoid","usps","name","basename","type","jurisdiction_type","county_equivalent_type","lsad","ansi_code",
          "land_area_sqmi","water_area_sqmi","lat","lon","center","internal_point","county_seat",
          "vintage","provenance","review_state","source","as_of"]

def jurisdiction_type(name, code):
    n = name.lower()
    if code == "PR": return "municipio"
    if code == "DC": return "district"
    if n.endswith("planning region"): return "planning_region"
    if n.endswith("census area"): return "census_area"
    if n.endswith("municipality"): return "municipality"
    if n.endswith("parish"): return "parish"
    if n.endswith("city and borough"): return "city_and_borough"
    if n.endswith("borough"): return "borough"
    if n.endswith("city"): return "independent_city"
    if n.endswith("county"): return "county"
    return "county_equivalent"

def dump(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=1, ensure_ascii=False) + "\n")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--state", help="USPS jurisdiction code to compile on a dedicated state/XX branch")
    parser.add_argument("--state-only", action="store_true", help="Update only the selected canonical package and its county mirror; leave national index/manifest to the main refresh job")
    args = parser.parse_args()
    if args.state_only and not args.state:
        parser.error("--state-only requires --state")
    index_path = ROOT / "site/data/state-packages/index.json"
    manifest_path = ROOT / "site/data/state-packages/manifest.json"
    national_root = ROOT / "site/data/national"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    total = 0
    vintages = set()
    as_of_values = set()
    packages = index["packages"]
    if args.state:
        code_filter = args.state.strip().upper()
        packages = [pkg for pkg in packages if pkg["code"] == code_filter]
        if not packages:
            raise ValueError(f"Unknown jurisdiction code: {code_filter}")
        if not args.state_only:
            raise ValueError("A single-state build must use --state-only to avoid writing a partial national index")
    for pkg in packages:
        code, fips = pkg["code"], str(pkg["fips"])
        county_shard_path = national_root / fips / "counties.json"
        places_shard_path = national_root / fips / "places.json"
        subdivisions_shard_path = national_root / fips / "subdivisions.json"
        county_shard = json.loads(county_shard_path.read_text(encoding="utf-8"))
        places_shard = json.loads(places_shard_path.read_text(encoding="utf-8"))
        subdivisions_shard = json.loads(subdivisions_shard_path.read_text(encoding="utf-8"))
        source_record = county_shard["source"]
        vintage = int(source_record["vintage"])
        as_of = str(county_shard["as_of"])
        if vintage < TARGET_GAZETTEER_YEAR:
            raise ValueError(
                f"{code}: Census geography vintage {vintage} is older than required "
                f"{TARGET_GAZETTEER_YEAR}; refusing to publish stale expansion output"
            )
        if any(int(shard["source"]["vintage"]) != vintage for shard in (places_shard, subdivisions_shard)):
            raise ValueError(f"{code}: mixed Census vintages in geography shards")
        if any(str(shard["as_of"]) != as_of for shard in (places_shard, subdivisions_shard)):
            raise ValueError(f"{code}: inconsistent geography as_of dates")

        source = {
            "name": str(source_record["name"]),
            "url": str(source_record["url"]),
            "vintage": vintage,
            "provenance": "OBSERVED",
            "derived_fields": (
                "state_fips/county_fips/parent_geoid/state_geoid/county_geoid and "
                "jurisdiction_type are DERIVED from GEOID and source name; name, "
                "ANSI code, area and representative coordinates are copied from "
                "the Census Gazetteer. County seat is UNAVAILABLE in this source."
            ),
        }
        counties = []
        for r in county_shard["records"]:
            geoid = str(r["geoid"])
            counties.append({
                "id": r["id"], "geoid": geoid, "fips": r["fips"],
                "county_fips": geoid[2:], "state_fips": fips,
                "state_geoid": r["state_geoid"], "county_geoid": r["county_geoid"],
                "parent_geoid": r["parent_geoid"], "usps": code, "name": r["name"],
                "basename": "UNAVAILABLE", "type": r["type"],
                "jurisdiction_type": jurisdiction_type(r["name"], code),
                "county_equivalent_type": jurisdiction_type(r["name"], code), "lsad": "UNAVAILABLE",
                "ansi_code": r["ansi_code"], "land_area_sqmi": r["land_area_sqmi"],
                "water_area_sqmi": r["water_area_sqmi"], "lat": r["lat"], "lon": r["lon"],
                "center": {"lat": r["lat"], "lon": r["lon"]},
                "internal_point": {"lat": r["lat"], "lon": r["lon"]},
                "county_seat": "UNAVAILABLE", "vintage": vintage, "provenance": r["provenance"],
                "review_state": r["review_state"], "source": source["name"], "as_of": as_of,
            })
        if len(counties) != len(county_shard["records"]):
            raise ValueError(f"{code}: county conversion did not preserve the national source rows")
        if len({c["geoid"] for c in counties}) != len(counties):
            raise ValueError(f"{code}: duplicate county GEOID in national shard")
        if not all(c["geoid"].startswith(fips) for c in counties):
            raise ValueError(f"{code}: county GEOID references a different state")
        total += len(counties)
        vintages.add(vintage)
        as_of_values.add(as_of)

        doc = {"schema": "icare.state_package.counties.v2", "state_code": code,
               "state_fips": fips, "as_of": as_of, "source": source,
               "count": len(counties), "fields": FIELDS,
               "county_seat_status": "UNAVAILABLE — not published in the Census Gazetteer; never guessed",
               "disclaimer": "Geography/routing only; county type match is never grant eligibility.",
               "counties": counties}
        for rel in [f"data/states/{code}/counties.json",
                    f"site/data/state-packages/{code}/counties.json"]:
            dump(ROOT / rel, doc)
            if rel.startswith("site/"):
                manifest["sha256"][rel] = hashlib.sha256((ROOT / rel).read_bytes()).hexdigest()

        pkg["county_count"] = len(counties)
        pkg["county_package"] = {"schema": doc["schema"], "status": "expanded",
            "fields": FIELDS, "source": source["name"], "vintage": vintage, "as_of": as_of,
            "county_seat_status": "UNAVAILABLE"}
        state_path = ROOT / f"data/states/{code}/state.json"
        state_doc = json.loads(state_path.read_text(encoding="utf-8"))
        state_doc["vintage"] = f"Gazetteer-{vintage}"
        state_doc["as_of"] = as_of
        state_doc["county_count"] = len(counties)
        state_doc["source_url"] = source["url"]
        state_doc["scope"] = (
            "State profile and county package; places and county subdivisions are "
            "published as linked national Census geography shards."
        )
        state_doc["geography"] = {
            "status": "CURRENT" if vintage >= TARGET_GAZETTEER_YEAR else "STALE",
            "source": source["name"],
            "vintage": vintage,
            "as_of": as_of,
            "layers": {
                "counties": {"path": f"data/national/{fips}/counties.json", "count": len(counties)},
                "places": {"path": f"data/national/{fips}/places.json", "count": len(places_shard["records"])},
                "county_subdivisions": {"path": f"data/national/{fips}/subdivisions.json", "count": len(subdivisions_shard["records"])},
            },
            "semantics": {
                "county_subdivisions": "Census county subdivisions; FUNCSTAT distinguishes active governmental and statistical entities.",
                "subdivision_legal_township_status": "NOT_INDEPENDENTLY_VERIFIED without state/local legal-government evidence.",
                "places": "Census places; LSAD 55, 57, and 62 identify Census-designated places; other places remain non-CDP without a legal-incorporation assertion.",
                "place_incorporation_status": "UNVERIFIED unless separately matched to official Boundary and Annexation Survey/TIGER evidence.",
                "place_county_assignment": "UNAVAILABLE unless supplied by a separate authoritative spatial crosswalk; places may cross county boundaries.",
            },
        }
        state_doc["coverage_status"] = {
            "state_profile_and_registered_sources": "COMPLETE",
            "county_and_county_equivalent_geography": "AVAILABLE",
            "census_places": "AVAILABLE",
            "county_subdivisions": "AVAILABLE",
            "municipal_incorporation_status": "PARTIAL_UNTIL_OFFICIAL_BOUNDARY_AND_ANNEXATION_SURVEY_OR_TIGER_JOIN",
            "legal_township_status": "NOT_INDEPENDENTLY_VERIFIED",
            "place_to_county_crosswalk": "UNAVAILABLE_UNTIL_AUTHORITATIVE_SPATIAL_JOIN",
            "local_congregation_directory": "NOT_VERIFIED_COMPLETE",
        }
        dump(state_path, state_doc)

    if args.state_only:
        if len(vintages) != 1 or len(as_of_values) != 1:
            raise ValueError("Single-state geography build mixes Census vintages or as_of dates")
        print(f"expanded {packages[0]['code']} with {total} county/county-equivalent boundaries at Census {next(iter(vintages))}; national index and manifest deferred to the main refresh job")
        return

    if len(vintages) != 1 or len(as_of_values) != 1:
        raise ValueError("National geography build mixes Census vintages or as_of dates")
    vintage = next(iter(vintages))
    as_of = next(iter(as_of_values))
    index["as_of"] = as_of
    index["county_expansion"] = {
        "as_of": as_of,
        "jurisdictions": len(index["packages"]),
        "counties": total,
        "vintage": vintage,
        "standard": f"Census {vintage} Gazetteer full-field county package (schema icare.state_package.counties.v2)",
        "fields": FIELDS,
        "county_seat_status": "UNAVAILABLE",
    }
    index["geography"] = {
        "status": "CURRENT" if vintage >= TARGET_GAZETTEER_YEAR else "STALE",
        "source": f"U.S. Census Bureau {vintage} Gazetteer Files",
        "vintage": vintage,
        "as_of": as_of,
        "jurisdictions": len(index["packages"]),
        "layers": {
            "counties": total,
            "places": sum(len(json.loads((national_root / str(p["fips"]) / "places.json").read_text(encoding="utf-8"))["records"]) for p in index["packages"]),
            "county_subdivisions": sum(len(json.loads((national_root / str(p["fips"]) / "subdivisions.json").read_text(encoding="utf-8"))["records"]) for p in index["packages"]),
        },
    }
    manifest["as_of"] = as_of
    dump(index_path, index)
    dump(manifest_path, manifest)
    print(f"expanded {len(index['packages'])} jurisdictions, {total} counties/county-equivalents at Census {vintage}")

if __name__ == "__main__":
    main()
