"""State funding depth (2026-12-26): 367 programs, 52 jurisdictions."""
import hashlib, json, re
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SF = ROOT / "site/data/state-funding"
FUNDING = {"discretionary_grant", "formula_grant", "revolving_loan", "mixed", "credit"}
VERIF = {"human_verified", "listed"}
AS_OF = date(2026, 12, 26)


def _index():
    return json.loads((SF / "index.json").read_text())


def test_52_jurisdictions_at_least_6_each():
    idx = _index()
    national = json.loads((ROOT / "site/data/national/manifest.json").read_text())
    assert idx["totals"]["geography"] == national["totals"]
    geography_source = national["source"]
    geography_vintage = int(geography_source.split()[3])
    assert idx["totals"]["jurisdictions"] == 52
    assert len(idx["states"]) == 52
    total = 0
    for s in idx["states"]:
        assert s["count"] >= 6, s
        doc = json.loads((SF / s["shard"]).read_text())
        assert doc["count"] == s["count"] == len(doc["programs"])
        assert doc["state"] == s["state"]
        # township/city completeness carried from Census registry
        assert doc["geography"]["counties"] >= 1
        assert doc["geography"]["places"] is not None
        assert doc["geography"]["subdivisions"] is not None
        assert doc["geography"]["source"] == geography_source
        assert doc["geography"]["vintage"] == geography_vintage
        assert doc["geography"]["as_of"] == national["as_of"]
        assert doc["geography"]["status"] in {"CURRENT", "STALE"}
        assert "not always townships" in doc["geography"]["note"]
        total += s["count"]
    assert total == idx["totals"]["programs"] == 367
    assert idx["totals"]["human_verified"] == 294
    assert idx["totals"]["listed"] == 73


def test_unique_ids_urls_enums_deadlines():
    ids, urls = set(), set()
    for s in _index()["states"]:
        doc = json.loads((SF / s["shard"]).read_text())
        for r in doc["programs"]:
            assert r["id"] not in ids; ids.add(r["id"])
            canon = r["url"].rstrip("/").lower().replace("://www.", "://")
            assert canon not in urls, r["url"]; urls.add(canon)
            assert r["state"] == s["state"]
            assert r["funding_type"] in FUNDING
            assert r["verification"] in VERIF
            assert r["url"].startswith(("https://", "http://"))
            assert r["eligibility_verified"] is False
            if r["deadline"] is not None:
                assert date.fromisoformat(r["deadline"]) >= AS_OF, r
            else:
                assert r["deadline_label"] == "UNAVAILABLE" and r["cadence"], r


def test_srf_is_not_a_pure_grant():
    for s in _index()["states"]:
        doc = json.loads((SF / s["shard"]).read_text())
        for r in doc["programs"]:
            if "srf" in r["category"].lower() or r["category_group"] == "water_srf":
                # SRF = revolving loan / mixed; the one grant set-aside
                # must say so in its evidence note.
                assert r["funding_type"] in ("revolving_loan", "mixed") or \
                    "not SRF loan" in r["evidence_note"] or \
                    "set-aside" in r["evidence_note"], r
            if r["funding_type"] == "revolving_loan":
                assert "not a grant" in r["funding_label"]


def test_manifest_hashes_and_mirror():
    man = json.loads((SF / "manifest.json").read_text())
    assert len(man["files"]) == 53  # 52 shards + index
    for rel, meta in man["files"].items():
        data = (SF / rel).read_bytes()
        assert hashlib.sha256(data).hexdigest() == meta["sha256"], rel
        assert len(data) == meta["bytes"], rel
    mirror = json.loads((ROOT / "data/registry/state-funding.json").read_text())
    assert mirror["totals"]["programs"] == 367
    assert len(mirror["programs"]) == 367
    src = json.loads((ROOT / "data/registry/state-funding-source.json").read_text())
    assert src["count"] == 367 and len(src["collisions"]) == 13


def test_matrix_includes_state_programs():
    idx = json.loads((ROOT / "site/data/us-grant-matrix/index.json").read_text())
    assert idx["totals"]["state_programs"] == 362  # 367 - 5 already in matrix
    assert idx["totals"]["records_total"] == 944 + 362
    for s in idx["states"]:
        shard = json.loads(
            (ROOT / "site/data/us-grant-matrix" / s["shard"]).read_text())
        sp = [r for r in shard["records"] if r["layer"] == "state_program"]
        assert len(sp) == s["state_programs"] == shard["counts"]["state_programs"]
        assert shard["counts"]["total_records"] == len(shard["records"])
        for r in sp:
            assert r["funding_type"] in FUNDING
            assert r["eligibility_verified"] is False

def test_ct_fma_uses_reopened_official_demhs_source_without_promoting_eligibility():
    source = json.loads((ROOT / "data/registry/state-funding-source.json").read_text())
    record = next(p for p in source["programs"] if p["id"] == "ct-flood-mitigation-assistance")
    assert record["url"] == "https://portal.ct.gov/demhs/emergency-management/recovery-and-hazard-mitigation-resilience-unit/recovery-and-resilience/hazard-mitigation-and-resiliency/flood-mitigation-assistance/apply"
    assert record["deadline"] == "2027-01-29"
    assert record["verification"] == "listed"
    assert record["eligible_applicants"] == ["UNAVAILABLE"]
    assert "source reopened 2026-12-27" in record["evidence_note"]

    shard = json.loads((SF / "CT.json").read_text())
    generated = next(p for p in shard["programs"] if p["id"] == record["id"])
    assert generated["url"] == record["url"]
    assert generated["deadline"] == record["deadline"]
    assert generated["deadline_label"] == "2027-01-29"
    assert generated["verification"] == "listed"
    assert generated["eligibility_verified"] is False

    combined = json.loads((ROOT / "data/registry/state-funding.json").read_text())
    mirrored = next(p for p in combined["programs"] if p["id"] == record["id"])
    assert mirrored["url"] == record["url"]
    assert mirrored["deadline"] == record["deadline"]
    assert mirrored["verification"] == "listed"
