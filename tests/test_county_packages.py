import hashlib, json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
FIELDS = {"id","geoid","fips","county_fips","state_fips","state_geoid","county_geoid",
"parent_geoid","usps","name","basename","type","jurisdiction_type","county_equivalent_type","lsad","ansi_code","land_area_sqmi",
"water_area_sqmi","lat","lon","center","internal_point","county_seat","vintage","provenance","review_state","source","as_of"}

def test_all_52_county_packages_expanded():
    idx = json.loads((ROOT/"site/data/state-packages/index.json").read_text())
    national = json.loads((ROOT/"site/data/national/manifest.json").read_text())
    expected_vintage = int(national["schema_version"].split("-")[-1]) if national["schema_version"].split("-")[-1].isdigit() else int(national["source"].split()[3])
    assert idx["county_expansion"]["counties"] == sum(p["county_count"] for p in idx["packages"])
    assert idx["county_expansion"]["vintage"] == expected_vintage
    total, geoids = 0, set()
    for p in idx["packages"]:
        docs = [json.loads((ROOT/f"data/states/{p['code']}/counties.json").read_text()),
                json.loads((ROOT/f"site/data/state-packages/{p['code']}/counties.json").read_text())]
        assert docs[0] == docs[1]
        doc = docs[0]
        assert doc["schema"] == "icare.state_package.counties.v2"
        assert doc["count"] == p["county_count"] == len(doc["counties"])
        assert doc["source"]["vintage"] == expected_vintage
        total += doc["count"]
        for c in doc["counties"]:
            assert FIELDS <= set(c), (p["code"], c)
            assert c["geoid"].startswith(p["fips"]) and c["state_fips"] == p["fips"]
            assert c["county_fips"] == c["geoid"][2:]
            assert c["center"] == {"lat": c["lat"], "lon": c["lon"]}
            assert c["county_seat"] == "UNAVAILABLE"
            assert c["geoid"] not in geoids; geoids.add(c["geoid"])
    assert total == len(geoids) == national["totals"]["counties"]


def test_every_state_package_links_counties_places_and_subdivisions():
    idx = json.loads((ROOT/"site/data/state-packages/index.json").read_text())
    national = json.loads((ROOT/"site/data/national/manifest.json").read_text())
    assert len(idx["packages"]) == 52
    for package in idx["packages"]:
        code, fips = package["code"], package["fips"]
        geography = package["geography"]
        assert geography["source"] == national["source"]
        assert geography["vintage"] == int(national["source"].split()[3])
        assert geography["status"] in {"CURRENT", "STALE"}
        assert set(geography["layers"]) == {"counties", "places", "county_subdivisions"}
        for layer, kind in (
            ("counties", "counties"),
            ("places", "places"),
            ("county_subdivisions", "subdivisions"),
        ):
            entry = geography["layers"][layer]
            expected_path = f"data/national/{fips}/{kind}.json"
            assert entry["path"] == expected_path
            shard = json.loads((ROOT/"site"/expected_path).read_text())
            assert entry["count"] == shard["count"] == len(shard["records"])
            assert shard["state_geoid"] == fips
            assert shard["source"]["vintage"] == geography["vintage"]
            assert all(record["state_geoid"] == fips for record in shard["records"])
        assert package["geography"]["layers"]["counties"]["count"] == package["county_count"]
        assert package["completeness_scope"] == "STATE_PROFILE_COUNTY_PACKAGE_AND_REGISTERED_SOURCES"
        assert package["coverage_gaps"]["legal_township_status"] == "NOT_INDEPENDENTLY_VERIFIED"
        assert package["coverage_gaps"]["place_to_county_crosswalk"] == "UNAVAILABLE_UNTIL_AUTHORITATIVE_SPATIAL_JOIN"
        assert package["coverage_gaps"]["local_congregation_directory"] == "NOT_VERIFIED_COMPLETE"
        state_doc = json.loads((ROOT/"data/states"/code/"state.json").read_text())
        assert state_doc["geography"]["vintage"] == geography["vintage"]
        assert state_doc["coverage_status"]["legal_township_status"] == "NOT_INDEPENDENTLY_VERIFIED"
        assert state_doc["coverage_status"]["local_congregation_directory"] == "NOT_VERIFIED_COMPLETE"
        faith = package["faith_site_coverage"]
        assert faith["status"] == "PARTIAL_NOT_COMPREHENSIVE"
        assert faith["directory_completeness"] == "NOT_VERIFIED"
        assert faith["local_congregation_directory"] == "NOT_VERIFIED_COMPLETE"
        assert faith["faith_participation_policy"] == "VOLUNTARY_ONLY"
        assert faith["service_access_policy"] == "NO_RELIGIOUS_TEST_OR_WORSHIP_REQUIREMENT"
        faith_package = json.loads((ROOT/"site"/faith["package_path"]).read_text())
        assert faith_package["state_code"] == code
        assert faith_package["state_fips"] == fips
        assert faith["registered_organization_records"] == len(faith_package["beacons"])
        assert faith["church_category_records"] == sum(
            str(item["category"]).lower() == "church" for item in faith_package["beacons"]
        )
        assert faith["map_eligible_church_sites"] == sum(
            str(item["category"]).lower() == "church" and item.get("map_eligible") is True
            and item.get("location_precision") == "SOURCE_COORDINATES"
            for item in faith_package["beacons"]
        )


def test_published_state_package_index_schema_requires_geography_and_faith_layers():
    schema = json.loads((ROOT/"schemas/state-package-index.schema.json").read_text())
    index = json.loads((ROOT/"site/data/state-packages/index.json").read_text())
    assert schema["properties"]["schema"]["const"] == index["schema"]
    assert {"geography", "faith_site_coverage", "packages"} <= set(schema["required"])
    assert index["count"] == len(index["packages"]) == 52
    assert index["geography"]["jurisdictions"] == 52
    assert index["geography"]["status"] in {"CURRENT", "STALE"}
    assert index["coverage_scope"]["core_state_package"] == "COMPLETE"
    assert index["coverage_scope"]["legal_township_status"] == "NOT_INDEPENDENTLY_VERIFIED"
    assert index["coverage_scope"]["local_congregation_directory"] == "NOT_VERIFIED_COMPLETE"
    assert index["faith_site_coverage"]["status"] == "PARTIAL_NOT_COMPREHENSIVE"
    assert index["faith_site_coverage"]["directory_completeness"] == "NOT_VERIFIED"
    assert all("geography" in package and "faith_site_coverage" in package for package in index["packages"])


def test_national_geography_manifest_checksums_cover_every_state_layer():
    manifest = json.loads((ROOT/"site/data/national/manifest.json").read_text())
    entries = {item["path"]: item for item in manifest["shards"]}
    index = json.loads((ROOT/"site/data/state-packages/index.json").read_text())
    expected = {
        f"{package['fips']}/{kind}.json"
        for package in index["packages"]
        for kind in ("counties", "places", "subdivisions")
    }
    assert set(entries) == expected
    for relative, entry in entries.items():
        path = ROOT/"site/data/national"/relative
        content = path.read_bytes()
        assert hashlib.sha256(content).hexdigest() == entry["sha256"]
        payload = json.loads(content)
        assert entry["count"] == payload["count"] == len(payload["records"])
        assert entry["bytes"] == len(content)

def test_county_manifest_hashes():
    m = json.loads((ROOT/"site/data/state-packages/manifest.json").read_text())["sha256"]
    for rel, h in m.items():
        if rel.endswith("/counties.json"):
            assert hashlib.sha256((ROOT/rel).read_bytes()).hexdigest() == h
