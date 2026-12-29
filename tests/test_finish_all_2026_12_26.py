import json, collections
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def test_totals_recount():
    idx=json.loads((ROOT/"site/data/state-packages/index.json").read_text())
    tot=collections.Counter(); n=0; ids=set(); urls=set()
    for p in idx["packages"]:
        d=json.loads((ROOT/f"site/data/state-packages/{p['code']}/sources.json").read_text())
        m=json.loads((ROOT/f"data/states/{p['code']}/sources.json").read_text())
        assert d==m and d["count"]==p["source_count"]==len(d["sources"])
        n+=len(d["sources"]); tot.update(s["verification_level"] for s in d["sources"])
        for s in d["sources"]:
            assert s["id"] not in ids; ids.add(s["id"])
            u=(s.get("url") or "").rstrip("/").lower()
            if s["id"].startswith("beacon2-"):
                assert u not in urls, u
            urls.add(u)
    assert n == idx["totals"]["sources"]
    assert dict(tot) == {key: value for key, value in idx["totals"].items() if key in tot}
    assert sum(idx["totals"][key] for key in ("human_verified", "connected", "listed", "unavailable")) == n
    assert sum(1 for i in ids if i.startswith("beacon2-"))==190
def test_care_layer():
    care=(ROOT/"site/care.html").read_text()
    for x in ["Provision you can hold","The open door","Restoration:","positive-beacons","amazing-grace","Amazing grace! how sweet the sound","Dedicated to my Parents Bill and Beverly Tucker"]:
        assert x in care, x
    assert "autoplay" not in care
    for f in ["site/data/care/love-grace-mercy-tags.json","site/data/love-grace-mercy-tags.json","site/data/care/timeline.json","site/data/care/positive-beacons.json"]:
        json.loads((ROOT/f).read_text())
    dash=(ROOT/"site/dashboard.html").read_text()
    assert "pillarfilter" in dash and "pillarOf" in dash
    assert "2,112" not in dash and "1,661" not in dash
def test_archive_redacted_present():
    for f in ["source-archive/I-CARE-GODFirst/data/seed/MANIFEST.json","source-archive/I-CARE-GODFirst/scripts/validate-seed.py","source-archive/I-CARE-GODFirst/tests/test_seed_data.py"]:
        assert (ROOT/f).exists(), f
    assert (ROOT/"docs/enterprise/FINISH-ALL-2026-12-26.md").exists()
