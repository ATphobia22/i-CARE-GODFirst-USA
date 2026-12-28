"""Real PostgreSQL/API tests; only the government HTTP call is mocked."""
import json
import httpx
import pytest
from fastapi.testclient import TestClient
from backend import bootstrap, extraction, worker
from backend.api import app
from backend.storage import connect

@pytest.fixture(scope="module",autouse=True)
def seeded():
    bootstrap.setup()
    with connect() as db:
        assert bootstrap.seed(db)==(9,101)
    from backend.national_import import import_national_snapshot
    imported = import_national_snapshot()
    assert imported["status"] in {"COMPLETED", "SKIPPED_UNCHANGED"}

@pytest.fixture()
def client():
    return TestClient(app)

def test_health_and_postgres_readiness(client):
    assert client.get("/healthz").json()["status"]=="alive"
    ready=client.get("/readyz")
    assert ready.status_code==200
    body=ready.json()
    assert body["status"]=="ready"
    assert body["legacy"]["counties"]==9
    assert body["legacy"]["programs"]==101
    assert body["national_counts"]["jurisdictions"]==56
    assert body["latest_import"]["status"]=="COMPLETED"
    assert "POSTGIS" in body["postgis_version"].upper()

def test_exact_counties_and_catalog(client):
    data=client.get("/v1/catalog").json()
    assert len(data["counties"])==9
    assert len(data["programs"])==101
    assert {c["fips"] for c in data["counties"]}==bootstrap.EXPECTED_FIPS
    assert data["metadata"]["eligibility_verified"] is False
    assert all(p["official"].startswith("https://") for p in data["programs"])

def test_county_filters_and_sql_safety(client):
    all_fed=client.get("/v1/programs",params={"scope":"FED","limit":100})
    assert all_fed.status_code==200
    assert all(x["scope"]=="FED" for x in all_fed.json()["items"])
    posey=client.get("/v1/programs",params={"county":"18129","limit":100})
    assert posey.status_code==200
    assert all(x["scope"] in ("IN","FED") for x in posey.json()["items"])
    ky=client.get("/v1/programs",params={"county":"21101","limit":100})
    assert ky.status_code==200
    assert all(x["scope"] in ("KY","FED") for x in ky.json()["items"])
    assert posey.json()["county_filter_is_eligibility_decision"] is False
    assert client.get("/v1/programs",params={"county":"99999"}).status_code==404
    assert client.get("/v1/programs",params={"limit":10000}).status_code==422
    assert client.get("/v1/programs",params={"q":"'; DROP TABLE programs;--"}).status_code==200

def test_grant_sources_and_county_archives(client):
    detail=client.get("/v1/programs/FEMA-FMA-2026")
    assert detail.status_code==200
    assert detail.json()["program"]["deadline"]=="2027-02-26"
    assert detail.json()["eligible"] is None
    assert client.get("/v1/programs/not-real").status_code==404
    nine=client.get("/v1/records").json()["records"]
    assert {r["county_fips"] for r in nine}==bootstrap.EXPECTED_FIPS
    assert all(r["source_url"].startswith("https://") for r in nine)

def test_public_admin_is_locked(client):
    payload={"source_url":"https://www.fema.gov/example","source_text":"[page 2]\nMatch 25%.",
      "model_name":"test-model","claims":[{"field_name":"match","extracted_value":"25%",
      "verbatim_quote":"Match 25%.","page_locator":"page 2"}]}
    assert client.post("/v1/admin/evidence",json=payload).status_code==403
    assert client.post("/v1/admin/evidence",json=payload,
                       headers={"X-Admin-Token":"incorrect"}).status_code==403

def test_exact_page_and_quote_evidence():
    text="[page 1]\nBudget range $1m.\n[page 2]\nLocal share is 25 percent."
    assert extraction.verify_quote(text,"Local share is 25 percent.","page 2")==(True,True)
    assert extraction.verify_quote(text,"Local share is 25 percent.","page 1")==(True,False)
    assert extraction.verify_quote(text,"Local share is 35 percent.","page 2")==(False,False)
    assert extraction.verify_quote(text,"Local share is 25 percent.","Section 7")==(True,False)

def test_host_policy_and_date_parser():
    assert worker.safe_url("https://www.grants.gov/search-grants")
    assert worker.safe_url("https://www.unioncountyky.org/archive/")
    for url in ("http://grants.gov/","https://localhost/private",
          "https://grants.gov.evil.invalid/path","https://grants.gov@evil.invalid/path"):
        assert worker.safe_url(url) is False
    assert worker.parse_date("11/23/2026").isoformat()=="2026-11-23"
    assert worker.parse_date("2027-02-26").isoformat()=="2027-02-26"
    assert worker.parse_date("not a date") is None

def test_grants_gov_discovery_mock_with_real_postgres(client):
    sample={"errorcode":0,"data":{"oppHits":[{
      "id":"9876543","number":"TEST-RIVER-2026","title":"Test-only municipal flood project",
      "agencyName":"Test Agency","oppStatus":"posted","openDate":"11/23/2026",
      "closeDate":"02/26/2027"}]}}
    def respond(request):
        assert request.url.host=="api.grants.gov"
        assert request.method=="POST"
        body=json.loads(request.content)
        assert body["oppStatuses"]=="posted"
        assert body["keyword"] in worker.KEYWORDS
        return httpx.Response(200,json=sample)
    with httpx.Client(transport=httpx.MockTransport(respond)) as mock:
        with connect() as db:
            run=worker.start_run(db,"test_mock")
            scanned,accepted,errors=worker.sync_grants(mock,db,run)
            worker.finish_run(db,run,scanned,accepted,errors)
    assert scanned==len(worker.KEYWORDS)
    assert accepted==len(worker.KEYWORDS)
    assert errors==0
    items=client.get("/v1/discover",params={"limit":200}).json()["items"]
    found=next(x for x in items if x["id"]=="grantsgov:9876543")
    assert found["source_url"]=="https://www.grants.gov/search-results-detail/9876543"
    assert found["closes_at"]=="2027-02-26"
    assert client.get("/v1/opportunities").status_code==200
    assert client.get("/v1/audits/latest").json()["last_run"] is not None
    assert "/v1/admin/evidence" in client.get("/openapi.json").json()["paths"]


def test_community_beacon_sync_rejects_unauthorized_and_non_independent_approval(client, monkeypatch):
    from datetime import datetime, timedelta, timezone
    monkeypatch.setenv("COMMUNITY_BEACON_SYNC_TOKEN", "b" * 48)
    with connect() as db:
        geography = db.execute("SELECT zip_code FROM national_zip_geographies WHERE state_code='IN' ORDER BY zip_code LIMIT 1").fetchone()
    assert geography is not None
    payload = {
        "workflow_id": "f7c9c5b8-6b0e-4e4f-9a6d-9b7f7c7a4d10",
        "approval_status": "APPROVED",
        "submitter_id": "submitter-001",
        "reviewer_ids": ["reviewer-001", "reviewer-002"],
        "review_evidence": [
            {"reviewer_id":"reviewer-001","evidence_url":"https://example.org/verification-a"},
            {"reviewer_id":"reviewer-002","evidence_url":"https://example.org/verification-b"},
        ],
        "organization_name": "Community Food Network",
        "website_url": "https://example.org/",
        "jurisdiction_code": "IN",
        "zip_code": geography["zip_code"],
        "facility_address": "100 Main Street",
        "city": "Mount Vernon",
        "public_contact_phone": "812-555-0100",
        "public_contact_email": "referrals@example.org",
        "services": ["food", "utilities"],
        "published_at": datetime.now(timezone.utc).isoformat(),
        "expires_at": (datetime.now(timezone.utc) + timedelta(days=89)).isoformat(),
    }
    assert client.post("/v1/internal/community/beacons", json=payload).status_code == 403
    duplicate = {**payload, "reviewer_ids": ["reviewer-001", "reviewer-001"]}
    assert client.post("/v1/internal/community/beacons", json=duplicate,
                       headers={"X-Community-Beacon-Sync-Token": "b" * 48}).status_code == 422
    response = client.post("/v1/internal/community/beacons", json=payload,
                           headers={"X-Community-Beacon-Sync-Token": "b" * 48})
    assert response.status_code == 200, response.text
    assert response.json()["status"] in {"PUBLISHED", "ALREADY_PUBLISHED"}
    provider_id = "community-beacon:" + payload["workflow_id"]
    with connect() as db:
        provider = db.execute("SELECT provider_id,availability_status,contact_status FROM community_providers WHERE provider_id=%s",
                              (provider_id,)).fetchone()
        assert provider["availability_status"] == "UNKNOWN"
        assert provider["contact_status"] == "PUBLISHED_BY_SUBMITTER_NOT_INDEPENDENTLY_CONFIRMED"
        publication = db.execute("SELECT review_evidence FROM community_beacon_publications WHERE provider_id=%s", (provider_id,)).fetchone()
        assert publication is not None
        assert len(publication["review_evidence"]) == 2
        assert {entry["reviewer_id"] for entry in publication["review_evidence"]} == {"reviewer-001", "reviewer-002"}
    with connect() as db:
        assert db.execute("SELECT 1 FROM community_provider_services WHERE provider_id=%s AND service_code='food'",
                          (provider_id,)).fetchone()
    with connect() as db:
        provider_debug = db.execute("""SELECT p.provider_id,p.name,p.category,p.services,p.zip_code,p.state_code,p.source_id,p.is_published,
            p.location IS NOT NULL AS has_location,
            p.zip_code=z.zip_code AS exact_zip_match,
            CASE WHEN p.location IS NULL THEN FALSE ELSE ST_DWithin(p.location,z.centroid,25*1609.344) END AS radius_match,
            bp.expires_at,bp.expires_at>now() AS publication_active
            FROM community_providers p
            JOIN national_zip_geographies z ON z.zip_code=%s
            LEFT JOIN community_beacon_publications bp ON bp.provider_id=p.provider_id
            WHERE p.provider_id=%s""", (geography["zip_code"],provider_id)).fetchone()
    national_search = client.get("/v1/national/providers", params={"zip":geography["zip_code"],"q":"Community Food Network","limit":100})
    assert national_search.status_code == 200, national_search.text
    search_body = national_search.json()
    assert provider_debug is not None
    assert provider_debug["zip_code"].strip() == geography["zip_code"].strip()
    assert provider_debug["state_code"].strip() == "IN"
    assert provider_debug["source_id"] == "community-beacon"
    assert provider_debug["name"] == "Community Food Network"
    assert provider_debug["is_published"] is True
    assert provider_debug["publication_active"] is True
    assert provider_debug["exact_zip_match"] or provider_debug["radius_match"], dict(provider_debug)
    assert len(search_body["items"]) == 1, {"total":search_body.get("total"),"items":search_body["items"]}
    assert search_body["items"][0]["id"] == provider_id, {
        "expected_provider_id":provider_id,
        "actual_provider_id":search_body["items"][0].get("id"),
        "actual_name":search_body["items"][0].get("name"),
        "actual_source_id":search_body["items"][0].get("source_id"),
        "stored_provider":dict(provider_debug),
    }
    service_search = client.get("/v1/national/providers", params={"zip":geography["zip_code"],"q":"Community Food Network","service":"food","limit":100})
    assert service_search.status_code == 200, service_search.text
    published = next(item for item in service_search.json()["items"] if item["id"] == provider_id)
    assert published["verification_status"] == "COMMUNITY_SUBMISSION_TWO_REVIEWER_APPROVED"
    assert published["community_review"]["independent_reviewer_count"] == 2
    assert published["availability_status"] == "UNKNOWN"

    # A national source refresh must not erase independently moderated
    # community Beacon service taxonomy from the provider-service index.
    with connect() as db:
        db.execute("""UPDATE national_data_imports SET status='FAILED'
            WHERE import_sha256=(SELECT import_sha256 FROM national_data_imports
                                 ORDER BY started_at DESC LIMIT 1)""")
    from backend.national_import import import_national_snapshot
    refreshed = import_national_snapshot()
    assert refreshed["status"] == "COMPLETED"
    with connect() as db:
        assert db.execute("""SELECT 1 FROM community_provider_services
            WHERE provider_id=%s AND service_code='food'""", (provider_id,)).fetchone()
        beacon_state = db.execute("SELECT is_published FROM community_providers WHERE provider_id=%s",
                                  (provider_id,)).fetchone()
        assert beacon_state["is_published"] is True
