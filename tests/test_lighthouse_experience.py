"""Lighthouse Experience guardrails: welcome first, no public counters."""
import pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]
HOME = (ROOT / "site/index.html").read_text()
DASH = (ROOT / "site/dashboard.html").read_text()

def test_home_and_dashboard_identical():
    assert HOME == DASH

def test_welcome_first_screen():
    for phrase in ["The Lighthouse is lit.", "i-CARE GODFirst USA is open to everyone.",
                   "Find help, find hope, find your next step",
                   "How can we help you today?", "I need assistance", "Find help nearby",
                   "Funding &amp; opportunities", "I represent an agency",
                   "Explore Beacons of Light", "LOVE", "MERCY", "AMAZING GRACE",
                   "Come as you are. All are welcome."]:
        assert phrase in HOME, phrase

def test_no_public_counters():
    assert 'id="stats"' not in HOME
    assert "registered sources</b>" not in HOME
    assert "2,112" not in HOME and "1,661" not in HOME

def test_emergency_and_dedication_preserved():
    for x in ["tel:911", "tel:988", "tel:211", "Dedicated to my Parents Bill and Beverly Tucker"]:
        assert x in HOME

def test_one_search_one_query_state():
    js = (ROOT / "site/lighthouse.js").read_text()
    assert "GODFirstPlaceState.setQuery" in js
    assert "icare:lighthouse-query" in js
    assert 'id="lh-search-form"' in HOME and 'id="lh-empty"' in HOME

def test_agency_workspace_tasks():
    agency = (ROOT / "site/agency.html").read_text()
    for task in ["My Community", "Service Directory", "Funding &amp; Grants",
                 "Community Connections", "Beacon Review", "Crisis &amp; Coverage",
                 "Guidance Center", "Organization Settings"]:
        assert task in agency, task
    assert "authorized reviewers only" in agency

def test_design_docs_exist():
    assert (ROOT / "docs/enterprise/LIGHTHOUSE-DESIGN-LANGUAGE.md").exists()
    assert (ROOT / "docs/enterprise/HSDS-MAPPING.md").exists()
    assert (ROOT / "site/lighthouse.css").exists()


def test_public_directories_disclose_non_partnership_status():
    community = (ROOT / "site/community.html").read_text()
    lighthouses = (ROOT / "site/lighthouses.html").read_text()
    assert "Not an i-CARE partner" in HOME
    assert "Not an i-CARE partner" in community
    assert "not i-care partnerships" in lighthouses.lower()


def test_public_lighthouse_promise_is_open_to_everyone():
    for phrase in [
        "The Lighthouse is lit.",
        "i-CARE GODFirst USA is open to everyone.",
        "Find help, find hope, find your next step",
        "in every state, county, township, and city.",
        "LOVE: You matter.",
        "MERCY: You are not judged by your circumstances.",
        "AMAZING GRACE: There is always room for another beginning.",
        "Come as you are. All are welcome.",
        "God First. Love · Mercy · Amazing Grace.",
    ]:
        assert phrase in HOME, phrase
    assert "faith is our charter, never a gate on who is served" in HOME


def test_public_resource_directories_do_not_show_aggregate_counters():
    community = (ROOT / "site/community.html").read_text()
    lighthouses = (ROOT / "site/lighthouses.html").read_text()
    for forbidden in [
        "National snapshot:",
        "records ·",
        "source-dataset matches ·",
        "lighthouses shown",
        "The original family snapshot mapped",
        "national source ledger contains",
    ]:
        assert forbidden not in community + lighthouses, forbidden
    assert '<th>Counties</th>' not in HOME
    assert '<th>Sources</th>' not in HOME
    assert '<th>Human-verified</th>' not in HOME
    assert 'p.county_count+" counties' not in HOME
    assert 'p.source_count+" sources' not in HOME


def test_public_views_do_not_render_directory_or_map_aggregate_totals():
    community = (ROOT / "site/community.html").read_text()
    lighthouses = (ROOT / "site/lighthouses.html").read_text()
    for forbidden in [
        'data.total+" reference resources',
        "data.dataset_counts",
        'data.total)+" source-dataset matches',
        'current.length+" lighthouses shown',
        'pts.length+" state lights plotted',
        "oppFailed+' opportunity source(s) failed",
    ]:
        assert forbidden not in community + lighthouses, forbidden
    for forbidden in [
        "All 52 packages complete",
        "p.county_count",
        "p.source_count",
        "items.length+",
        "n+\" lighthouse marker",
        "rows.length+\" of \"+filtered.length",
        "t.sources",
        "d.count",
        "pipe.length",
    ]:
        assert forbidden not in HOME, forbidden


def test_clean_url_routes_do_not_rewrite_back_to_html_aliases():
    redirects = (ROOT / "site/_redirects").read_text().splitlines()
    for route in ("/academy", "/churches", "/caregivers"):
        assert not any(line.split()[:1] == [route] for line in redirects), route
        assert (ROOT / f"site/{route.lstrip('/')}.html").is_file()
