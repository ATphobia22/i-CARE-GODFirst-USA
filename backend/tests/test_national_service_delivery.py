"""National PostGIS service-delivery contract tests."""
import hashlib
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
    assert counts["places"] >= 10000
    assert counts["subdivisions"] >= 20000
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


def test_census_geoid_hierarchy_resolves_states_counties_places_and_subdivisions():
    state = client.get("/v1/national/geographies", params={"parent_geoid": "18"})
    assert state.status_code == 200, state.text
    body = state.json()
    assert body["parent"]["geoid"] == "18"
    kinds = {item["type"] for item in body["items"]}
    assert {"county", "place"} <= kinds
    assert all(item["state_geoid"] == "18" for item in body["items"])

    county = client.get("/v1/national/geographies", params={"parent_geoid": "18129"})
    assert county.status_code == 200, county.text
    county_body = county.json()
    assert county_body["parent"]["geoid"] == "18129"
    assert county_body["parent"]["name"] == "Posey County"
    assert county_body["items"]
    assert all(item["type"] == "county_subdivision" for item in county_body["items"])
    assert all(item["parent_geoid"] == "18129" for item in county_body["items"])


def test_census_geoid_hierarchy_rejects_unknown_and_malformed_parent_ids():
    assert client.get("/v1/national/geographies", params={"parent_geoid": "99999"}).status_code == 404
    assert client.get("/v1/national/geographies", params={"parent_geoid": "abc"}).status_code == 422


def test_postgis_provider_queries_apply_census_state_and_county_geoid_scope():
    state = client.get("/v1/national/providers", params={"zip": "47620", "geoid": "18", "service": "primary-care"})
    assert state.status_code == 200, state.text
    state_body = state.json()
    assert state_body["filters"]["geoid"] == "18"
    assert state_body["geography"]["selected_scope"]["type"] == "state"
    assert state_body["geography"]["selected_scope"]["state_code"] == "IN"

    county = client.get("/v1/national/providers", params={"zip": "47620", "geoid": "18129", "service": "primary-care"})
    assert county.status_code == 200, county.text
    county_body = county.json()
    assert county_body["filters"]["geoid"] == "18129"
    assert county_body["geography"]["selected_scope"]["type"] == "county"
    assert county_body["geography"]["selected_scope"]["name"] == "Posey County"

    assert client.get("/v1/national/providers", params={"zip": "47620", "geoid": "17059"}).status_code == 400


def test_postgis_provider_queries_never_infer_place_or_subdivision_membership_from_centroids():
    with connect() as db:
        place = db.execute("SELECT geoid FROM national_places WHERE state_code='IN' ORDER BY geoid LIMIT 1").fetchone()
        subdivision = db.execute("SELECT geoid FROM national_county_subdivisions WHERE state_code='IN' ORDER BY geoid LIMIT 1").fetchone()
    assert place is not None and subdivision is not None
    place_response = client.get("/v1/national/providers", params={"zip": "47620", "geoid": place["geoid"]})
    subdivision_response = client.get("/v1/national/providers", params={"zip": "47620", "geoid": subdivision["geoid"]})
    assert place_response.status_code == 409
    assert subdivision_response.status_code == 409
    assert "boundary polygons" in place_response.json()["detail"]


def test_agency_api_requires_bearer_identity_and_enforces_geographic_allowlists():
    token = "agency-test-token-0123456789abcdef0123456789abcdef"
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    with connect() as db:
        db.execute("""INSERT INTO agency_api_clients
          (client_id,agency_name,token_sha256,jurisdiction_codes,permissions,is_active)
          VALUES('ci-posey-agency','Posey County Agency',%s,ARRAY['IN'],ARRAY['providers:read','geographies:read'],TRUE)
          ON CONFLICT(client_id) DO UPDATE SET token_sha256=EXCLUDED.token_sha256,
            jurisdiction_codes=EXCLUDED.jurisdiction_codes,permissions=EXCLUDED.permissions,is_active=TRUE""",
          (token_hash,))

    missing = client.get("/v1/agency/providers", params={"zip": "47620"})
    assert missing.status_code == 401
    wrong = client.get("/v1/agency/providers", headers={"Authorization": "Bearer wrong-token"},
                       params={"zip": "47620"})
    assert wrong.status_code == 401

    headers = {"Authorization": "Bearer " + token}
    county = client.get("/v1/agency/providers", headers=headers,
                        params={"zip": "47620", "geoid": "18129", "service": "primary-care"})
    assert county.status_code == 200, county.text
    assert county.json()["agency_access"]["client_id"] == "ci-posey-agency"
    assert county.json()["filters"]["geoid"] == "18129"

    county_tree = client.get("/v1/agency/geographies", headers=headers,
                             params={"parent_geoid": "18129"})
    assert county_tree.status_code == 200, county_tree.text
    assert county_tree.json()["parent"]["geoid"] == "18129"

    denied_provider = client.get("/v1/agency/providers", headers=headers,
                                 params={"zip": "47620", "geoid": "17059"})
    assert denied_provider.status_code == 403
    denied_geography = client.get("/v1/agency/geographies", headers=headers,
                                  params={"parent_geoid": "17"})
    assert denied_geography.status_code == 403


def test_agency_api_keys_are_hash_only_and_disabled_clients_fail_closed():
    token = "agency-disabled-token-0123456789abcdef0123456789"
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    with connect() as db:
        db.execute("""INSERT INTO agency_api_clients
          (client_id,agency_name,token_sha256,jurisdiction_codes,permissions,is_active)
          VALUES('ci-disabled-agency','Disabled Agency',%s,ARRAY['IN'],ARRAY['providers:read'],FALSE)
          ON CONFLICT(client_id) DO UPDATE SET token_sha256=EXCLUDED.token_sha256,is_active=FALSE""",
          (token_hash,))
        stored = db.execute("SELECT token_sha256,is_active FROM agency_api_clients WHERE client_id='ci-disabled-agency'").fetchone()
    assert stored["token_sha256"] == token_hash
    assert stored["token_sha256"] != token
    denied = client.get("/v1/agency/providers", headers={"Authorization": "Bearer " + token},
                        params={"zip": "47620"})
    assert denied.status_code == 403


def _register_agency_client(client_id, jurisdictions, permissions, active=True):
    token = f"{client_id}-server-secret-token-value-000000000000"
    digest = hashlib.sha256(token.encode("utf-8")).hexdigest()
    with connect() as db:
        db.execute("""INSERT INTO agency_api_clients
            (client_id,agency_name,token_sha256,jurisdiction_codes,permissions,is_active)
            VALUES(%s,%s,%s,%s,%s,%s)
            ON CONFLICT(client_id) DO UPDATE SET agency_name=EXCLUDED.agency_name,
              token_sha256=EXCLUDED.token_sha256,jurisdiction_codes=EXCLUDED.jurisdiction_codes,
              permissions=EXCLUDED.permissions,is_active=EXCLUDED.is_active,updated_at=now()""",
            (client_id, f"Test {client_id}", digest, jurisdictions, permissions, active))
    return token, digest


def test_agency_api_clients_are_hash_authenticated_and_geographically_scoped():
    token, digest = _register_agency_client(
        "agency-integration-in", ["IN"], ["providers:read", "geographies:read"])
    headers = {"Authorization": f"Bearer {token}"}

    state = client.get("/v1/agency/geographies", params={"parent_geoid": "18"}, headers=headers)
    assert state.status_code == 200, state.text
    assert state.json()["agency_client"] == "agency-integration-in"
    assert state.json()["authorization_scope"] == ["IN"]
    assert all(item["state_geoid"] == "18" for item in state.json()["items"])

    county = client.get("/v1/agency/geographies", params={"parent_geoid": "18129"}, headers=headers)
    assert county.status_code == 200, county.text
    assert all(item["type"] == "county_subdivision" for item in county.json()["items"])

    providers = client.get("/v1/agency/providers",
        params={"zip": "47620", "geoid": "18129", "service": "primary-care"}, headers=headers)
    assert providers.status_code == 200, providers.text
    assert providers.json()["filters"]["geoid"] == "18129"
    assert providers.json()["agency_client"] == "agency-integration-in"

    default_state_scope = client.get("/v1/agency/providers",
        params={"zip": "47620", "service": "primary-care"}, headers=headers)
    assert default_state_scope.status_code == 200, default_state_scope.text
    assert default_state_scope.json()["filters"]["geoid"] == "18"
    assert default_state_scope.json()["agency_access"]["authorized_state"] == "IN"

    assert client.get("/v1/agency/geographies", params={"parent_geoid": "17"}, headers=headers).status_code == 403
    assert client.get("/v1/agency/providers",
        params={"zip": "47620", "geoid": "17059"}, headers=headers).status_code == 403

    with connect() as db:
        stored = db.execute("SELECT token_sha256 FROM agency_api_clients WHERE client_id=%s",
                            ("agency-integration-in",)).fetchone()
    assert stored["token_sha256"].strip() == digest
    assert token not in stored["token_sha256"]


def test_agency_api_permissions_and_client_status_fail_closed():
    provider_only, _ = _register_agency_client(
        "agency-provider-only", ["IN"], ["providers:read"])
    geography_only, _ = _register_agency_client(
        "agency-geography-only", ["IN"], ["geographies:read"])
    inactive, _ = _register_agency_client(
        "agency-inactive", ["IN"], ["providers:read", "geographies:read"], active=False)

    assert client.get("/v1/agency/geographies", params={"parent_geoid": "18"},
        headers={"Authorization": f"Bearer {provider_only}"}).status_code == 403
    assert client.get("/v1/agency/providers", params={"zip": "47620", "geoid": "18129"},
        headers={"Authorization": f"Bearer {geography_only}"}).status_code == 403
    assert client.get("/v1/agency/providers", params={"zip": "47620", "geoid": "18129"}).status_code == 401
    assert client.get("/v1/agency/providers", params={"zip": "47620", "geoid": "18129"},
        headers={"Authorization": f"Bearer {inactive}"}).status_code == 401


def test_readiness_requires_complete_national_postgis_import():
    response = client.get("/readyz")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == "ready"
    assert body["national_counts"]["jurisdictions"] == 56
    assert body["national_counts"]["places"] >= 10000
    assert body["national_counts"]["subdivisions"] >= 20000
    assert body["latest_import"]["status"] == "COMPLETED"
    assert "POSTGIS" in body["postgis_version"].upper()


def test_backend_readiness_includes_national_import_and_source_freshness():
    response = client.get("/readyz")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == "ready"
    assert body["national"]["latest_import"]["status"] == "COMPLETED"
    assert body["national"]["counts"]["jurisdictions"] == 56
    assert body["national"]["counts"]["places"] >= 10000
    assert body["national"]["counts"]["subdivisions"] >= 20000
    assert body["national"]["counts"]["zip_geographies"] >= 30000
    assert body["national"]["source_freshness"]


def test_agency_provider_endpoint_defaults_to_authorized_state_scope():
    token = "agency-default-scope-token-0123456789abcdef"
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    with connect() as db:
        db.execute("""INSERT INTO agency_api_clients
          (client_id,agency_name,token_sha256,jurisdiction_codes,permissions,is_active)
          VALUES('ci-state-default-agency','State Default Agency',%s,ARRAY['IN'],ARRAY['providers:read'],TRUE)
          ON CONFLICT(client_id) DO UPDATE SET token_sha256=EXCLUDED.token_sha256,
            jurisdiction_codes=EXCLUDED.jurisdiction_codes,permissions=EXCLUDED.permissions,is_active=TRUE""",
          (token_hash,))
    response = client.get("/v1/agency/providers", headers={"Authorization": "Bearer " + token},
                          params={"zip": "47620", "service": "primary-care"})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["filters"]["geoid"] == "18"
    assert body["geography"]["selected_scope"]["type"] == "state"
    assert body["agency_access"]["scope_enforced"] is True
    with connect() as db:
        authorized_counties = {
            row["name"] for row in db.execute(
                "SELECT name FROM national_counties WHERE state_code='IN'"
            ).fetchall()
        }
    assert all(
        item["state"].strip() == "IN"
        or "IN" in (item.get("service_states") or [])
        or bool(authorized_counties.intersection(item.get("service_counties") or []))
        for item in body["items"]
    )


def test_backend_worker_refresh_cycle_reconciles_national_snapshot_without_network(monkeypatch):
    from backend import worker

    imports = []
    monkeypatch.setattr(worker, "import_national_snapshot", lambda: (
        imports.append("imported") or {
            "status": "SKIPPED_UNCHANGED", "places": 31000,
            "subdivisions": 35000, "providers": 45000
        }))
    monkeypatch.setattr(worker, "sync_grants", lambda client, db, run_id: (0, 0, 0))
    monkeypatch.setattr(worker, "monitor_sources", lambda client, db, run_id: (0, 0, 0))

    class NoNetworkClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc_value, traceback):
            return False

    monkeypatch.setattr(worker.httpx, "Client", NoNetworkClient)
    worker.once()
    assert imports == ["imported"]
