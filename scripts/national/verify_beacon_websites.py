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

USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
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
            "Range": f"bytes=0-{READ_LIMIT - 1}",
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
        return {
            "status": "HTTP_ERROR",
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
                    "EMPTY_RESPONSE", "TIMEOUT", "NETWORK_ERROR", "INSECURE_REDIRECT",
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
        row = dict(source)
        row.update({
            "website_status": result["status"],
            "website_http_status": result.get("http_status"),
            "website_final_url": result.get("final_url"),
            "website_content_type": result.get("content_type"),
            "website_checked_at": timestamp,
        })
        counts[result["status"]] = counts.get(result["status"], 0) + 1
        report_items.append(row)
        if result["status"] == "REACHABLE":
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
        "publication_policy": "Only registered Beacon records whose HTTPS website served a non-empty HTML/XHTML/plain-text response during this check are published in this verified view.",
        "service_status_notice": "Website reachability does not verify service availability, hours, capacity, intake, eligibility, or physical-site operation.",
        "counts": {"items": len(published_items), "checked": len(records), "excluded": len(records) - len(published_items)},
        "items": published_items,
    }
    report = {
        "schema": "icare.faith_beacons.website_verification.v1",
        "as_of": timestamp,
        "source": "site/data/care/faith-beacons.json",
        "policy": "A reachable website is not evidence of service availability or eligibility. All excluded records and reasons remain visible in this audit report.",
        "counts": {
            "checked": len(report_items),
            "unique_websites": len(unique_urls),
            "reachable": counts.get("REACHABLE", 0),
            "excluded": len(report_items) - counts.get("REACHABLE", 0),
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
        published, report = build_documents(source["items"], None, checker=bounded_checker, max_workers=args.workers)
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
