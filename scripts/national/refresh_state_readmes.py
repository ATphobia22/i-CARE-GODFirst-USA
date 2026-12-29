#!/usr/bin/env python3
"""Refresh every state README with source-backed national geography and faith coverage."""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
SOURCE_DIR = ROOT / "data" / "states"
NATIONAL_DIR = ROOT / "site" / "data" / "national"
STATE_INDEX = ROOT / "site" / "data" / "state-packages" / "index.json"
FAITH_DIR = ROOT / "site" / "data" / "care" / "beacons-by-state"
START = "<!-- BEGIN GENERATED NATIONAL GEOGRAPHY AND FAITH COVERAGE -->"
END = "<!-- END GENERATED NATIONAL GEOGRAPHY AND FAITH COVERAGE -->"


def read_json(path: Path) -> dict[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except OSError as exc:
        raise ValueError(f"Cannot read {path}: {exc}") from exc
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON in {path}: {exc}") from exc
    if not isinstance(value, dict):
        raise ValueError(f"Expected a JSON object in {path}")
    return value


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def render_section(code: str, state: dict[str, Any], national_manifest: dict[str, Any], national_dir: Path, faith_dir: Path) -> str:
    fips = str(state.get("state_fips") or "")
    state_name = str(state.get("name") or code)
    require(re.fullmatch(r"\d{2}", fips) is not None, f"{code}: invalid state FIPS")
    require(national_manifest.get("status") == "AVAILABLE", "National Census geography is not AVAILABLE")
    source_name = str(national_manifest.get("source") or "")
    vintage_match = re.search(r"\b(20\d{2})\b", source_name)
    require(vintage_match is not None, "National geography source has no recognizable vintage")
    vintage = int(vintage_match.group(1))

    shards: dict[str, dict[str, Any]] = {}
    layer_specs = (
        ("counties", "counties"),
        ("places", "places"),
        ("county_subdivisions", "subdivisions"),
    )
    for label, filename in layer_specs:
        path = national_dir / fips / f"{filename}.json"
        shard = read_json(path)
        require(shard.get("kind") == filename, f"{code}: {filename} shard kind mismatch")
        require(str(shard.get("state_geoid") or "") == fips, f"{code}: {filename} shard state mismatch")
        records = shard.get("records")
        require(isinstance(records, list), f"{code}: {filename} shard records missing")
        require(shard.get("count") == len(records), f"{code}: {filename} count mismatch")
        require(int(shard.get("source", {}).get("vintage", 0)) == vintage, f"{code}: {filename} vintage mismatch")
        require(str(shard.get("as_of") or "") == str(national_manifest.get("as_of") or ""), f"{code}: {filename} as_of mismatch")
        seen: set[str] = set()
        for record in records:
            require(isinstance(record, dict), f"{code}: non-object record in {filename}")
            geoid = str(record.get("geoid") or "")
            expected_length = {"counties": 5, "places": 7, "subdivisions": 10}[filename]
            require(len(geoid) == expected_length and geoid.isdigit(), f"{code}: invalid GEOID {geoid!r}")
            require(geoid.startswith(fips), f"{code}: GEOID outside jurisdiction {geoid}")
            require(str(record.get("state_geoid") or "") == fips, f"{code}: {geoid} state GEOID mismatch")
            require(geoid not in seen, f"{code}: duplicate GEOID {geoid}")
            seen.add(geoid)
            if filename == "subdivisions":
                require(str(record.get("county_geoid") or "") == geoid[:5], f"{code}: subdivision parent county mismatch")
            elif filename == "places":
                require(record.get("parent_geoid") == fips, f"{code}: place parent must remain state")
                require(record.get("county_geoid") is None, f"{code}: unsupported place county assignment")
                require(record.get("county_assignment") == "UNAVAILABLE", f"{code}: place county assignment must remain UNAVAILABLE")
            else:
                require(str(record.get("parent_geoid") or "") == fips, f"{code}: county parent mismatch")
        shards[label] = {"count": len(records), "as_of": str(shard["as_of"])}

    faith_path = faith_dir / f"{code}.json"
    faith = read_json(faith_path)
    require(faith.get("schema") == "icare.state_beacon_package.v1", f"{code}: faith package schema mismatch")
    require(str(faith.get("state_code") or "") == code, f"{code}: faith package state mismatch")
    require(str(faith.get("state_fips") or "") == fips, f"{code}: faith package FIPS mismatch")
    require(faith.get("faith_participation_policy") == "VOLUNTARY_ONLY", f"{code}: faith participation policy mismatch")
    require(faith.get("service_access_policy") == "NO_RELIGIOUS_TEST_OR_WORSHIP_REQUIREMENT", f"{code}: service access policy mismatch")
    beacons = faith.get("beacons")
    require(isinstance(beacons, list) and faith.get("count") == len(beacons), f"{code}: faith Beacon count mismatch")
    churches = [item for item in beacons if isinstance(item, dict) and item.get("category") == "church"]
    map_eligible_churches = [
        item for item in churches
        if item.get("map_eligible") is True and item.get("location_precision") == "SOURCE_COORDINATES"
    ]

    county_count = shards["counties"]["count"]
    place_count = shards["places"]["count"]
    subdivision_count = shards["county_subdivisions"]["count"]
    as_of = shards["counties"]["as_of"]
    require(state.get("county_count") == county_count, f"{code}: state profile county_count does not match Census shard")
    current = vintage >= 2026
    status = "CURRENT" if current else "STALE"
    faith_status = "PARTIAL_NOT_COMPREHENSIVE"

    return f"""{START}
## National geography and local faith coverage

**Census geography status:** {status}  
**Source:** {source_name}  
**Vintage:** {vintage}  
**Source snapshot date:** {as_of}

| Geographic layer | Source-backed records |
| --- | ---: |
| Counties and county equivalents | {county_count} |
| Census places | {place_count} |
| Census county subdivisions | {subdivision_count} |

The county layer includes counties and county equivalents. Census places can
include incorporated municipalities and census-designated places (CDPs); a
CDP is statistical geography, not an incorporated city. County subdivisions
may represent minor civil divisions, census county divisions, or other
statistical entities; not every subdivision is a governmental township.
Only call a place an incorporated city or a subdivision a township when a
separate authoritative state or local source verifies that legal status.

A Census place GEOID does not encode a county, and a place may cross county
boundaries. Place-to-county assignment therefore remains **UNAVAILABLE**
until a separate authoritative crosswalk is validated. County seats also
remain **UNAVAILABLE** unless verified from a separate authoritative source.

## Church and faith-community coverage

**Directory status:** {faith_status}  
**Registered organization records:** {len(beacons)}  
**Records categorized as church:** {len(churches)}  
**Church records with source address and coordinates:** {len(map_eligible_churches)}  
**Local congregation directory completeness:** **NOT VERIFIED**

These are registered source records, not a comprehensive census of local
congregations. A diocese, denomination, conference, or statewide association
is not a local church facility. A map-eligible record only means that the
source package included a physical address and coordinates; it does not
establish current operating status, hours, services, referral acceptance, or
eligibility. Verify those facts with the local congregation before relying
on them.

Faith participation is voluntary. No resident may be required to worship,
pray, receive religious instruction, or disclose religious identity to
receive assistance. Missing local records mean **UNAVAILABLE**, not that no
church or service exists in {state_name}.

Generated layer paths:
- Counties: `site/data/national/{fips}/counties.json`
- Census places: `site/data/national/{fips}/places.json`
- County subdivisions: `site/data/national/{fips}/subdivisions.json`
- Faith/community Beacons: `site/data/care/beacons-by-state/{code}.json`
{END}"""


def update_readme(path: Path, section: str, vintage: int) -> bool:
    original = path.read_text(encoding="utf-8")
    content = original
    content = content.replace(
        "Census 2024 Gazetteer",
        f"Census Gazetteer (current vintage: {vintage})",
    )
    content = content.replace(
        "2024 Gazetteer",
        f"Gazetteer vintage {vintage}",
    )
    content = re.sub(
        r"(?im)^.*NOT PUSHED.*staged.*(?:\n|$)",
        "Published in the canonical repository; current source vintage is shown in the generated section below.\n",
        content,
    )
    pattern = re.compile(
        re.escape(START) + r".*?" + re.escape(END),
        flags=re.DOTALL,
    )
    if pattern.search(content):
        content = pattern.sub(section.rstrip(), content)
    else:
        content = content.rstrip() + "\n\n" + section.rstrip() + "\n"
    if content == original:
        return False
    temporary = path.with_name(path.name + ".tmp")
    try:
        temporary.write_text(content, encoding="utf-8")
        os.replace(temporary, path)
    finally:
        if temporary.exists():
            temporary.unlink()
    return True


def build(root: Path = ROOT) -> dict[str, int]:
    source_dir = root / "data" / "states"
    national_dir = root / "site" / "data" / "national"
    faith_dir = root / "site" / "data" / "care" / "beacons-by-state"
    index = read_json(root / "site" / "data" / "state-packages" / "index.json")
    national_manifest = read_json(national_dir / "manifest.json")
    packages = index.get("packages")
    require(isinstance(packages, list) and len(packages) == 52, "Expected exactly 52 state/jurisdiction packages")
    require({str(item.get("code") or "") for item in packages} == {
        "AK","AL","AR","AZ","CA","CO","CT","DC","DE","FL","GA","HI","IA","ID","IL","IN","KS","KY","LA","MA","MD","ME","MI","MN","MO","MS","MT","NC","ND","NE","NH","NJ","NM","NV","NY","OH","OK","OR","PA","PR","RI","SC","SD","TN","TX","UT","VA","VT","WA","WI","WV","WY"
    }, "State package index must contain the 50 states, DC, and PR")

    changed = 0
    vintage_text = re.search(r"\b(20\d{2})\b", str(national_manifest.get("source") or ""))
    require(vintage_text is not None, "National geography manifest has no source vintage")
    vintage = int(vintage_text.group(1))
    for package in sorted(packages, key=lambda row: str(row.get("code") or "")):
        code = str(package.get("code") or "")
        state_path = source_dir / code / "state.json"
        state = read_json(state_path)
        require(str(state.get("state_code") or "") == code, f"{code}: canonical state profile mismatch")
        section = render_section(code, state, national_manifest, national_dir, faith_dir)
        readme_path = source_dir / code / "README.md"
        require(readme_path.is_file(), f"{code}: state README is missing")
        changed += int(update_readme(readme_path, section, vintage))
    return {"jurisdictions": len(packages), "readmes_updated": changed, "vintage": vintage}


def main() -> int:
    try:
        result = build()
    except (OSError, ValueError) as exc:
        print(f"state README refresh failed: {exc}", file=sys.stderr)
        return 1
    print(
        f"refreshed geography and faith coverage in {result['jurisdictions']} "
        f"state READMEs ({result['readmes_updated']} changed; Census {result['vintage']})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
