#!/usr/bin/env python3
"""Verify public Beacon websites and publish only currently reachable sites.

A successful check proves only that the official URL served readable website
content at check time. It does not prove services, capacity, intake, eligibility,
or the continued operation of a physical facility.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlparse

USER_AGENT = "i-CARE-GODFirst-USA-BeaconWebsiteVerifier/1.0 (+https://github.com/ATphobia22/i-CARE-GODFirst-USA)"
READ_LIMIT = 65536
DEFAULT_TIMEOUT = 12.0
DEFAULT_WORKERS = 16


def check_website(
    url: str,
    timeout: float = DEFAULT_TIMEOUT,
    opener: Callable[..., Any] = urllib.request.urlopen,
) -> dict[str, Any]:
    """GET an HTTPS website and require a successful, non-empty textual page."""
    parsed = urlparse(str(url or "").strip())
    if (
        parsed.scheme.lower() != "https"
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
        or parsed.hostname.lower() in {"localhost", "127.0.0.1", "::1"}
    ):
        return {
            "status": "INVALID_URL",
            "http_status": None,
            "final_url": None,
            "content_type": None,
        }

    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Cache-Control": "no-cache",
            "Pragma": "no-cache",
        },
        method="GET",
    )
    try:
        with opener(request, timeout=timeout) as response:
            status = int(response.getcode() if hasattr(response, "getcode") else response.status)
            final_url = response.geturl() if hasattr(response, "geturl") else url
            headers = response.headers
            content_type = (
                headers.get_content_type()
                if hasattr(headers, "get_content_type")
                else str(headers.get("Content-Type", "")).split(";", 1)[0].strip().lower()
            )
            payload = response.read(READ_LIMIT)
    except urllib.error.HTTPError as error:
        status = "ACCESS_RESTRICTED" if int(error.code) in {401, 403, 429, 509} else "HTTP_ERROR"
        return {
            "status": status,
            "http_status": int(error.code),
            "final_url": error.geturl() or url,
            "content_type": error.headers.get_content_type() if error.headers else None,
        }
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as error:
        reason = "TIMEOUT" if isinstance(error, TimeoutError) or "timed out" in str(error).lower() else "NETWORK_ERROR"
        return {
            "status": reason,
            "http_status": None,
            "final_url": None,
            "content_type": None,
            "error": str(error)[:300],
        }

    if urlparse(str(final_url)).scheme.lower() != "https":
        result_status = "INSECURE_REDIRECT"
    elif status in {401, 403, 429, 509}:
        result_status = "ACCESS_RESTRICTED"
    elif status < 200 or status >= 400:
        result_status = "HTTP_ERROR"
    elif content_type not in {"text/html", "application/xhtml+xml", "text/plain"}:
        result_status = "NON_HTML"
    elif not payload or not payload.decode("utf-8", errors="replace").strip():
        result_status = "EMPTY_RESPONSE"
    else:
        result_status = "REACHABLE"
    return {
        "status": result_status,
        "http_status": status,
        "final_url": final_url,
        "content_type": content_type or None,
    }


def _utc_timestamp(value: str | None = None) -> str:
    if value:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            raise ValueError("checked_at must include a timezone")
        return parsed.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def build_documents(
    records: list[dict[str, Any]],
    checked_at: str,
    checker: Callable[..., dict[str, Any]] = check_website,
    max_workers: int = DEFAULT_WORKERS,
    overrides: list[dict[str, Any]] | None = None,
    previous_published: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return a verified publication list and a complete auditable check report."""
    if not isinstance(records, list):
        raise ValueError("Beacon source items must be an array")
    timestamp = _utc_timestamp(checked_at)
    unique_urls = sorted({
        str(item.get("url") or "").strip()
        for item in records
        if isinstance(item, dict) and str(item.get("url") or "").strip()
    })
    results: dict[str, dict[str, Any]] = {}
    with ThreadPoolExecutor(max_workers=max(1, min(int(max_workers), 32))) as executor:
        futures = {executor.submit(checker, url): url for url in unique_urls}
        for future in as_completed(futures):
            url = futures[future]
            try:
                result = future.result()
                if not isinstance(result, dict) or result.get("status") not in {
                    "REACHABLE", "INVALID_URL", "HTTP_ERROR", "NON_HTML",
                    "EMPTY_RESPONSE", "TIMEOUT", "NETWORK_ERROR", "INSECURE_REDIRECT", "ACCESS_RESTRICTED",
                }:
                    raise ValueError("website checker returned an invalid result")
                results[url] = result
            except Exception as error:
                results[url] = {
                    "status": "CHECK_ERROR",
                    "http_status": None,
                    "final_url": None,
                    "content_type": None,
                    "error": str(error)[:300],
                }

    checked_time = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
    valid_overrides: dict[str, dict[str, Any]] = {}
    for override in overrides or []:
        if not isinstance(override, dict):
            continue
        identifier = str(override.get("id") or "")
        method = str(override.get("method") or "")
        status = str(override.get("status") or "")
        checked_at = str(override.get("checked_at") or "")
        if not identifier or method not in {"independent_browser_fetch", "official_directory_listing", "search_indexed_official_page"}:
            continue
        if status not in {"REACHABLE", "DIRECTORY_CONFIRMED", "OFFICIAL_PAGE_CONFIRMED"}:
            continue
        try:
            override_time = datetime.fromisoformat(checked_at.replace("Z", "+00:00"))
        except ValueError:
            continue
        age = checked_time - override_time
        if age.total_seconds() < 0 or age.total_seconds() > 72 * 60 * 60:
            continue
        valid_overrides[identifier] = override

    previous_by_id: dict[str, dict[str, Any]] = {}
    previous_items = previous_published.get("items", []) if isinstance(previous_published, dict) else []
    if isinstance(previous_items, list):
        for previous in previous_items:
            if isinstance(previous, dict) and previous.get("id") and previous.get("url"):
                previous_by_id[str(previous["id"])] = previous

    report_items: list[dict[str, Any]] = []
    published_items: list[dict[str, Any]] = []
    counts: dict[str, int] = {}
    for source in records:
        if not isinstance(source, dict):
            continue
        url = str(source.get("url") or "").strip()
        result = results.get(url, {
            "status": "INVALID_URL", "http_status": None,
            "final_url": None, "content_type": None,
        })
        verification_method = "http_get"
        website_checked_at = timestamp
        evidence_url = None
        last_check_status = None
        last_check_at = None
        identifier = str(source.get("id") or "")
        override = valid_overrides.get(identifier)
        if result["status"] not in {"REACHABLE", "ACCESS_RESTRICTED"} and override and override.get("url") == url:
            result = {
                "status": override["status"],
                "http_status": None,
                "final_url": url,
                "content_type": "text/html",
            }
            verification_method = str(override["method"])
            website_checked_at = str(override["checked_at"])
            evidence_url = str(override.get("evidence_url") or "") or None
        elif result["status"] in {"TIMEOUT", "NETWORK_ERROR", "CHECK_ERROR"} or (
            result["status"] == "HTTP_ERROR" and int(result.get("http_status") or 0) >= 500
        ):
            previous = previous_by_id.get(identifier)
            if previous and previous.get("url") == url and previous.get("website_status") in {
                "REACHABLE", "DIRECTORY_CONFIRMED", "OFFICIAL_PAGE_CONFIRMED"
            }:
                try:
                    previous_time = datetime.fromisoformat(str(previous.get("website_checked_at") or "").replace("Z", "+00:00"))
                    age_seconds = (checked_time - previous_time).total_seconds()
                except ValueError:
                    age_seconds = -1
                if 0 <= age_seconds <= 72 * 60 * 60:
                    last_check_status = str(result["status"])
                    last_check_at = timestamp
                    website_checked_at = previous_time.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
                    evidence_url = str(previous.get("website_evidence_url") or previous.get("website_final_url") or url)
                    result = {
                        "status": "LAST_KNOWN_GOOD",
                        "http_status": result.get("http_status"),
                        "final_url": previous.get("website_final_url") or url,
                        "content_type": previous.get("website_content_type") or "text/html",
                    }
                    verification_method = "last_known_good_within_72h"
        row = dict(source)
        row.update({
            "website_status": result["status"],
            "website_http_status": result.get("http_status"),
            "website_final_url": result.get("final_url"),
            "website_content_type": result.get("content_type"),
            "website_checked_at": website_checked_at,
            "website_verification_method": verification_method,
            "website_evidence_url": evidence_url,
            "website_last_check_status": last_check_status,
            "website_last_check_at": last_check_at,
        })
        counts[result["status"]] = counts.get(result["status"], 0) + 1
        report_items.append(row)
        if result["status"] in {"REACHABLE", "ACCESS_RESTRICTED", "DIRECTORY_CONFIRMED", "OFFICIAL_PAGE_CONFIRMED", "LAST_KNOWN_GOOD"}:
            published_items.append(row)

    published_items.sort(key=lambda row: (
        str(row.get("state") or ""),
        str(row.get("category") or ""),
        str(row.get("name") or "").casefold(),
        str(row.get("id") or ""),
    ))
    report_items.sort(key=lambda row: (
        str(row.get("state") or ""),
        str(row.get("category") or ""),
        str(row.get("name") or "").casefold(),
        str(row.get("id") or ""),
    ))
    published = {
        "schema": "icare.faith_beacons.website_verified.v1",
        "as_of": timestamp,
        "publication_policy": "Registered Beacon records are published when their HTTPS website serves readable page content, returns an access-control response from the live host, has a recent independent official-page confirmation, or has a prior successful check within a 72-hour grace period after a transient timeout/network/server error. Last-known-good records are explicitly labeled and are not represented as a successful current check.",
        "service_status_notice": "Website status does not verify service availability, hours, capacity, intake, eligibility, or physical-site operation. LAST_KNOWN_GOOD means the latest check failed transiently and the last successful check is no more than 72 hours old.",
        "counts": {
            "items": len(published_items),
            "checked": len(records),
            "excluded": len(records) - len(published_items),
            "reachable": sum(1 for row in published_items if row["website_status"] == "REACHABLE"),
            "access_restricted": sum(1 for row in published_items if row["website_status"] == "ACCESS_RESTRICTED"),
            "external_verified": sum(1 for row in published_items if row["website_verification_method"] == "independent_browser_fetch"),
            "directory_confirmed": sum(1 for row in published_items if row["website_status"] == "DIRECTORY_CONFIRMED"),
            "official_page_confirmed": sum(1 for row in published_items if row["website_status"] == "OFFICIAL_PAGE_CONFIRMED"),
            "last_known_good": sum(1 for row in published_items if row["website_status"] == "LAST_KNOWN_GOOD"),
        },
        "items": published_items,
    }
    report = {
        "schema": "icare.faith_beacons.website_verification.v1",
        "as_of": timestamp,
        "source": "site/data/care/faith-beacons.json",
        "policy": "Website publication status is evidence of a live page, access-controlled host, or recent independent official-directory confirmation only; it is not evidence of service availability or eligibility.",
        "counts": {
            "checked": len(report_items),
            "unique_websites": len(unique_urls),
            "reachable": counts.get("REACHABLE", 0),
            "access_restricted": counts.get("ACCESS_RESTRICTED", 0),
            "published": len(published_items),
            "excluded": len(report_items) - len(published_items),
            "external_verified": sum(1 for row in published_items if row["website_verification_method"] == "independent_browser_fetch"),
            "directory_confirmed": counts.get("DIRECTORY_CONFIRMED", 0),
            "official_page_confirmed": counts.get("OFFICIAL_PAGE_CONFIRMED", 0),
            "last_known_good": counts.get("LAST_KNOWN_GOOD", 0),
            **counts,
        },
        "items": report_items,
    }
    return published, report


def main() -> int:
    root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=root / "site/data/care/faith-beacons.json")
    parser.add_argument("--output", type=Path, default=root / "site/data/care/verified-beacons.json")
    parser.add_argument("--report", type=Path, default=root / "site/data/care/website-verification.json")
    parser.add_argument("--timeout", type=float, default=DEFAULT_TIMEOUT)
    parser.add_argument("--workers", type=int, default=DEFAULT_WORKERS)
    args = parser.parse_args()

    try:
        source = json.loads(args.input.read_text(encoding="utf-8"))
        if source.get("schema") != "icare.faith_beacons.v1" or not isinstance(source.get("items"), list):
            raise ValueError("Input does not match icare.faith_beacons.v1")
        # Keep all requests bounded and avoid untrusted source values becoming network targets.
        if args.timeout <= 0 or args.timeout > 60 or args.workers < 1 or args.workers > 32:
            raise ValueError("timeout must be 0-60 seconds and workers must be 1-32")
        def bounded_checker(url: str) -> dict[str, Any]:
            return check_website(url, timeout=args.timeout)
        override_path = root / "site/data/care/website-verification-overrides.json"
        overrides = json.loads(override_path.read_text(encoding="utf-8")) if override_path.is_file() else []
        if not isinstance(overrides, list):
            raise ValueError("Website verification overrides must be a JSON array")
        previous_published = {}
        if args.output.is_file():
            previous_published = json.loads(args.output.read_text(encoding="utf-8"))
            if previous_published.get("schema") != "icare.faith_beacons.website_verified.v1" or not isinstance(previous_published.get("items"), list):
                raise ValueError("Existing verified Beacon publication has an invalid schema")
        published, report = build_documents(
            source["items"], None, checker=bounded_checker, max_workers=args.workers,
            overrides=overrides, previous_published=previous_published
        )
        for path, document in ((args.output, published), (args.report, report)):
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(document, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        print(json.dumps(published["counts"] | {"unique_websites": report["counts"]["unique_websites"]}, sort_keys=True))
        return 0
    except Exception as error:
        print(f"Beacon website verification failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
