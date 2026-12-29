"""Snapshot refresh runner for Grant Matrix connectors (GitHub Actions).

Reads registry manifests (a JSON file or a directory of them), runs due
no-auth connectors, writes site/data/connectors/<source_id>.json snapshots
(+ .evidence.json), updates last_checked in a state file, and honestly
reports everything skipped as not-connected / not-due / error. Entries with
auth=api_key|manual|oauth (or no connector config) are never fetched and no
credentials are read.

Manifest entry shapes accepted (flat or nested under "connector"):
  {"id": "...", "connector_type": "grants_gov|openfema|generic_rest|"
   "generic_csv|generic_rss", "auth": "none", "feed_url": "...",
   "jurisdiction_code": "IN", "refresh_hours": 24,
   "params": {"keyword": "flood", "rows": 25, "state": "IN"},
   "list_path": "data.items", "field_map": {...}}
Canonical inference only: id "us-fed-grants-gov-search" -> grants_gov;
an id containing "openfema" -> openfema. Listed websites without connector
config are reported not-connected, never scraped.

Usage:
  python3 scripts/connectors/run_refresh.py --registry data/registry \
      --out-dir site/data/connectors [--state-file PATH] [--dry-run] [--force]
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

sys.path.insert(0, str(Path(__file__).resolve().parent))
from base import ConnectorError, utc_now_iso  # noqa: E402
from generic import GenericAdapter  # noqa: E402
from grants_gov import GrantsGovAdapter  # noqa: E402
from openfema import OpenFemaAdapter  # noqa: E402
from usaspending import USASpendingAdapter  # noqa: E402
from census_tigerweb import CensusTIGERwebAdapter  # noqa: E402

NO_AUTH = ("none", "no_auth", "public", "")
TYPE_ALIASES = {
    "grants_gov": "grants_gov", "grants.gov": "grants_gov", "grantsgov": "grants_gov",
    "openfema": "openfema", "fema": "openfema", "open_fema": "openfema",
    "usaspending": "usaspending", "usa_spending": "usaspending",
    "census": "census", "tigerweb": "census",
    "generic_rest": "generic_rest", "rest": "generic_rest", "json": "generic_rest",
    "generic_csv": "generic_csv", "csv": "generic_csv",
    "generic_rss": "generic_rss", "rss": "generic_rss", "atom": "generic_rss", "feed": "generic_rss",
    "manual": "manual", "manual_review": "manual",
}


# Files under data/registry/ that are NOT connector manifests: the research
# ledger, state-funding datasets, the registry index, and steward-agent
# rosters (agents/). Walking them as manifests inflates the report with
# phantom/duplicate entries and lets one malformed non-manifest file kill
# the whole scheduled refresh.
NON_MANIFEST_NAMES = {
    "connector-state.json", "refresh-report.json", "index.json",
    "source-ledger.json", "state-funding.json", "state-funding-source.json",
}
NON_MANIFEST_DIRS = {"agents"}


def load_entries(registry: Path, warnings: Optional[list] = None) -> list[dict]:
    if not registry.exists():
        raise ConnectorError(f"Registry path does not exist: {registry}")
    files = sorted(registry.rglob("*.json")) if registry.is_dir() else [registry]
    entries: list[dict] = []
    for path in files:
        if path.name in NON_MANIFEST_NAMES or path.name.endswith(".evidence.json"):
            continue
        if registry.is_dir() and NON_MANIFEST_DIRS.intersection(
                path.relative_to(registry).parts[:-1]):
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            # One unreadable manifest must not redden the whole run; it is
            # reported honestly as a warning and the rest still refresh.
            if warnings is not None:
                warnings.append({"path": str(path), "error": str(exc)})
                continue
            raise ConnectorError(f"Cannot read registry manifest {path}: {exc}") from exc
        if isinstance(data, list):
            entries.extend(e for e in data if isinstance(e, dict))
        elif isinstance(data, dict):
            for key in ("entries", "sources", "connectors", "items"):
                if isinstance(data.get(key), list):
                    entries.extend(e for e in data[key] if isinstance(e, dict))
                    break
            else:
                if data.get("id") or data.get("source_id"):
                    entries.append(data)
    return entries


def connector_config(entry: dict) -> dict:
    # Registry schema tristate.connector-registry.v1: "connector" is a string
    # (grants_gov|openfema|generic_rest|manual_review|census|usaspending|...)
    # with flat auth_type/refresh_hours/jurisdiction_code. Nested dict also ok.
    raw_connector = entry.get("connector")
    cfg = dict(raw_connector) if isinstance(raw_connector, dict) else {}
    if isinstance(raw_connector, str):
        cfg.setdefault("connector_type", raw_connector)
    for key in ("connector_type", "type", "auth", "auth_type", "feed_url", "list_path",
                "field_map", "params", "refresh_hours", "interval_hours", "agency", "format", "base_url"):
        if key in entry and key not in cfg:
            cfg[key] = entry[key]
    cfg["source_id"] = cfg.get("source_id") or entry.get("source_id") or entry.get("id")
    cfg.setdefault("jurisdiction_code", entry.get("jurisdiction_code") or entry.get("state") or "US")
    cfg["raw_connector_type"] = cfg.get("connector_type") or cfg.get("type")
    ctype = TYPE_ALIASES.get(str(cfg["raw_connector_type"] or "").lower())
    if not ctype:
        sid = str(cfg["source_id"] or "")
        if sid == "us-fed-grants-gov-search":
            ctype = "grants_gov"
        elif "openfema" in sid:
            ctype = "openfema"
    cfg["connector_type"] = ctype
    cfg["auth"] = str(cfg.get("auth") or cfg.get("auth_type") or "none").lower()
    return cfg


def build_adapter(cfg: dict):
    ctype, sid = cfg["connector_type"], str(cfg["source_id"])
    jurisdiction = str(cfg.get("jurisdiction_code") or "US")
    if ctype == "grants_gov":
        return GrantsGovAdapter(source_id=sid, jurisdiction_code=jurisdiction)
    if ctype == "openfema":
        return OpenFemaAdapter(source_id=sid, jurisdiction_code=jurisdiction)
    if ctype == "usaspending":
        return USASpendingAdapter(source_id=sid, base_url=cfg.get("base_url") or "https://api.usaspending.gov/api/v2/", jurisdiction_code=jurisdiction)
    if ctype == "census":
        return CensusTIGERwebAdapter(source_id=sid, base_url=cfg.get("base_url") or "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/", jurisdiction_code=jurisdiction)
    return GenericAdapter({**cfg, "source_id": sid})


def _parse_iso(value: Any) -> Optional[datetime]:
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None


def refresh(registry: Path, out_dir: Path, state_file: Path, dry_run: bool = False, force: bool = False) -> dict:
    load_warnings: list[dict] = []
    entries = load_entries(registry, warnings=load_warnings)
    if not entries:
        raise ConnectorError(
            f"No connector manifest entries found under {registry}; "
            "registry is unreadable or empty")
    state: dict = {}
    if state_file.exists():
        try:
            state = json.loads(state_file.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            state = {}  # corrupt state: re-check everything, report says so below
    report: dict[str, Any] = {
        "schema": "tristate.connector-refresh-report.v1",
        "ran_at": utc_now_iso(),
        "dry_run": dry_run,
        "ran": [], "skipped": [], "errors": [],
    }
    seen: set[str] = set()
    now = datetime.now(timezone.utc)
    for entry in entries:
        cfg = connector_config(entry)
        sid = str(cfg.get("source_id") or "(missing id)")
        ctype = cfg.get("connector_type")
        if sid in seen:
            report["skipped"].append({"source_id": sid, "reason": "duplicate source_id in registry; not overwritten"})
            continue
        seen.add(sid)
        if cfg["auth"] not in NO_AUTH or ctype in (None, "manual"):
            if cfg["auth"] not in NO_AUTH:
                reason = f"not-connected: auth={cfg['auth']!r} requires credentials/manual step; snapshot connectors read no credentials"
            elif ctype == "manual":
                reason = "not-connected: manual_review connector (listed/unavailable only; never scraped)"
            elif cfg.get("raw_connector_type"):
                reason = f"not-connected: connector {cfg['raw_connector_type']!r} is not run by this runner (grants_gov/openfema/generic_*, usaspending and census only)"
            else:
                reason = "not-connected: no connector_type in manifest (listed only)"
            report["skipped"].append({"source_id": sid, "reason": reason})
            continue
        if ctype.startswith("generic") and not cfg.get("feed_url"):
            report["skipped"].append({"source_id": sid, "reason": "not-connected: generic connector has no feed_url"})
            continue
        interval_h = float(cfg.get("refresh_hours") or cfg.get("interval_hours") or 24)
        last = _parse_iso((state.get(sid) or {}).get("last_checked"))
        if not force and last and now - last < timedelta(hours=interval_h):
            report["skipped"].append({"source_id": sid, "reason": f"not-due: last_checked {(state[sid])['last_checked']}, interval {interval_h}h"})
            continue
        if dry_run:
            report["ran"].append({"source_id": sid, "connector_type": ctype, "dry_run": True, "would_write": str(out_dir / f"{sid}.json")})
            continue
        try:
            adapter = build_adapter(cfg)
            records = adapter.run(cfg.get("params") or {}, out_dir=out_dir)
        except Exception as exc:  # per-connector honesty: record, keep going
            report["errors"].append({"source_id": sid, "connector_type": ctype, "error": str(exc)})
            state.setdefault(sid, {})["last_attempt"] = utc_now_iso()
            state[sid]["last_error"] = str(exc)
            continue
        state[sid] = {"last_checked": utc_now_iso(), "status": "ok", "record_count": len(records), "connector_type": ctype}
        report["ran"].append({"source_id": sid, "connector_type": ctype, "count": len(records), "snapshot": str(out_dir / f"{sid}.json")})
    report["source_status"] = []
    for item in report["ran"]:
        report["source_status"].append({
            "source_id": item["source_id"],
            "connector_type": item.get("connector_type"),
            "status": "DRY_RUN" if dry_run else "OK",
            "record_count": item.get("count"),
            "snapshot": item.get("snapshot") or item.get("would_write"),
        })
    for item in report["skipped"]:
        reason = item.get("reason", "")
        status = "NOT_DUE" if reason.startswith("not-due:") else ("DUPLICATE" if "duplicate source_id" in reason else "NOT_CONNECTED")
        report["source_status"].append({
            "source_id": item["source_id"], "status": status, "reason": reason,
        })
    for item in report["errors"]:
        report["source_status"].append({
            "source_id": item["source_id"], "connector_type": item.get("connector_type"),
            "status": "ERROR", "error": item.get("error"),
        })
    report["source_status"].sort(key=lambda item: item["source_id"])
    report["summary"] = {k: len(report[k]) for k in ("ran", "skipped", "errors")}
    report["load_warnings"] = load_warnings
    # Honest health: any connector error or unreadable manifest degrades the
    # run, but degradation is reported in the report/state, not by failing
    # the scheduled workflow (see exit_code_for_report).
    report["health"] = "degraded" if (report["errors"] or load_warnings) else "ok"
    if not dry_run:
        out_dir.mkdir(parents=True, exist_ok=True)
        state_file.parent.mkdir(parents=True, exist_ok=True)
        state_file.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
        (out_dir / "refresh-report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Run due no-auth Grant Matrix snapshot connectors")
    ap.add_argument("--registry", default="data/registry", help="Manifest JSON file or directory")
    ap.add_argument("--out-dir", default="site/data/connectors")
    ap.add_argument("--state-file", default=None, help="Default: <out-dir>/connector-state.json")
    ap.add_argument("--dry-run", action="store_true", help="Report what would run; fetch/write nothing")
    ap.add_argument("--force", action="store_true", help="Ignore refresh interval")
    args = ap.parse_args(argv)
    out_dir = Path(args.out_dir)
    state_file = Path(args.state_file) if args.state_file else out_dir / "connector-state.json"
    try:
        report = refresh(Path(args.registry), out_dir, state_file, dry_run=args.dry_run, force=args.force)
    except ConnectorError as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 2
    print(json.dumps(report, indent=2))
    if report["errors"] or report.get("load_warnings"):
        print(
            "WARNING: connector refresh degraded "
            f"(errors={len(report['errors'])}, "
            f"load_warnings={len(report.get('load_warnings') or [])}); "
            "see refresh-report.json / connector-state.json last_error",
            file=sys.stderr)
    return exit_code_for_report(report)


def exit_code_for_report(report: dict) -> int:
    """Exit code for a completed refresh run.

    A completed run that loaded the registry and wrote an honest report is
    a success (0) even when individual connectors errored. The previous
    rule (fail when errors exist and nothing ran) reddened every scheduled
    run in the common steady state: healthy connectors are not-due inside
    their refresh interval (6h/24h/168h) while the one due connector --
    e.g. a feed that has never succeeded, so it is always due -- errors.
    Worse, the red step blocked the manifest-rebuild and snapshot-commit
    steps, so state/report were never committed and the failure
    perpetuated itself. Connector errors stay fully visible in
    refresh-report.json (health="degraded", per-source ERROR status) and
    connector-state.json (last_error). Non-zero is reserved for total
    inability: registry missing/unreadable/empty (ConnectorError -> 2 in
    main) -- never for one dead feed.
    """
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
