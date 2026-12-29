"""Regression tests for the repository-relative state-package builder."""
from __future__ import annotations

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
    assert "3222 counties" in result.stdout
    assert "2112 sources" in result.stdout
    assert "156 SHA-256 entries" in result.stdout


def test_reconciliation_retains_legacy_public_records_and_canonical_rows_win(tmp_path: Path) -> None:
    import importlib.util

    spec = importlib.util.spec_from_file_location("state_package_builder", BUILDER)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    canonical = {
        "schema": "icare.state_package.sources.v1",
        "state_code": "IN",
        "state_fips": "18",
        "as_of": "2026-12-29",
        "sources": [
            {
                "id": "canonical-shared",
                "name": "Canonical organization name",
                "category": "food_bank",
                "url": "https://canonical.example.org/",
                "verification_level": "human_verified",
            },
            {
                "id": "canonical-only",
                "name": "New canonical organization",
                "category": "community_center",
                "url": "https://new.example.org/",
                "verification_level": "connected",
            },
        ],
        "retired_source_ids": ["legacy-retired"],
    }
    published = {
        "schema": "icare.state_package.sources.v1",
        "state_code": "IN",
        "state_fips": "18",
        "count": 3,
        "verification_counts": {"human_verified": 1, "connected": 1, "listed": 1},
        "sources": [
            {
                "id": "canonical-shared",
                "name": "Stale published name",
                "category": "food_bank",
                "url": "https://canonical.example.org/",
                "verification_level": "listed",
            },
            {
                "id": "legacy-retained",
                "name": "Previously published local pantry",
                "category": "food_bank",
                "url": "https://legacy.example.org/",
                "verification_level": "human_verified",
                "address": "100 Public Way",
                "notes": "Existing public record and provenance note.",
            },
            {
                "id": "legacy-retired",
                "name": "Explicitly retired source",
                "category": "food_bank",
                "url": "https://retired.example.org/",
                "verification_level": "connected",
            },
        ],
    }
    published_path = tmp_path / "published-sources.json"
    published_path.write_text(json.dumps(published), encoding="utf-8")

    merged = module.reconcile_published_sources("IN", canonical, published_path)
    by_id = {row["id"]: row for row in merged["sources"]}

    assert set(by_id) == {"canonical-shared", "canonical-only", "legacy-retained"}
    assert by_id["canonical-shared"]["name"] == "Canonical organization name"
    retained = by_id["legacy-retained"]
    assert retained["name"] == "Previously published local pantry"
    assert retained["address"] == "100 Public Way"
    assert retained["notes"] == "Existing public record and provenance note."
    assert retained["verification_level"] == "listed"
    assert retained["prior_verification_level"] == "human_verified"
    assert retained["record_lineage"] == "LEGACY_PUBLISHED_SNAPSHOT_RETAINED"
    assert retained["source_freshness"] == "NOT_RECONFIRMED"
    assert merged["count"] == 3
    assert merged["verification_counts"] == {"connected": 1, "listed": 1, "human_verified": 1}
    assert merged["retired_source_ids"] == ["legacy-retired"]

    published_path.write_text(json.dumps(merged), encoding="utf-8")
    repeated = module.reconcile_published_sources("IN", canonical, published_path)
    assert repeated == merged


def test_reconciliation_fails_closed_on_duplicate_or_cross_jurisdiction_legacy_ids(tmp_path: Path) -> None:
    import importlib.util
    import pytest

    spec = importlib.util.spec_from_file_location("state_package_builder", BUILDER)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    canonical = {
        "schema": "icare.state_package.sources.v1",
        "state_code": "IN",
        "state_fips": "18",
        "sources": [],
    }
    published_path = tmp_path / "published-sources.json"
    published_path.write_text(json.dumps({
        "schema": "icare.state_package.sources.v1",
        "state_code": "OH",
        "state_fips": "39",
        "sources": [],
    }), encoding="utf-8")
    with pytest.raises(ValueError, match="state_code mismatch"):
        module.reconcile_published_sources("IN", canonical, published_path)

    published_path.write_text(json.dumps({
        "schema": "icare.state_package.sources.v1",
        "state_code": "IN",
        "state_fips": "18",
        "sources": [
            {"id": "duplicate", "verification_level": "listed"},
            {"id": "duplicate", "verification_level": "listed"},
        ],
    }), encoding="utf-8")
    with pytest.raises(ValueError, match="duplicate source id"):
        module.reconcile_published_sources("IN", canonical, published_path)
