from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOME = (ROOT / "site/index.html").read_text(encoding="utf-8")
DASHBOARD = (ROOT / "site/dashboard.html").read_text(encoding="utf-8")
WORKFLOW = (ROOT / ".github/workflows/state-boundary-onboard.yml").read_text(encoding="utf-8")
SERVICE_WORKER = (ROOT / "site/service-worker.js").read_text(encoding="utf-8")


def test_home_and_dashboard_share_the_verified_county_polygon_explorer():
    assert HOME == DASHBOARD
    assert 'id="lyrCounties"' in HOME
    assert 'data/county-boundaries/' in HOME
    assert 'new DecompressionStream("gzip")' in HOME
    assert 'crypto.subtle.digest("SHA-256",compressed)' in HOME
    assert 'window.GODFirstPlaceState.setPlace({geoid,type:"county"' in HOME
    assert "County polygon geometry is unavailable" in HOME
    assert "County boundaries provide geographic context only; they do not prove service coverage" in HOME
    assert "County boundary SHA-256 verification failed" in HOME


def test_state_boundary_rollout_creates_independent_reviewable_state_branches():
    assert "workflow_dispatch:" in WORKFLOW
    assert 'default: "MISSING_STATES"' in WORKFLOW
    assert 'BRANCH="state/$STATE"' in WORKFLOW
    assert "Pull request creation is performed by the authorized repository integration" in WORKFLOW
    assert "git push origin \"origin/$BRANCH:refs/heads/archive/$STATE-pre-tiger-$GITHUB_RUN_ID\"" in WORKFLOW
    assert "git push --force-with-lease --set-upstream origin \"$BRANCH\"" in WORKFLOW
    assert "tl_2026_us_county.zip" in WORKFLOW
    assert "compile_county_boundaries.py" in WORKFLOW


def test_boundary_explorer_cache_version_is_current():
    assert 'const CACHE="icare-godfirst-usa-v44"' in SERVICE_WORKER

def test_missing_state_rollout_targets_all_and_only_the_fifty_states():
    import re

    match = re.search(r'state_codes = set\("""(.*?)"""\.split\(\)\)', WORKFLOW, re.S)
    assert match is not None
    codes = match.group(1).split()
    assert len(codes) == 50
    assert len(set(codes)) == 50
    assert "DC" not in codes
    assert "PR" not in codes
    assert 'inputs.states || \'MISSING_STATES\'' in WORKFLOW
    assert "branches: [main]" in WORKFLOW
    assert "MISSING_STATES" in WORKFLOW
