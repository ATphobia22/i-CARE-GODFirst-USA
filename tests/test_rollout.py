import json,glob,os
STAGE=os.path.join(os.path.dirname(__file__),"..")
def load(p): return json.load(open(os.path.join(STAGE,p)))
def test_sources():
    idx=load("site/data/national/sources/index.json"); t=idx["totals"]
    assert t["human_verified"]==591 and t["connected"]==41 and t["listed"]==70 and t["unavailable"]==26
    ids=set()
    for f in glob.glob(os.path.join(STAGE,"site/data/national/sources/*.json")):
        if os.path.basename(f) in ("index.json","manifest.json"): continue
        document = json.load(open(f))
        if "entries" not in document:
            assert os.path.basename(f) == "church-discovery.json"
            continue
        for e in document["entries"]:
            assert e["id"] not in ids; ids.add(e["id"])
            if e["verification_level"]=="human_verified":
                assert e["verification"]["evidence"] and e["verified_live_date"]=="2026-12-25"
    assert len(ids)==t['all_registered_sources']==t['entries']+t['federal_entries']+t['supplemental_entries']
def test_nonprofit():
    idx=load("site/data/national/sources/nonprofit-edu/index.json")
    assert idx["total"]==201 and len(idx["gaps"])==69
def test_criteria_math():
    assert round(200000*0.25/0.75)==66667 and round(215000*0.15)==32250
    c=load("site/data/criteria.json"); assert len(c["sections"])==13 and len(c["templates"])==4
    assert c["sections"][-1]["id"]=="faith-based-equal-treatment"
    for s in c["sections"]:
        for i in s["items"]: assert i["source_url"].startswith("http")
if __name__=="__main__":
    test_sources(); test_nonprofit(); test_criteria_math(); print("rollout tests pass")

def test_source_index_scopes_are_distinct_and_labeled():
    ledger=load("site/data/national/sources/index.json")["totals"]
    packages=load("site/data/state-packages/index.json")
    package_totals=packages["totals"]
    assert ledger["entries"]==728
    assert ledger["federal_entries"]==34
    assert ledger["supplemental_entries"]==46
    assert ledger["all_registered_sources"]==808
    assert ledger["human_verified"]+ledger["federal_human_verified"]==620
    assert ledger["entries"]+ledger["federal_entries"]==762
    assert packages["count"]==52
    assert package_totals["sources"]==sum(p["source_count"] for p in packages["packages"])
    assert package_totals["human_verified"]==sum(p["verification_counts"].get("human_verified", 0) for p in packages["packages"])
    care=open(os.path.join(STAGE,"site/care.html"),encoding="utf-8").read()
    # Public-facing Care experience is intentionally qualitative, not a source-count dashboard.
    assert 'id="cov-status"' in care
    assert 'id="cov-count"' not in care and 'id="cov-nearest"' not in care
    for public_metric in ("808 entries", "620 human-verified", "762 state/federal rows",
                          "46 supplemental ledger entries", "2,112 source rows", "1,661 human-verified",
                          "61 beacons across 22 towns"):
        assert public_metric not in care
    about=open(os.path.join(STAGE,"docs/enterprise/ABOUT.md"),encoding="utf-8").read()
    assert "State-package source layer: reconciled from canonical and published jurisdiction records" in about
    assert "National source ledger: 808" in about
    assert "Lighthouses searchable view: 762" in about
