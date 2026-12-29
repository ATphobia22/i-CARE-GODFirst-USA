"""Idempotent import of national provider and Census ZIP geography snapshots."""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
from pathlib import Path
from typing import Any

from .storage import BASE, connect

TERRITORY_NAMES = {
    "AS": ("American Samoa", "60"),
    "GU": ("Guam", "66"),
    "MP": ("Northern Mariana Islands", "69"),
    "VI": ("U.S. Virgin Islands", "78"),
}
ACF_SOURCE = "https://acf.gov/ocs/data/map/csbg-map-state-and-territory-grantee-contact-information"
COUNTY_SOURCE = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_counties_national.zip"
ZIP_SOURCE = "https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.2026.html"


def read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def read_gzip_json(path: Path) -> dict[str, Any]:
    with gzip.open(path, "rt", encoding="utf-8") as handle:
        return json.load(handle)


def jurisdiction_rows(root: Path, import_sha: str) -> list[tuple[Any, ...]]:
    states = read_json(root / "site/data/national/states.json")
    contacts = read_json(root / "data/community/acf-csbg-state-territory-contacts.json")
    rows: dict[str, tuple[Any, ...]] = {}
    for item in states.get("records", []):
        code = str(item.get("usps") or "").upper()
        if len(code) != 2:
            continue
        kind = "DISTRICT" if code == "DC" else ("TERRITORY" if item.get("type") == "territory" or code == "PR" else "STATE")
        rows[code] = (code, str(item.get("fips") or item.get("geoid") or ""), item["name"], kind,
                      ZIP_SOURCE, str(states.get("as_of") or "2026-12-25"), import_sha)
    for code, (name, fips) in TERRITORY_NAMES.items():
        rows[code] = (code, fips, name, "TERRITORY", ACF_SOURCE,
                      str(contacts.get("retrieved_at") or "2026-12-26"), import_sha)
    if len(rows) != 56:
        raise ValueError(f"Expected 56 national jurisdictions, found {len(rows)}")
    return [rows[key] for key in sorted(rows)]


def county_rows(root: Path, import_sha: str) -> list[tuple[Any, ...]]:
    rows: list[tuple[Any, ...]] = []
    for path in sorted((root / "site/data/national").glob("*/counties.json")):
        document = read_json(path)
        source_url = str(document.get("source", {}).get("url") or COUNTY_SOURCE)
        as_of = str(document.get("as_of") or "UNAVAILABLE")
        for item in document.get("records", []):
            lat, lon = item.get("lat"), item.get("lon")
            rows.append((str(item["geoid"]), str(item["usps"]), str(item["name"]),
                str(item.get("type") or "county_equivalent"), lat, lon, lon, lat,
                item.get("land_area_sqmi"), item.get("water_area_sqmi"), source_url, as_of, import_sha))
    if len(rows) < 3000:
        raise ValueError(f"National Census county import is incomplete: {len(rows)}")
    return rows


def place_rows(root: Path, import_sha: str, state_codes: dict[str, str],
               valid_counties: set[str]) -> list[tuple[Any, ...]]:
    rows: list[tuple[Any, ...]] = []
    for path in sorted((root / "site/data/national").glob("*/places.json")):
        document = read_json(path)
        source_url = str(document.get("source", {}).get("url") or "")
        as_of = str(document.get("as_of") or "UNAVAILABLE")
        if document.get("status") != "AVAILABLE":
            continue
        for item in document.get("records", []):
            geoid = str(item.get("geoid") or "")
            state = geoid[:2]
            if len(geoid) != 7 or not geoid.isdigit() or state not in state_codes:
                continue
            county = str(item.get("county_geoid") or "")
            county_geoid = county if county in valid_counties else None
            lat, lon = item.get("lat"), item.get("lon")
            rows.append((geoid, state_codes[state], county_geoid, state, str(item["name"]),
                str(item.get("lsad") or ""), str(item.get("funcstat") or ""),
                str(item.get("ansi_code") or ""), lat, lon, lon, lat,
                item.get("land_area_sqmi"), item.get("water_area_sqmi"),
                source_url, as_of, import_sha))
    if len(rows) < 10000:
        raise ValueError(f"National Census place import is incomplete: {len(rows)}")
    return rows


def subdivision_rows(root: Path, import_sha: str, state_codes: dict[str, str],
                     valid_counties: set[str]) -> list[tuple[Any, ...]]:
    rows: list[tuple[Any, ...]] = []
    for path in sorted((root / "site/data/national").glob("*/subdivisions.json")):
        document = read_json(path)
        source_url = str(document.get("source", {}).get("url") or "")
        as_of = str(document.get("as_of") or "UNAVAILABLE")
        if document.get("status") != "AVAILABLE":
            continue
        for item in document.get("records", []):
            geoid = str(item.get("geoid") or "")
            state, county = geoid[:2], geoid[:5]
            if len(geoid) != 10 or not geoid.isdigit() or state not in state_codes or county not in valid_counties:
                continue
            lat, lon = item.get("lat"), item.get("lon")
            rows.append((geoid, state_codes[state], county, county, str(item["name"]),
                str(item.get("funcstat") or ""), str(item.get("ansi_code") or ""),
                lat, lon, lon, lat, item.get("land_area_sqmi"),
                item.get("water_area_sqmi"), source_url, as_of, import_sha))
    if len(rows) < 20000:
        raise ValueError(f"National Census county-subdivision import is incomplete: {len(rows)}")
    return rows


def zip_rows(document: dict[str, Any], import_sha: str, valid_states: set[str],
             valid_counties: set[str]) -> list[tuple[Any, ...]]:
    rows: list[tuple[Any, ...]] = []
    for zip_code, item in sorted(document.get("zip_centroids", {}).items()):
        if not (isinstance(zip_code, str) and len(zip_code) == 5 and zip_code.isdigit()):
            continue
        lat, lon = float(item["lat"]), float(item["lon"])
        state = str(item.get("state") or "").upper()
        if state not in valid_states or not (-90 <= lat <= 90 and -180 <= lon <= 180):
            continue
        county = str(item.get("county_fips") or "")
        county_geoid = county if county in valid_counties else None
        rows.append((zip_code, state, county_geoid, item.get("county"), county or None,
            lat, lon, lon, lat, str(item.get("precision") or "CENSUS_ZCTA_CENTROID"),
            ZIP_SOURCE, str(document.get("generated_at") or "UNAVAILABLE"), import_sha))
    if len(rows) < 30000:
        raise ValueError(f"National ZIP/ZCTA centroid import is incomplete: {len(rows)}")
    return rows


def provider_rows(snapshot: dict[str, Any], zip_centroids: dict[str, Any], valid_states: set[str],
                  valid_counties: set[str], import_sha: str) -> tuple[list[tuple[Any, ...]], list[tuple[str, str]]]:
    providers: list[tuple[Any, ...]] = []
    services: list[tuple[str, str]] = []
    for item in snapshot.get("providers", []):
        provider_id = str(item.get("id") or "")
        state = str(item.get("state") or "").upper()
        source_url = str(item.get("source_url") or "")
        if not provider_id or state not in valid_states or not source_url.startswith("https://"):
            continue
        zip_code = str(item.get("zip") or "")
        centroid = zip_centroids.get(zip_code, {})
        lat, lon = item.get("lat"), item.get("lon")
        precision = str(item.get("geocode_precision") or "UNAVAILABLE")
        if lat is None or lon is None:
            lat, lon = centroid.get("lat"), centroid.get("lon")
            if lat is not None and lon is not None:
                precision = "ZIP_CENTROID"
        lat = float(lat) if lat is not None else None
        lon = float(lon) if lon is not None else None
        county = str(item.get("county_fips") or centroid.get("county_fips") or "")
        if county not in valid_counties:
            county = None
        service_counties = item.get("service_counties") if isinstance(item.get("service_counties"), list) else []
        service_states = item.get("service_states") if isinstance(item.get("service_states"), list) else []
        service_codes = item.get("services") if isinstance(item.get("services"), list) else []
        providers.append((
            provider_id, str(item.get("name") or provider_id), str(item.get("category") or "unknown"), state,
            county, zip_code if len(zip_code) == 5 and zip_code.isdigit() else None,
            item.get("address"), item.get("city"), item.get("phone"),
            item.get("email") if isinstance(item.get("email"), str) and "@" in item.get("email") else None,
            item.get("website") if str(item.get("website") or "").startswith("https://") else None,
            str(item.get("source_id") or "unknown"), source_url, item.get("source_as_of"),
            precision, lat, lon, lon, lat, json.dumps(service_counties), json.dumps(service_states),
            json.dumps(service_codes), str(item.get("contact_status") or "NOT_INDEPENDENTLY_CONFIRMED"),
            str(item.get("availability_status") or "UNKNOWN"), str(item.get("eligibility_status") or "NOT_ASSESSED"),
            json.dumps(item, ensure_ascii=False), import_sha
        ))
        services.extend((provider_id, code) for code in sorted(set(str(value) for value in service_codes)))
    return providers, services


def execute_many(db, statement: str, rows: list[tuple[Any, ...]]) -> None:
    with db.cursor() as cursor:
        cursor.executemany(statement, rows)


def import_national_snapshot(root: Path | None = None) -> dict[str, Any]:
    root = Path(root or BASE)
    provider_path = root / "site/data/community/providers.json.gz"
    zip_path = root / "site/data/community/zip-centroids.json.gz"
    manifest_path = root / "site/data/community/providers-manifest.json"
    states_path = root / "site/data/national/states.json"
    acf_path = root / "data/community/acf-csbg-state-territory-contacts.json"
    county_paths = sorted((root / "site/data/national").glob("*/counties.json"))
    place_paths = sorted((root / "site/data/national").glob("*/places.json"))
    subdivision_paths = sorted((root / "site/data/national").glob("*/subdivisions.json"))
    digest = hashlib.sha256()
    for path in [provider_path, zip_path, manifest_path, states_path, acf_path, *county_paths, *place_paths, *subdivision_paths]:
        digest.update(path.name.encode("utf-8"))
        digest.update(path.read_bytes())
    import_sha = digest.hexdigest()
    manifest = read_json(manifest_path)
    snapshot = read_gzip_json(provider_path)
    zip_document = read_gzip_json(zip_path)
    jurisdictions = jurisdiction_rows(root, import_sha)
    counties = county_rows(root, import_sha)
    state_codes = {row[1]: row[0] for row in jurisdictions}
    valid_states = set(state_codes.values())
    valid_counties = {row[0] for row in counties}
    places = place_rows(root, import_sha, state_codes, valid_counties)
    subdivisions = subdivision_rows(root, import_sha, state_codes, valid_counties)
    zips = zip_rows(zip_document, import_sha, valid_states, valid_counties)
    providers, services = provider_rows(snapshot, zip_document.get("zip_centroids", {}), valid_states, valid_counties, import_sha)
    if len(providers) < 40000:
        raise ValueError(f"National provider import is incomplete: {len(providers)}")
    source_rows = []
    for source_id, source in sorted(manifest.get("sources", {}).items()):
        url = str(source.get("source_url") or "")
        if url.startswith("https://"):
            raw_status = str(source.get("status") or "OBSERVED").upper()
            evidence_status = raw_status if raw_status in {"OBSERVED", "DERIVED", "SCENARIO", "UNAVAILABLE"} else (
                "UNAVAILABLE" if raw_status in {"FAILED", "NOT_AVAILABLE", "NOT_CONFIGURED"} else "OBSERVED"
            )
            source_rows.append((source_id, str(source.get("dataset") or source_id), url,
                str(source.get("as_of") or source.get("retrieved_at") or "UNAVAILABLE"),
                int(source.get("records") or 0), evidence_status, import_sha))

    with connect() as db:
        previous = db.execute("SELECT status FROM national_data_imports WHERE import_sha256=%s", (import_sha,)).fetchone()
        if previous and previous["status"] == "COMPLETED":
            return {"status": "SKIPPED_UNCHANGED", "import_sha256": import_sha, "providers": len(providers)}
        db.execute("""INSERT INTO national_data_imports(import_sha256,status,jurisdiction_count,county_count,zip_count,provider_count,source_manifest)
          VALUES(%s,'RUNNING',%s,%s,%s,%s,%s::jsonb) ON CONFLICT(import_sha256) DO UPDATE SET status='RUNNING',started_at=now()""",
          (import_sha, len(jurisdictions), len(counties), len(zips), len(providers), json.dumps(manifest)))
        execute_many(db, """INSERT INTO national_jurisdictions(code,fips,name,jurisdiction_type,source_url,source_as_of,import_sha256)
          VALUES(%s,%s,%s,%s,%s,%s,%s) ON CONFLICT(code) DO UPDATE SET fips=EXCLUDED.fips,name=EXCLUDED.name,
          jurisdiction_type=EXCLUDED.jurisdiction_type,source_url=EXCLUDED.source_url,source_as_of=EXCLUDED.source_as_of,
          import_sha256=EXCLUDED.import_sha256""", jurisdictions)
        execute_many(db, """INSERT INTO national_counties(geoid,state_code,name,county_type,latitude,longitude,centroid,land_area_sqmi,water_area_sqmi,source_url,source_as_of,import_sha256)
          VALUES(%s,%s,%s,%s,%s,%s,ST_SetSRID(ST_MakePoint(%s,%s),4326)::geography,%s,%s,%s,%s,%s)
          ON CONFLICT(geoid) DO UPDATE SET state_code=EXCLUDED.state_code,name=EXCLUDED.name,county_type=EXCLUDED.county_type,
          latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude,centroid=EXCLUDED.centroid,land_area_sqmi=EXCLUDED.land_area_sqmi,
          water_area_sqmi=EXCLUDED.water_area_sqmi,source_url=EXCLUDED.source_url,source_as_of=EXCLUDED.source_as_of,
          import_sha256=EXCLUDED.import_sha256""", counties)
        execute_many(db, """INSERT INTO national_places(
          geoid,state_code,county_geoid,parent_geoid,name,lsad,functional_status,ansi_code,latitude,longitude,
          centroid,land_area_sqmi,water_area_sqmi,source_url,source_as_of,import_sha256)
          VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,ST_SetSRID(ST_MakePoint(%s,%s),4326)::geography,
          %s,%s,%s,%s,%s)
          ON CONFLICT(geoid) DO UPDATE SET state_code=EXCLUDED.state_code,county_geoid=EXCLUDED.county_geoid,
          parent_geoid=EXCLUDED.parent_geoid,name=EXCLUDED.name,lsad=EXCLUDED.lsad,
          functional_status=EXCLUDED.functional_status,ansi_code=EXCLUDED.ansi_code,
          latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude,centroid=EXCLUDED.centroid,
          land_area_sqmi=EXCLUDED.land_area_sqmi,water_area_sqmi=EXCLUDED.water_area_sqmi,
          source_url=EXCLUDED.source_url,source_as_of=EXCLUDED.source_as_of,import_sha256=EXCLUDED.import_sha256""", places)
        execute_many(db, """INSERT INTO national_county_subdivisions(
          geoid,state_code,county_geoid,parent_geoid,name,functional_status,ansi_code,latitude,longitude,
          centroid,land_area_sqmi,water_area_sqmi,source_url,source_as_of,import_sha256)
          VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,ST_SetSRID(ST_MakePoint(%s,%s),4326)::geography,
          %s,%s,%s,%s,%s)
          ON CONFLICT(geoid) DO UPDATE SET state_code=EXCLUDED.state_code,county_geoid=EXCLUDED.county_geoid,
          parent_geoid=EXCLUDED.parent_geoid,name=EXCLUDED.name,functional_status=EXCLUDED.functional_status,
          ansi_code=EXCLUDED.ansi_code,latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude,
          centroid=EXCLUDED.centroid,land_area_sqmi=EXCLUDED.land_area_sqmi,water_area_sqmi=EXCLUDED.water_area_sqmi,
          source_url=EXCLUDED.source_url,source_as_of=EXCLUDED.source_as_of,import_sha256=EXCLUDED.import_sha256""", subdivisions)
        execute_many(db, """INSERT INTO national_zip_geographies(zip_code,state_code,county_geoid,county_name,county_fips,latitude,longitude,centroid,precision,source_url,source_as_of,import_sha256)
          VALUES(%s,%s,%s,%s,%s,%s,%s,ST_SetSRID(ST_MakePoint(%s,%s),4326)::geography,%s,%s,%s,%s)
          ON CONFLICT(zip_code) DO UPDATE SET state_code=EXCLUDED.state_code,county_geoid=EXCLUDED.county_geoid,
          county_name=EXCLUDED.county_name,county_fips=EXCLUDED.county_fips,latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude,
          centroid=EXCLUDED.centroid,precision=EXCLUDED.precision,source_url=EXCLUDED.source_url,source_as_of=EXCLUDED.source_as_of,
          import_sha256=EXCLUDED.import_sha256""", zips)
        db.execute("""DELETE FROM community_provider_services service
          USING community_providers provider
          WHERE service.provider_id=provider.provider_id
            AND provider.source_id <> 'community-beacon'""")
        execute_many(db, """INSERT INTO community_providers(provider_id,name,category,state_code,county_geoid,zip_code,address,city,phone,email,website,
          source_id,source_url,source_as_of,location_precision,latitude,longitude,location,service_counties,service_states,services,
          contact_status,availability_status,eligibility_status,record_json,import_sha256,is_published)
          VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,ST_SetSRID(ST_MakePoint(%s,%s),4326)::geography,
          %s::jsonb,%s::jsonb,%s::jsonb,%s,%s,%s,%s::jsonb,%s,TRUE)
          ON CONFLICT(provider_id) DO UPDATE SET name=EXCLUDED.name,category=EXCLUDED.category,state_code=EXCLUDED.state_code,
          county_geoid=EXCLUDED.county_geoid,zip_code=EXCLUDED.zip_code,address=EXCLUDED.address,city=EXCLUDED.city,
          phone=EXCLUDED.phone,email=EXCLUDED.email,website=EXCLUDED.website,source_id=EXCLUDED.source_id,source_url=EXCLUDED.source_url,
          source_as_of=EXCLUDED.source_as_of,location_precision=EXCLUDED.location_precision,latitude=EXCLUDED.latitude,
          longitude=EXCLUDED.longitude,location=EXCLUDED.location,service_counties=EXCLUDED.service_counties,
          service_states=EXCLUDED.service_states,services=EXCLUDED.services,contact_status=EXCLUDED.contact_status,
          availability_status=EXCLUDED.availability_status,eligibility_status=EXCLUDED.eligibility_status,
          record_json=EXCLUDED.record_json,import_sha256=EXCLUDED.import_sha256,is_published=TRUE,updated_at=now()""", providers)
        execute_many(db, """INSERT INTO community_provider_services(provider_id,service_code) VALUES(%s,%s)
          ON CONFLICT(provider_id,service_code) DO NOTHING""", services)
        execute_many(db, """INSERT INTO national_sources(source_id,name,source_url,source_as_of,record_count,evidence_status,import_sha256)
          VALUES(%s,%s,%s,%s,%s,%s,%s) ON CONFLICT(source_id) DO UPDATE SET name=EXCLUDED.name,
          source_url=EXCLUDED.source_url,source_as_of=EXCLUDED.source_as_of,record_count=EXCLUDED.record_count,
          evidence_status=EXCLUDED.evidence_status,import_sha256=EXCLUDED.import_sha256,updated_at=now()""", source_rows)
        db.execute("UPDATE community_providers SET is_published=FALSE WHERE source_id <> 'community-beacon' AND import_sha256<>%s", (import_sha,))
        db.execute("DELETE FROM national_zip_geographies WHERE import_sha256<>%s", (import_sha,))
        db.execute("DELETE FROM national_places WHERE import_sha256<>%s", (import_sha,))
        db.execute("DELETE FROM national_county_subdivisions WHERE import_sha256<>%s", (import_sha,))
        db.execute("UPDATE national_data_imports SET status='COMPLETED',completed_at=now() WHERE import_sha256=%s", (import_sha,))
    return {"status": "COMPLETED", "import_sha256": import_sha, "jurisdictions": len(jurisdictions),
            "counties": len(counties), "places": len(places), "subdivisions": len(subdivisions),
            "zips": len(zips), "providers": len(providers), "services": len(services)}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=BASE)
    result = import_national_snapshot(parser.parse_args().root.resolve())
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
