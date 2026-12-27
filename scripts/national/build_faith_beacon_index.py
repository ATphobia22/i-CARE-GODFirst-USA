#!/usr/bin/env python3
"""Build the public national faith and community beacon index."""
from __future__ import annotations

import json
from pathlib import Path

from build_community_provider_snapshot import build_faith_beacon_index


def main() -> int:
    root = Path(__file__).resolve().parents[2]
    output = root / "site" / "data" / "care" / "faith-beacons.json"
    document = build_faith_beacon_index(root)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(document, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps(document["counts"], sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
