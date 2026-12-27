"""Public, read-only FastAPI and strictly authenticated evidence-staging endpoints."""
import hashlib
import hmac
import json
import os
from datetime import date, datetime, timezone
from fastapi import FastAPI, HTTPException, Header, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, HttpUrl
from .storage import connect

app = FastAPI(title="Tri-State Grant Matrix API", version="1.0.0",
    description="Read-only public grant discovery, provenance and nine-county coverage. Discoveries are not eligibility determinations.")
ORIGINS = [v.strip().rstrip("/") for v in os.getenv("PUBLIC_ORIGINS","https://tri-state-grant-matrix.pages.dev,https://atphobia22.github.io").split(",") if v.strip()]
app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_methods=["GET"], allow_headers=["Content-Type"])

def require_admin(token):
    expected = os.getenv("SYNC_ADMIN_TOKEN", "")
    if not expected or not token or not hmac.compare_digest(expected, token):
        raise HTTPException(status_code=403, detail="Administrative authorization required")

def typed_date(v):
    if isinstance(v, (date,datetime)):
        return v.isoformat()
    return v

@app.get("/healthz")
def health():
    return {"status":"alive","service":"tristate-grant-matrix"}

@app.get("/readyz")
def ready():
    try:
        with connect() as db:
            n=db.execute("SELECT count(*) AS n FROM counties").fetchone()["n"]
            p=db.execute("SELECT count(*) AS n FROM programs").fetchone()["n"]
        if n!=9 or p<100:
            raise HTTPException(503, detail="Nine-county catalog is not seeded")
        return {"status":"ready","counties":n,"programs":p}
    except HTTPException: raise
    except Exception:
        raise HTTPException(503, detail="Database unavailable")

@app.get("/v1/counties")
def counties():
    with connect() as db:
        return {"counties":list(db.execute("SELECT fips,name,state,communities FROM counties ORDER BY fips").fetchall()),
                "eligibility_verified":False}

@app.get("/v1/catalog")
def catalog():
    """Legacy-compatible catalog with each public program's curated source record."""
    with connect() as db:
        programs=[r["record"] for r in db.execute("SELECT record FROM programs ORDER BY id").fetchall()]
        counties=list(db.execute("SELECT fips,name,state,communities FROM counties ORDER BY fips").fetchall())
    # Public resource directory remains the source-controlled approved list.
    from pathlib import Path
    from .storage import BASE
    original=json.loads((BASE/"site/data/catalog.json").read_text(encoding="utf-8"))
    return {"schema":original["schema"],"as_of":original["as_of"],
            "counties":counties,"programs":programs,"resources":original["resources"],
            "readme":original.get("readme",""),
            "metadata":{"backend":"postgresql","retrieved_at":datetime.now(timezone.utc).isoformat(),
                        "eligibility_verified":False}}

@app.get("/v1/programs")
def programs(q: str = Query("", max_length=140), county: str = Query("", pattern=r"^$|^[0-9]{5}$"),
             sector: str = Query("",max_length=100), scope: str = Query("",pattern=r"^$|^(FED|IN|IL|KY)$"),
             limit: int = Query(30,ge=1,le=100), offset: int = Query(0,ge=0,le=5000)):
    q=q.strip()
    with connect() as db:
        if county and not db.execute("SELECT 1 FROM counties WHERE fips=%s",(county,)).fetchone():
            raise HTTPException(404,"County not in nine-county coverage")
        sql="""FROM programs p WHERE
             (%s='' OR p.scope=%s)
             AND (%s='' OR p.sector=%s)
             AND (%s='' OR p.scope='FED' OR EXISTS (
                SELECT 1 FROM counties c WHERE c.fips=%s AND c.state=p.scope))
             AND (%s='' OR to_tsvector('english',coalesce(p.name,'')||' '||
                  coalesce(p.sector,'')||' '||coalesce(p.status,'')) @@ plainto_tsquery('english',%s))"""
        params=(scope,scope,sector,sector,county,county,q,q)
        count=db.execute("SELECT count(*) AS n "+sql,params).fetchone()["n"]
        rows=db.execute("SELECT p.record "+sql+" ORDER BY p.name LIMIT %s OFFSET %s",
                        (*params,limit,offset)).fetchall()
    return {"total":count,"items":[r["record"] for r in rows],
            "county_filter_is_eligibility_decision":False}

@app.get("/v1/programs/{program_id}")
def program_detail(program_id: str):
    with connect() as db:
        p=db.execute("SELECT record,curator_locked,updated_at FROM programs WHERE id=%s",(program_id,)).fetchone()
        if not p: raise HTTPException(404,"Program not found")
        checks=list(db.execute("""SELECT url,checked_at,http_status,state,content_sha256
            FROM source_checks WHERE url=%s OR url=%s
            ORDER BY checked_at DESC LIMIT 12""",(p["record"]["official"],p["record"]["documents"])).fetchall())
    return {"program":p["record"],"last_imported_at":p["updated_at"],
            "source_checks":checks,"eligible":None}

@app.get("/v1/records")
def county_records(fips: str = Query("", pattern=r"^$|^[0-9]{5}$")):
    with connect() as db:
        rows=db.execute("""SELECT s.county_fips,s.source_id,s.title,s.source_url,s.authority,s.record
            FROM county_sources s
            WHERE (%s='' OR s.county_fips=%s) ORDER BY s.county_fips,s.source_id""",
            (fips,fips)).fetchall()
    return {"records":list(rows),"nine_counties_only":True}

@app.get("/v1/opportunities")
def opportunities(q: str=Query("",max_length=120),limit:int=Query(40,ge=1,le=100),
                  offset:int=Query(0,ge=0,le=10000)):
    with connect() as db:
        rows=db.execute("""SELECT id,opportunity_number,title,agency,status,posted_at,closes_at,
                   source_url,source_system,discovered_at,last_seen_at,review_state
                   FROM opportunities WHERE (%s='' OR to_tsvector('english',
                   coalesce(title,'')||' '||coalesce(agency,'')) @@ plainto_tsquery('english',%s))
                   ORDER BY closes_at NULLS LAST,title LIMIT %s OFFSET %s""",
                   (q,q,limit,offset)).fetchall()
    return {"items":list(rows),"source":"Official Grants.gov search2; cached at sync time",
            "review_notice":"Discovered opportunities require agency eligibility review"}

@app.get("/v1/discover")
def discover(limit:int=Query(100,ge=1,le=200)):
    with connect() as db:
        rows=db.execute("""SELECT id,title,opportunity_number,agency,status,closes_at,
                             source_url,last_seen_at FROM opportunities
                             ORDER BY last_seen_at DESC,id LIMIT %s""",(limit,)).fetchall()
    return {"items":list(rows),"source":"api.grants.gov/v1/api/search2","cache_only":True,
            "eligibility_verified":False}

@app.get("/v1/audits/latest")
def audit_latest(limit:int=Query(100,ge=1,le=250)):
    with connect() as db:
        runs=db.execute("SELECT * FROM sync_runs ORDER BY id DESC LIMIT 1").fetchone()
        checks=db.execute("""SELECT id,run_id,url,checked_at,http_status,state,changed,
                    content_sha256,error FROM source_checks ORDER BY checked_at DESC LIMIT %s""",
                    (limit,)).fetchall()
    return {"last_run":dict(runs) if runs else None,"checks":list(checks),
            "notice":"HTTP status and checksums do not prove grant eligibility or deadline accuracy"}


COMMUNITY_NETWORK_CATEGORIES = {
    "basic-needs": ["community-action", "community-action-state-office", "community-action-state-association", "social-service"],
    "housing-stability": ["housing-provider", "continuum-of-care", "housing-authority"],
    "education-digital": ["library"],
    "employment-restoration": ["workforce-provider", "reentry-provider", "american-job-center", "workforce-board"],
    "health-family": ["health-center", "behavioral-health"],
}
NATIONAL_REFERRALS = [
    {"id": "211", "label": "211 local assistance", "url": "https://www.211.org/"},
    {"id": "find-your-caa", "label": "Find your Community Action Agency", "url": "https://communityactionpartnership.com/find-a-cap/"},
    {"id": "find-treatment", "label": "SAMHSA FindTreatment.gov", "url": "https://findtreatment.gov/"},
]


@app.get("/v1/national/jurisdictions")
def national_jurisdictions():
    with connect() as db:
        rows = db.execute("SELECT code,fips,name,jurisdiction_type,source_as_of FROM national_jurisdictions ORDER BY name").fetchall()
    return {"schema": "icare.national_jurisdictions.v1", "count": len(rows), "items": list(rows)}


@app.get("/v1/national/coverage")
def national_coverage():
    with connect() as db:
        counts = db.execute("""SELECT
            (SELECT count(*) FROM national_jurisdictions) AS jurisdictions,
            (SELECT count(*) FROM national_counties) AS counties,
            (SELECT count(*) FROM national_zip_geographies) AS zip_geographies,
            (SELECT count(*) FROM community_providers WHERE is_published) AS providers,
            (SELECT count(*) FROM national_sources) AS sources""").fetchone()
        latest = db.execute("""SELECT import_sha256,status,started_at,completed_at
            FROM national_data_imports ORDER BY started_at DESC LIMIT 1""").fetchone()
    return {"schema": "icare.national_coverage.v1", "counts": dict(counts),
            "latest_import": dict(latest) if latest else None,
            "eligibility_verified": False, "availability_verified": False}


@app.get("/v1/national/providers")
def national_providers(
    zip_code: str = Query(..., alias="zip", pattern=r"^[0-9]{5}$"),
    radius_miles: int = Query(25, ge=1, le=100, alias="radius"),
    service: str = Query("", max_length=80),
    network: str = Query("", max_length=40),
    state: str = Query("", pattern=r"^$|^[A-Za-z]{2}$"),
    limit: int = Query(50, ge=1, le=100),
):
    service = service.strip().lower()
    network = network.strip().lower()
    state = state.strip().upper()
    if network and network not in COMMUNITY_NETWORK_CATEGORIES:
        raise HTTPException(400, "Unknown service network")
    categories = COMMUNITY_NETWORK_CATEGORIES.get(network, [])
    category_filter = categories if categories else None
    with connect() as db:
        geography = db.execute("""SELECT zip_code,state_code,county_geoid,county_name,latitude,longitude,
            precision,source_as_of FROM national_zip_geographies WHERE zip_code=%s""", (zip_code,)).fetchone()
        if not geography:
            return {"schema": "icare.community_provider_search.v1", "status": "UNAVAILABLE",
                    "filters": {"zip": zip_code, "radius": radius_miles, "service": service or None, "network": network or None},
                    "geography": {"status": "UNAVAILABLE", "state": None, "county": None},
                    "total": 0, "items": [], "local_referral_links": NATIONAL_REFERRALS,
                    "provider_availability_verified": False, "eligibility_verified": False}
        if state and state != geography["state_code"]:
            raise HTTPException(400, "Selected state does not match the ZIP geography")
        if service and not db.execute("SELECT 1 FROM community_provider_services WHERE service_code=%s LIMIT 1", (service,)).fetchone():
            raise HTTPException(400, "Unknown service code")
        rows = db.execute("""SELECT p.provider_id AS id,p.name,p.category,p.state_code AS state,
            p.address,p.city,p.zip_code AS zip,p.phone,p.website,p.source_id,p.source_url,p.source_as_of,
            p.location_precision,p.contact_status,p.availability_status,p.eligibility_status,p.services,
            CASE WHEN p.location IS NULL THEN NULL ELSE round((ST_Distance(p.location,z.centroid)/1609.344)::numeric,2)::float8 END AS distance_miles,
            CASE WHEN p.service_states @> jsonb_build_array(z.state_code) THEN 'STATEWIDE_REFERRAL'
                 WHEN p.service_counties @> jsonb_build_array(z.county_name) THEN 'COUNTY_SERVICE_AREA'
                 WHEN p.zip_code=z.zip_code THEN 'EXACT_ZIP' ELSE 'RADIUS' END AS match_type,
            s.intake_status AS verified_intake_status,s.capacity_status AS verified_capacity_status,
            s.verified_at AS service_verified_at,s.expires_at AS service_status_expires_at,
            s.evidence_url AS service_status_evidence_url,s.reviewer_id AS service_status_reviewer
            FROM national_zip_geographies z
            JOIN community_providers p ON p.is_published AND (
              p.zip_code=z.zip_code OR
              (p.location IS NOT NULL AND ST_DWithin(p.location,z.centroid,%s)) OR
              (z.county_name IS NOT NULL AND p.service_counties @> jsonb_build_array(z.county_name)) OR
              p.service_states @> jsonb_build_array(z.state_code)
            )
            LEFT JOIN LATERAL (
              SELECT intake_status,capacity_status,verified_at,expires_at,evidence_url,reviewer_id
              FROM community_provider_service_status x
              WHERE x.provider_id=p.provider_id AND x.expires_at>now()
                AND (%s='' OR x.service_code=%s)
              ORDER BY x.verified_at DESC LIMIT 1
            ) s ON TRUE
            WHERE z.zip_code=%s
              AND (%s='' OR EXISTS (SELECT 1 FROM community_provider_services ps WHERE ps.provider_id=p.provider_id AND ps.service_code=%s))
              AND (%s::text[] IS NULL OR p.category=ANY(%s::text[]))
            ORDER BY CASE WHEN p.service_states @> jsonb_build_array(z.state_code) THEN 0
                          WHEN p.service_counties @> jsonb_build_array(z.county_name) THEN 1
                          WHEN p.zip_code=z.zip_code THEN 2 ELSE 3 END,
                     distance_miles NULLS LAST,p.name
            LIMIT %s""",
            (radius_miles * 1609.344, service, service, zip_code, service, service,
             category_filter, category_filter, limit)).fetchall()
    items = []
    for row in rows:
        item = dict(row)
        item["service_offerings"] = item.pop("services")
        if item.get("verified_intake_status"):
            item["availability_status"] = item.pop("verified_intake_status")
            item["availability_evidence"] = {
                "capacity_status": item.pop("verified_capacity_status"),
                "verified_at": item.pop("service_verified_at"),
                "expires_at": item.pop("service_status_expires_at"),
                "evidence_url": item.pop("service_status_evidence_url"),
                "reviewer_id": item.pop("service_status_reviewer"),
            }
        else:
            for key in ("verified_intake_status","verified_capacity_status","service_verified_at",
                        "service_status_expires_at","service_status_evidence_url","service_status_reviewer"):
                item.pop(key, None)
        items.append(item)
    return {"schema": "icare.community_provider_search.v1", "status": "OBSERVED",
            "filters": {"zip": zip_code, "radius": radius_miles, "state": geography["state_code"],
                        "service": service or None, "network": network or None},
            "geography": {"status": "OBSERVED", "state": geography["state_code"], "county": geography["county_name"],
                          "precision": geography["precision"], "source_as_of": geography["source_as_of"]},
            "total": len(items), "items": items, "local_referral_links": NATIONAL_REFERRALS,
            "provider_availability_verified": False, "eligibility_verified": False}


class ProposedClaim(BaseModel):
    field_name: str = Field(min_length=1,max_length=100)
    extracted_value: str | int | float | None
    verbatim_quote: str = Field(min_length=1,max_length=1600)
    page_locator: str = Field(min_length=1,max_length=100)

class EvidenceBatch(BaseModel):
    program_id: str | None = None
    source_url: HttpUrl
    source_text: str = Field(min_length=1,max_length=600000)
    model_name: str = Field(min_length=1,max_length=120)
    claims: list[ProposedClaim] = Field(min_length=1,max_length=100)

@app.post("/v1/admin/evidence",include_in_schema=True)
def submit_evidence(payload: EvidenceBatch, x_admin_token: str | None = Header(default=None)):
    """Do not confuse verbatim match with a fact-check or professional eligibility review."""
    require_admin(x_admin_token)
    from .extraction import verify_quote
    digest=hashlib.sha256(payload.source_text.encode()).hexdigest()
    results=[]
    with connect() as db:
        if payload.program_id and not db.execute("SELECT 1 FROM programs WHERE id=%s",
                                                    (payload.program_id,)).fetchone():
            raise HTTPException(404,"Unknown program_id")
        for c in payload.claims:
            quote_found,locator_found=verify_quote(payload.source_text,c.verbatim_quote,c.page_locator)
            state="EVIDENCE_MATCHED" if quote_found and locator_found else "UNVERIFIED"
            row=db.execute("""INSERT INTO evidence_claims
                 (program_id,source_url,source_sha256,field_name,extracted_value,
                  verbatim_quote,page_locator,quote_found,locator_found,review_state,model_name)
                  VALUES(%s,%s,%s,%s,%s::jsonb,%s,%s,%s,%s,%s,%s) RETURNING id""",
                  (payload.program_id,str(payload.source_url),digest,c.field_name,
                   json.dumps(c.extracted_value),c.verbatim_quote,c.page_locator,
                   quote_found,locator_found,state,payload.model_name)).fetchone()
            results.append({"id":row["id"],"field":c.field_name,"quote_found":quote_found,
                            "locator_found":locator_found,"review_state":state})
    return {"source_sha256":digest,"results":results,"notice":"No claim was human approved"}

@app.get("/v1/evidence/{program_id}")
def evidence(program_id:str):
    with connect() as db:
        rows=db.execute("""SELECT field_name,extracted_value,verbatim_quote,page_locator,
           quote_found,locator_found,review_state,source_url,source_sha256,model_name,created_at
           FROM evidence_claims WHERE program_id=%s ORDER BY created_at DESC LIMIT 100""",
           (program_id,)).fetchall()
    return {"items":list(rows),"notice":"Exact quote matching is not an eligibility determination"}
