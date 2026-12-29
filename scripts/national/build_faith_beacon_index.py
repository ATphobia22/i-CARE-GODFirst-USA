#!/usr/bin/env python3
"""Build the public national and per-jurisdiction faith/community Beacon indexes."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from build_community_provider_snapshot import STATE_FIPS_TO_CODE, build_faith_beacon_index


def write_state_beacon_packages(root: Path, national_index: dict[str, Any]) -> dict[str, Any]:
    """Write one deterministic Beacon package for every indexed jurisdiction.

    An empty package means no registered Beacon record was present in the
    reviewed source inputs; it does not mean that the jurisdiction has no
    services or organizations.
    """
    root = Path(root)
    if national_index.get("schema") != "icare.faith_beacons.v1":
        raise ValueError("National Beacon index schema is invalid")
    package_index_path = root / "site" / "data" / "state-packages" / "index.json"
    try:
        package_index = json.loads(package_index_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise RuntimeError("Canonical jurisdiction package index is missing or invalid") from error
    if package_index.get("schema") != "icare.state_packages.index.v1" or not isinstance(package_index.get("packages"), list):
        raise ValueError("Canonical jurisdiction package index schema is invalid")

    jurisdictions: dict[str, dict[str, str]] = {}
    seen_fips: set[str] = set()
    for record in package_index["packages"]:
        if not isinstance(record, dict):
            raise ValueError("Jurisdiction index contains a non-object entry")
        code = str(record.get("code") or "").upper()
        fips = str(record.get("fips") or "")
        name = " ".join(str(record.get("name") or "").split())
        if not re.fullmatch(r"[A-Z]{2}", code) or not re.fullmatch(r"\d{2}", fips) or not name:
            raise ValueError(f"Jurisdiction index entry is incomplete: {record!r}")
        if code in jurisdictions or fips in seen_fips:
            raise ValueError(f"Duplicate jurisdiction code or FIPS: {code}/{fips}")
        jurisdictions[code] = {"code": code, "fips": fips, "name": name}
        seen_fips.add(fips)

    reverse_fips = {code: fips for fips, code in STATE_FIPS_TO_CODE.items()}
    territory_names = {
        "AS": "American Samoa",
        "GU": "Guam",
        "MP": "Northern Mariana Islands",
        "VI": "U.S. Virgin Islands",
    }
    for code, name in territory_names.items():
        if code in jurisdictions:
            continue
        fips = reverse_fips.get(code)
        if not fips or fips in seen_fips:
            raise ValueError(f"Territory FIPS mapping is missing or duplicated: {code}")
        jurisdictions[code] = {"code": code, "fips": fips, "name": name}
        seen_fips.add(fips)

    for beacon in national_index.get("items", []):
        if not isinstance(beacon, dict):
            raise ValueError("National Beacon index contains a non-object record")
        code = str(beacon.get("state") or "").upper()
        if not re.fullmatch(r"[A-Z]{2}", code):
            raise ValueError(f"Beacon record has invalid jurisdiction code: {code!r}")
        if code not in jurisdictions:
            fips = reverse_fips.get(code)
            if not fips:
                raise ValueError(f"Beacon record references unknown jurisdiction: {code}")
            jurisdictions[code] = {"code": code, "fips": fips, "name": code}

    by_state: dict[str, list[dict[str, Any]]] = {code: [] for code in jurisdictions}
    for beacon in national_index.get("items", []):
        by_state[str(beacon["state"]).upper()].append(beacon)

    as_of = str(package_index.get("as_of") or national_index.get("as_of") or "")
    output_dir = root / "site" / "data" / "care" / "beacons-by-state"
    output_dir.mkdir(parents=True, exist_ok=True)
    manifest_entries = []
    total_beacons = 0
    for code, jurisdiction in sorted(jurisdictions.items()):
        records = sorted(by_state[code], key=lambda item: (str(item.get("category") or ""), str(item.get("name") or "").casefold(), str(item.get("id") or "")))
        status = "OBSERVED" if records else "NO_REGISTERED_BEACONS"
        package = {
            "schema": "icare.state_beacon_package.v1",
            "state_code": code,
            "state_fips": jurisdiction["fips"],
            "jurisdiction_name": jurisdiction["name"],
            "as_of": as_of or None,
            "status": status,
            "status_meaning": (
                "One or more source-backed Beacon records are present; this is not proof of current services, availability, coverage, or eligibility."
                if records else
                "No Beacon records were found in the currently registered source inputs; this is not evidence that the jurisdiction has no services or organizations."
            ),
            "source_policy": national_index.get("source_policy"),
            "faith_participation_policy": "VOLUNTARY_ONLY",
            "service_access_policy": "NO_RELIGIOUS_TEST_OR_WORSHIP_REQUIREMENT",
            "count": len(records),
            "beacons": records,
        }
        target = output_dir / (code + ".json")
        target.write_text(json.dumps(package, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        total_beacons += len(records)
        manifest_entries.append({
            "code": code,
            "fips": jurisdiction["fips"],
            "name": jurisdiction["name"],
            "status": status,
            "count": len(records),
            "path": "data/care/beacons-by-state/" + code + ".json",
        })

    manifest = {
        "schema": "icare.state_beacon_packages.index.v1",
        "as_of": as_of or None,
        "jurisdiction_count": len(manifest_entries),
        "beacon_count": total_beacons,
        "status_policy": "NO_REGISTERED_BEACONS is a source-coverage statement, never an assertion that no services exist.",
        "national_index": "data/care/faith-beacons.json",
        "jurisdictions": manifest_entries,
    }
    (output_dir / "index.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    expected = {entry["code"] + ".json" for entry in manifest_entries} | {"index.json"}
    for stale in output_dir.glob("*.json"):
        if stale.name not in expected:
            stale.unlink()
    return manifest


def main() -> int:
    root = Path(__file__).resolve().parents[2]
    output = root / "site" / "data" / "care" / "faith-beacons.json"
    document = build_faith_beacon_index(root)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(document, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    manifest = write_state_beacon_packages(root, document)
    print(json.dumps({
        "national": document["counts"],
        "state_packages": {
            "jurisdictions": manifest["jurisdiction_count"],
            "beacons": manifest["beacon_count"],
        },
    }, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
