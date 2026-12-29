import json, hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def test_52_complete_packages():
    idx=json.loads((ROOT/"site/data/state-packages/index.json").read_text())
    assert idx["count"]==52 and len(idx["packages"])==52
    codes=[p["code"] for p in idx["packages"]]; assert len(set(codes))==52
    for p in idx["packages"]:
        d=ROOT/"data/states"/p["code"]
        assert sorted(x.name for x in d.iterdir())==["README.md","counties.json","sources.json","state.json"]
        st=json.loads((d/"state.json").read_text()); co=json.loads((d/"counties.json").read_text()); so=json.loads((d/"sources.json").read_text())
        assert st["schema"]=="icare.state_package.v1" and st["county_count"]==co["count"]==len(co["counties"])
        assert st["source_count"]==so["count"]==len(so["sources"])
        assert len({c["geoid"] for c in co["counties"]})==co["count"]
        assert all(c["geoid"].startswith(st["state_fips"]) for c in co["counties"])
        assert len({s["id"] for s in so["sources"]})==so["count"]
        for fn in ["state.json","counties.json","sources.json"]:
            assert (ROOT/"site/data/state-packages"/p["code"]/fn).exists()
def test_manifest_hashes():
    m=json.loads((ROOT/"site/data/state-packages/manifest.json").read_text())["sha256"]
    assert len(m)==156
    for rel,h in m.items():
        assert hashlib.sha256((ROOT/rel).read_bytes()).hexdigest()==h


def test_indiana_spoc_record_uses_official_primary_source():
    package = json.loads((ROOT / "data" / "states" / "IN" / "sources.json").read_text(encoding="utf-8"))
    record = next(item for item in package["sources"] if item["id"] == "us-in-grants-spoc")
    assert record["category"] == "grants_spoc"
    assert record["official"] is True
    assert record["url"] == "https://www.in.gov/sba/grants/Federal-Grants-Resources/eo-12372spoc/"
    assert record["verification_level"] == "human_verified"
    assert record["verification"]["scope"] == "official SPOC identity, role, contact and EO 12372 process only"

def test_delaware_public_safety_delta_is_applied_once_without_losing_existing_sources():
    package = ROOT / "data" / "states" / "DE"
    sources = json.loads((package / "sources.json").read_text(encoding="utf-8"))
    state = json.loads((package / "state.json").read_text(encoding="utf-8"))
    delta = json.loads((package / "sources_public_safety_delta.json").read_text(encoding="utf-8"))
    source_ids = [row["id"] for row in sources["sources"]]
    assert len(source_ids) == len(set(source_ids)) == 40
    assert all(entry["id"] in source_ids for entry in delta["entries"])
    assert sources["count"] == state["source_count"] == delta["expected_count_after"] == 40
    assert sources["verification_counts"] == state["verification_counts"] == delta["verification_counts_after"]
    assert {row["id"] for row in sources["sources"]} >= {
        "us-de-ems", "us-de-fire-marshal", "us-de-state-police"
    }
