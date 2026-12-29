"""Regression tests for the repository-relative state-package builder."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BUILDER = ROOT / "scripts" / "national" / "build_state_packages.py"


def test_state_package_builder_uses_repository_data_by_default() -> None:
    source = BUILDER.read_text(encoding="utf-8")
    assert "Path.home()" not in source
    assert "workspace/projects/" not in source
    assert 'ROOT / "data" / "states"' in source
    assert 'ROOT / "site" / "data" / "state-packages"' in source


def test_state_package_builder_check_mode_validates_all_public_mirrors() -> None:
    result = subprocess.run(
        [sys.executable, str(BUILDER), "--check"],
        cwd=ROOT,
        check=False,
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert "validated 52 jurisdiction packages" in result.stdout
    index = json.loads((ROOT / "site" / "data" / "state-packages" / "index.json").read_text(encoding="utf-8"))
    manifest = json.loads((ROOT / "site" / "data" / "state-packages" / "manifest.json").read_text(encoding="utf-8"))
    assert f"{sum(item['county_count'] for item in index['packages'])} counties" in result.stdout
    assert f"{sum(item['source_count'] for item in index['packages'])} sources" in result.stdout
    assert f"{len(manifest['sha256'])} SHA-256 entries" in result.stdout
