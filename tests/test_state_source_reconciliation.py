from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "national" / "reconcile_state_sources.py"


def test_source_merge_preserves_unique_canonical_mirror_and_delta_rows(tmp_path: Path) -> None:
    fixture = tmp_path / "source-reconciliation"
    source_dir = fixture / "data" / "states"
    mirror_dir = fixture / "site" / "data" / "state-packages"
    state_dir = source_dir / "DE"
    published_dir = mirror_dir / "DE"
    state_dir.mkdir(parents=True, exist_ok=True)
    published_dir.mkdir(parents=True, exist_ok=True)
    canonical = {
        "schema": "icare.state_package.sources.v1",
        "state_code": "DE",
        "state_fips": "10",
        "as_of": "2026-12-29",
        "count": 1,
        "verification_counts": {"human_verified": 1},
        "sources": [
            {"id": "canonical-record", "verification_level": "human_verified", "name": "Canonical value"}
        ],
    }
    mirror = {
        "schema": canonical["schema"],
        "state_code": "DE",
        "state_fips": "10",
        "as_of": "2026-12-26",
        "count": 2,
        "verification_counts": {"human_verified": 1, "listed": 1},
        "sources": [
            {"id": "canonical-record", "verification_level": "human_verified", "name": "Published old value"},
            {"id": "mirror-only-record", "verification_level": "listed", "name": "Restored mirror record"},
        ],
    }
    state = {
        "schema": "icare.state_package.v1",
        "state_code": "DE",
        "state_fips": "10",
        "as_of": "2026-12-29",
        "source_count": 1,
        "verification_counts": {"human_verified": 1},
    }
    delta = {
        "schema": "icare.sources_delta.v1",
        "state_code": "DE",
        "operation": "append_if_missing",
        "entries": [
            {"id": "delta-record", "verification_level": "listed", "name": "Delta record"}
        ],
    }
    (state_dir / "sources.json").write_text(json.dumps(canonical), encoding="utf-8")
    (published_dir / "sources.json").write_text(json.dumps(mirror), encoding="utf-8")
    counties = {
        "schema": "icare.state_package.counties.v2",
        "state_code": "DE",
        "state_fips": "10",
        "count": 1,
        "counties": [{"geoid": "10001", "state_fips": "10"}],
    }
    (state_dir / "state.json").write_text(json.dumps(state), encoding="utf-8")
    (state_dir / "counties.json").write_text(json.dumps(counties), encoding="utf-8")
    (state_dir / "sources_public_safety_delta.json").write_text(json.dumps(delta), encoding="utf-8")

    applied = subprocess.run(
        [sys.executable, str(SCRIPT), "--source-dir", str(source_dir),
         "--mirror-dir", str(mirror_dir), "--state", "DE", "--apply"],
        capture_output=True, text=True, check=False,
    )
    assert applied.returncode == 0, applied.stdout + applied.stderr
    result = json.loads((state_dir / "sources.json").read_text(encoding="utf-8"))
    state_result = json.loads((state_dir / "state.json").read_text(encoding="utf-8"))
    by_id = {row["id"]: row for row in result["sources"]}
    assert set(by_id) == {"canonical-record", "mirror-only-record", "delta-record"}
    assert by_id["canonical-record"]["name"] == "Canonical value"
    assert result["count"] == state_result["source_count"] == 3
    assert state_result["county_count"] == 1
    assert result["verification_counts"] == state_result["verification_counts"] == {
        "human_verified": 1, "listed": 2
    }
    assert "1 published-only rows restored" in applied.stdout
    assert "1 delta rows restored" in applied.stdout

    checked = subprocess.run(
        [sys.executable, str(SCRIPT), "--source-dir", str(source_dir),
         "--mirror-dir", str(mirror_dir), "--state", "DE"],
        capture_output=True, text=True, check=False,
    )
    assert checked.returncode == 0, checked.stdout + checked.stderr
