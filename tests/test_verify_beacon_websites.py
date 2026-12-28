import importlib.util
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "national" / "verify_beacon_websites.py"
SPEC = importlib.util.spec_from_file_location("verify_beacon_websites", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)


class BeaconWebsiteVerificationTests(unittest.TestCase):
    def test_only_reachable_official_websites_are_published(self):
        records = [
            {"id": "a", "name": "Reachable", "url": "https://a.example.org/"},
            {"id": "b", "name": "Unavailable", "url": "https://b.example.org/"},
            {"id": "c", "name": "Invalid", "url": "http://c.example.org/"},
        ]

        def checker(url, timeout=12):
            if url.startswith("https://a."):
                return {"status": "REACHABLE", "http_status": 200, "final_url": url, "content_type": "text/html"}
            if url.startswith("https://b."):
                return {"status": "HTTP_ERROR", "http_status": 404, "final_url": url, "content_type": "text/html"}
            return {"status": "INVALID_URL", "http_status": None, "final_url": None, "content_type": None}

        published, report = MODULE.build_documents(records, "2026-12-28T12:00:00Z", checker=checker, max_workers=2)
        self.assertEqual([row["id"] for row in published["items"]], ["a"])
        self.assertEqual(published["counts"]["items"], 1)
        self.assertEqual(report["counts"]["checked"], 3)
        self.assertEqual(report["counts"]["reachable"], 1)
        self.assertEqual(report["counts"]["excluded"], 2)
        self.assertEqual({row["id"]: row["website_status"] for row in report["items"]},
                         {"a": "REACHABLE", "b": "HTTP_ERROR", "c": "INVALID_URL"})
        self.assertEqual(published["items"][0]["website_checked_at"], "2026-12-28T12:00:00Z")

    def test_recent_independent_browser_verification_overrides_a_bot_block(self):
        records = [{"id": "a", "name": "Bot blocked", "url": "https://a.example.org/"}]

        def checker(url, timeout=12):
            return {"status": "NETWORK_ERROR", "http_status": None, "final_url": None, "content_type": None}

        overrides = [{
            "id": "a",
            "url": "https://a.example.org/",
            "status": "REACHABLE",
            "checked_at": "2026-12-28T11:00:00Z",
            "method": "independent_browser_fetch",
        }]
        published, report = MODULE.build_documents(
            records, "2026-12-28T12:00:00Z", checker=checker, max_workers=1, overrides=overrides
        )
        self.assertEqual([row["id"] for row in published["items"]], ["a"])
        self.assertEqual(published["items"][0]["website_verification_method"], "independent_browser_fetch")
        self.assertEqual(report["counts"]["external_verified"], 1)

    def test_access_restricted_live_host_is_published_with_explicit_status(self):
        records = [{"id": "a", "url": "https://a.example.org/"}]
        def checker(url, timeout=12):
            return {"status": "ACCESS_RESTRICTED", "http_status": 403, "final_url": url, "content_type": "text/html"}
        published, report = MODULE.build_documents(records, "2026-12-28T12:00:00Z", checker=checker, max_workers=1)
        self.assertEqual(published["items"][0]["website_status"], "ACCESS_RESTRICTED")
        self.assertEqual(published["counts"]["access_restricted"], 1)
        self.assertEqual(report["counts"]["published"], 1)

    def test_current_official_page_index_evidence_can_publish_an_unfetchable_site(self):
        records = [{"id": "a", "url": "https://a.example.org/"}]
        def checker(url, timeout=12):
            return {"status": "NETWORK_ERROR", "http_status": None, "final_url": None, "content_type": None}
        overrides = [{
            "id": "a",
            "url": "https://a.example.org/",
            "status": "OFFICIAL_PAGE_CONFIRMED",
            "checked_at": "2026-12-28T11:00:00Z",
            "method": "search_indexed_official_page",
            "evidence_url": "https://a.example.org/about",
        }]
        published, report = MODULE.build_documents(
            records, "2026-12-28T12:00:00Z", checker=checker, max_workers=1, overrides=overrides
        )
        self.assertEqual(published["items"][0]["website_status"], "OFFICIAL_PAGE_CONFIRMED")
        self.assertEqual(report["counts"]["official_page_confirmed"], 1)

    def test_expired_independent_browser_override_does_not_publish(self):
        records = [{"id": "a", "name": "Stale override", "url": "https://a.example.org/"}]
        def checker(url, timeout=12):
            return {"status": "NETWORK_ERROR", "http_status": None, "final_url": None, "content_type": None}
        overrides = [{
            "id": "a",
            "url": "https://a.example.org/",
            "status": "REACHABLE",
            "checked_at": "2026-12-20T12:00:00Z",
            "method": "independent_browser_fetch",
        }]
        published, report = MODULE.build_documents(
            records, "2026-12-28T12:00:00Z", checker=checker, max_workers=1, overrides=overrides
        )
        self.assertEqual(published["items"], [])
        self.assertEqual(report["items"][0]["website_status"], "NETWORK_ERROR")

    def test_duplicate_official_urls_are_checked_once_and_reused(self):
        calls = []

        def checker(url, timeout=12):
            calls.append(url)
            return {"status": "REACHABLE", "http_status": 200, "final_url": url, "content_type": "text/html"}

        records = [
            {"id": "a", "url": "https://shared.example.org/"},
            {"id": "b", "url": "https://shared.example.org/"},
        ]
        published, report = MODULE.build_documents(records, "2026-12-28T12:00:00Z", checker=checker, max_workers=2)
        self.assertEqual(len(calls), 1)
        self.assertEqual(len(published["items"]), 2)
        self.assertEqual(report["counts"]["unique_websites"], 1)

    def test_http_403_is_a_live_access_restricted_website(self):
        def opener(request, timeout):
            raise MODULE.urllib.error.HTTPError(request.full_url, 403, "Forbidden", None, None)
        result = MODULE.check_website("https://example.org/", opener=opener)
        self.assertEqual(result["status"], "ACCESS_RESTRICTED")
        self.assertEqual(result["http_status"], 403)

    def test_live_check_rejects_non_html_and_empty_responses(self):
        class Headers:
            def get_content_type(self):
                return "application/octet-stream"

        class Response:
            status = 200
            headers = Headers()
            def geturl(self):
                return "https://example.org/"
            def read(self, size=-1):
                return b"binary"

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        result = MODULE.check_website("https://example.org/", opener=lambda request, timeout: Response())
        self.assertEqual(result["status"], "NON_HTML")
        self.assertEqual(result["http_status"], 200)


    def test_transient_timeout_preserves_a_recent_last_known_good_site_with_explicit_status(self):
        records = [{"id": "a", "name": "Temporarily slow", "url": "https://a.example.org/"}]

        def checker(url, timeout=12):
            return {"status": "TIMEOUT", "http_status": None, "final_url": None, "content_type": None}

        previous = {
            "items": [{
                "id": "a", "url": "https://a.example.org/", "website_status": "REACHABLE",
                "website_checked_at": "2026-12-28T10:00:00Z",
                "website_verification_method": "http_get",
                "website_final_url": "https://a.example.org/",
                "website_evidence_url": "https://a.example.org/",
            }]
        }
        published, report = MODULE.build_documents(
            records, "2026-12-28T12:00:00Z", checker=checker, max_workers=1,
            previous_published=previous,
        )
        row = published["items"][0]
        self.assertEqual(row["website_status"], "LAST_KNOWN_GOOD")
        self.assertEqual(row["website_last_check_status"], "TIMEOUT")
        self.assertEqual(row["website_last_check_at"], "2026-12-28T12:00:00Z")
        self.assertEqual(row["website_checked_at"], "2026-12-28T10:00:00Z")
        self.assertEqual(row["website_verification_method"], "last_known_good_within_72h")
        self.assertEqual(published["counts"]["last_known_good"], 1)
        self.assertEqual(report["counts"]["excluded"], 0)

    def test_last_known_good_is_not_reused_after_72_hours_or_for_permanent_404(self):
        records = [{"id": "a", "name": "Stale site", "url": "https://a.example.org/"}]
        previous = {
            "items": [{
                "id": "a", "url": "https://a.example.org/", "website_status": "REACHABLE",
                "website_checked_at": "2026-12-20T10:00:00Z",
                "website_verification_method": "http_get",
                "website_final_url": "https://a.example.org/",
            }]
        }
        def timeout_checker(url, timeout=12):
            return {"status": "TIMEOUT", "http_status": None, "final_url": None, "content_type": None}
        published, _ = MODULE.build_documents(
            records, "2026-12-28T12:00:00Z", checker=timeout_checker, max_workers=1,
            previous_published=previous,
        )
        self.assertEqual(published["items"], [])

        def missing_checker(url, timeout=12):
            return {"status": "HTTP_ERROR", "http_status": 404, "final_url": url, "content_type": "text/html"}
        previous["items"][0]["website_checked_at"] = "2026-12-28T10:00:00Z"
        published, report = MODULE.build_documents(
            records, "2026-12-28T12:00:00Z", checker=missing_checker, max_workers=1,
            previous_published=previous,
        )
        self.assertEqual(published["items"], [])
        self.assertEqual(report["items"][0]["website_status"], "HTTP_ERROR")

if __name__ == "__main__":
    unittest.main()
