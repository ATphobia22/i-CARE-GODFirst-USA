import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def test_beacon_deepsearch_counts_and_dedupe():
    idx=json.loads((ROOT/"site/data/state-packages/index.json").read_text())
    assert sum(p["source_count"] for p in idx["packages"])==idx["totals"]["sources"]
    packages=[json.loads((ROOT/f"site/data/state-packages/{p['code']}/sources.json").read_text()) for p in idx["packages"]]
    ids=set(); beacon=0
    for p,d in zip(idx["packages"],packages):
        assert d["count"]==p["source_count"]==len(d["sources"])
        for s in d["sources"]:
            assert s["id"] not in ids; ids.add(s["id"])
            if s["id"].startswith("beacon-"):
                beacon+=1
                assert s.get("url","").startswith("https://")
                assert s["verification_level"] in ("human_verified","connected","listed")
                assert s["verification"]["evidence"]
    assert beacon > 0
