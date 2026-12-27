"""National PostGIS service-delivery contract tests."""
import pytest
from fastapi.testclient import TestClient
from psycopg.errors import RaiseException
from backend.api import app
from backend.storage import connect

client = TestClient(app)


def test_national_import_covers_56_jurisdictions_and_national_data():
    response = client.get("/v1/national/coverage")
    assert response.status_code == 200
    counts = response.json()["counts"]
    assert counts["jurisdictions"] == 56
    assert counts["counties"] >= 3000
    assert counts["zip_geographies"] >= 30000
    assert counts["providers"] >= 40000
    assert counts["sources"] >= 5


def test_national_jurisdiction_directory_includes_dc_pr_and_territories():
    response = client.get("/v1/national/jurisdictions")
    assert response.status_code == 200
    codes = {item["code"].strip() for item in response.json()["items"]}
    assert len(codes) == 56
    assert {"AL","AK","CA","DC","PR","AS","GU","MP","VI"} <= codes


def test_zip_search_returns_service_specific_providers_and_honest_status():
    response = client.get("/v1/national/providers", params={"zip":"47620","radius":25,"service":"primary-care"})
    assert response.status_code == 200
    body = response.json()
    assert body["geography"]["state"] == "IN"
    assert body["geography"]["county"] == "Posey County"
    assert body["total"] >= 1
    assert all("primary-care" in item["service_offerings"] for item in body["items"])
    assert all(item["eligibility_status"] == "NOT_ASSESSED" for item in body["items"])
    assert all(item["availability_status"] == "UNKNOWN" for item in body["items"])


def test_zip_state_mismatch_and_unknown_service_are_rejected():
    assert client.get("/v1/national/providers", params={"zip":"47620","state":"IL"}).status_code == 400
    assert client.get("/v1/national/providers", params={"zip":"47620","service":"not-a-service"}).status_code == 400


def test_unknown_zip_is_unavailable_and_preserves_national_referrals():
    body = client.get("/v1/national/providers", params={"zip":"99999"}).json()
    assert body["status"] == "UNAVAILABLE"
    assert body["total"] == 0
    assert {"211","find-your-caa"} <= {item["id"] for item in body["local_referral_links"]}


def test_provider_search_response_uses_the_shared_versioned_contract():
    import json
    from pathlib import Path
    schema = json.loads((Path(__file__).resolve().parents[2] / "schemas" / "community-providers.v1.schema.json").read_text())
    response = client.get("/v1/national/providers", params={"zip": "47620", "radius": 25, "service": "primary-care"})
    body = response.json()
    assert body["schema"] == schema["properties"]["schema"]["const"]
    assert set(schema["required"]) <= set(body)
    assert isinstance(body["items"], list)
    for item in body["items"]:
        assert {"service_delivery", "services", "source_url", "availability_status"} <= set(item)
    assert set(schema["properties"]["filters"]["required"]) <= set(body["filters"])


def test_postgis_gist_indexes_and_audit_immutability_are_active():
    with connect() as db:
        indexes = db.execute("SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND indexdef ILIKE '%USING gist%'").fetchall()
        assert any("community_providers_location_gix" in row["indexdef"] for row in indexes)
        assert any("national_zip_centroid_gix" in row["indexdef"] for row in indexes)
        db.execute("""INSERT INTO national_audit_events
          (event_id,actor_id,actor_role,action,subject_type,subject_id,payload,event_sha256)
          VALUES('ci-audit-immutable','ci-reviewer','admin','TEST','test','subject','{}'::jsonb,%s)""", ("a"*64,))
        with pytest.raises(RaiseException):
            with db.transaction():
                db.execute("UPDATE national_audit_events SET action='CHANGED' WHERE event_id='ci-audit-immutable'")
        with pytest.raises(RaiseException):
            with db.transaction():
                db.execute("DELETE FROM national_audit_events WHERE event_id='ci-audit-immutable'")
