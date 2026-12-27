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
SERVICE_LABELS = {
    "library-access": "Public library access", "digital-access": "Digital access and online resources",
    "literacy": "Literacy and learning", "public-computers": "Public computers",
    "community-learning": "Community learning", "primary-care": "Primary care",
    "preventive-care": "Preventive care", "community-health": "Community health services",
    "job-search": "Job search assistance", "career-counseling": "Career counseling",
    "workforce-training-referral": "Workforce training referrals", "resume-assistance": "Resume assistance",
    "workforce-development": "Workforce development", "training-provider-referral": "Training provider referrals",
    "employer-services": "Employer services", "csbg-state-office-referral": "State or territory CSBG program routing",
    "community-action-network-referral": "Community Action Agency network referral",
    "community-action": "Community Action intake", "energy-assistance-referral": "Energy assistance referral",
    "public-housing-referral": "Public housing program information",
    "housing-choice-voucher-referral": "Housing Choice Voucher program information",
    "housing-assistance": "Housing assistance information", "basic-needs-referral": "Basic-needs referral",
}
NATIONAL_REFERRALS = [
    {"id": "211", "label": "211 local assistance", "url": "https://www.211.org/"},
    {"id": "find-your-caa", "label": "Find your Community Action Agency", "url": "https://communityactionpartnership.com/find-a-cap/"},
    {"id": "find-treatment", "label": "SAMHSA FindTreatment.gov", "url": "https://findtreatment.gov/"},
]
REFERRAL_INSTRUCTIONS = {
    "library": "Ask the branch to confirm current public hours, computer or Wi-Fi access, device lending, language support and accessibility.",
    "health-center": "Call the site to confirm the specific service, new-patient intake, appointment availability, accepted insurance and any sliding-fee process.",
    "housing-authority": "Contact the housing authority for its current application process, waitlist status, eligibility rules and accessible alternatives. A listing does not mean a waitlist is open.",
    "american-job-center": "Contact the center to confirm current walk-in or appointment intake, career services, training referrals and any eligibility requirements.",
    "workforce-board": "Ask the board which local American Job Center or training provider serves your ZIP or county.",
    "community-action": "Ask the local agency which programs serve your county, what documents are needed and whether intake is currently open.",
    "community-action-state-office": "Ask the state CSBG office which eligible local Community Action agency serves your county or municipality and which local program currently accepts applications.",
    "community-action-state-association": "Ask the statewide Community Action association to identify the member agency assigned to your county and provide its official local intake contact.",
}


@app.get("/v1/national/jurisdictions")
def national_jurisdictions():
    with connect() as db:
        rows = db.execute("SELECT code,fips,name,jurisdiction_type,source_as_of FROM national_jurisdictions ORDER BY name").fetchall()
    return {"schema": "icare.national_jurisdictions.v1", "count": len(rows), "items": list(rows)}


def national_dataset_metadata(db):
    counts = db.execute("""SELECT
        (SELECT count(*) FROM national_jurisdictions) AS jurisdictions,
        (SELECT count(*) FROM national_counties) AS counties,
        (SELECT count(*) FROM national_zip_geographies) AS zip_geographies,
        (SELECT count(*) FROM community_providers WHERE is_published) AS providers,
        (SELECT count(*) FROM national_sources) AS sources""").fetchone()
    latest = db.execute("""SELECT import_sha256,status,started_at,completed_at
        FROM national_data_imports ORDER BY started_at DESC LIMIT 1""").fetchone()
    sources = db.execute("SELECT source_id,source_as_of,record_count,evidence_status FROM national_sources ORDER BY source_id").fetchall()
    freshness = {row["source_id"]: {"as_of": row["source_as_of"], "records": row["record_count"], "status": row["evidence_status"]} for row in sources}
    return dict(counts), latest, freshness


@app.get("/v1/national/coverage")
def national_coverage():
    with connect() as db:
        counts, latest, freshness = national_dataset_metadata(db)
    return {"schema": "icare.national_coverage.v1", "counts": counts,
            "latest_import": dict(latest) if latest else None, "source_freshness": freshness,
            "eligibility_verified": False, "availability_verified": False}


@app.get("/v1/national/providers")
def national_providers(
    zip_code: str = Query(..., alias="zip", pattern=r"^[0-9]{5}$"),
    radius_miles: int = Query(25, ge=5, le=100, alias="radius"),
    service: str = Query("", max_length=80),
    network: str = Query("", max_length=40),
    state: str = Query("", pattern=r"^$|^[A-Za-z]{2}$"),
    q: str = Query("", max_length=120),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0, le=10000),
):
    service, network, state, q = service.strip().lower(), network.strip().lower(), state.strip().upper(), q.strip()
    if radius_miles not in {5, 10, 25, 50, 100}:
        raise HTTPException(400, "Radius must be 5, 10, 25, 50 or 100 miles")
    if network and network not in COMMUNITY_NETWORK_CATEGORIES:
        raise HTTPException(400, "Unknown service network")
    categories = COMMUNITY_NETWORK_CATEGORIES.get(network, [])
    category_filter = categories if categories else None
    with connect() as db:
        counts, latest, freshness = national_dataset_metadata(db)
        geography = db.execute("""SELECT zip_code,state_code,county_geoid,county_name,latitude,longitude,
            precision,source_as_of FROM national_zip_geographies WHERE zip_code=%s""", (zip_code,)).fetchone()
        if not geography:
            return {"schema": "icare.community_providers.v1", "status": "UNAVAILABLE",
                "generated_at": latest["completed_at"] if latest else None, "source_freshness": freshness,
                "dataset_counts": counts,
                "filters": {"zip": zip_code, "radius": radius_miles, "state": state or None,
                            "network": network or None, "service": service or None, "q": q or None},
                "geography": {"status": "UNAVAILABLE", "method": "CENSUS_ZCTA_CENTROID",
                    "state": None, "county": None, "county_fips": None, "precision": "UNAVAILABLE",
                    "note": "No Census ZCTA centroid exists for this ZIP; no distance or location is inferred."},
                "total": 0, "limit": limit, "offset": offset, "items": [],
                "local_referral_links": NATIONAL_REFERRALS, "provider_availability_verified": False,
                "eligibility_verified": False,
                "notice": "No local provider match is available for this ZIP. Use the official referral links to reach a local navigator."}
        if state and state != geography["state_code"]:
            raise HTTPException(400, "Selected state does not match the ZIP geography")
        if service and not db.execute("SELECT 1 FROM community_provider_services WHERE service_code=%s LIMIT 1", (service,)).fetchone():
            raise HTTPException(400, "Unknown service code")
        rows = db.execute("""SELECT p.provider_id AS id,p.name,p.category,p.state_code AS state,
            p.address,p.city,p.zip_code AS zip,p.county_geoid AS county_fips,c.name AS county,p.phone,p.email,p.website,
            p.service_counties,p.service_states,p.latitude AS lat,p.longitude AS lon,p.location_precision AS geocode_precision,
            p.source_id,p.source_url,p.source_as_of,p.services,p.contact_status,p.availability_status,p.eligibility_status,
            CASE WHEN p.location IS NULL THEN NULL ELSE round((ST_Distance(p.location,z.centroid)/1609.344)::numeric,2)::float8 END AS distance_miles,
            CASE WHEN p.service_states @> jsonb_build_array(z.state_code) THEN 'STATEWIDE_REFERRAL'
                 WHEN p.service_counties @> jsonb_build_array(z.county_name) THEN 'COUNTY_SERVICE_AREA'
                 WHEN p.zip_code=z.zip_code THEN 'EXACT_ZIP' ELSE 'RADIUS' END AS match_type,
            s.intake_status AS verified_intake_status,s.capacity_status AS verified_capacity_status,
            s.verification_method AS service_verification_method,s.verified_at AS service_verified_at,
            s.expires_at AS service_status_expires_at,s.evidence_url AS service_status_evidence_url,
            s.reviewer_id AS service_status_reviewer,COUNT(*) OVER() AS total_count
            FROM national_zip_geographies z
            JOIN community_providers p ON p.is_published AND (
              p.zip_code=z.zip_code OR (p.location IS NOT NULL AND ST_DWithin(p.location,z.centroid,%s)) OR
              (z.county_name IS NOT NULL AND p.service_counties @> jsonb_build_array(z.county_name)) OR
              p.service_states @> jsonb_build_array(z.state_code))
            LEFT JOIN national_counties c ON c.geoid=p.county_geoid
            LEFT JOIN LATERAL (
              SELECT intake_status,capacity_status,verification_method,verified_at,expires_at,evidence_url,reviewer_id
              FROM community_provider_service_status x WHERE x.provider_id=p.provider_id AND x.expires_at>now()
                AND (%s='' OR x.service_code=%s) ORDER BY x.verified_at DESC LIMIT 1
            ) s ON TRUE
            WHERE z.zip_code=%s
              AND (%s='' OR EXISTS (SELECT 1 FROM community_provider_services ps WHERE ps.provider_id=p.provider_id AND ps.service_code=%s))
              AND (%s::text[] IS NULL OR p.category=ANY(%s::text[]))
              AND (%s='' OR (p.name||' '||coalesce(p.city,'')||' '||p.category||' '||p.services::text) ILIKE ('%%'||%s||'%%'))
              AND (%s='' OR p.state_code=%s)
            ORDER BY CASE WHEN p.service_states @> jsonb_build_array(z.state_code) THEN 0
                          WHEN p.service_counties @> jsonb_build_array(z.county_name) THEN 1
                          WHEN p.zip_code=z.zip_code THEN 2 ELSE 3 END,
                     distance_miles NULLS LAST,p.name
            LIMIT %s OFFSET %s""",
            (radius_miles*1609.344,service,service,zip_code,service,service,category_filter,category_filter,
             q,q,state,state,limit,offset)).fetchall()
    total = int(rows[0]["total_count"]) if rows else 0
    items = []
    for row in rows:
        item = dict(row)
        item.pop("total_count", None)
        services = list(item.get("services") or [])
        item["service_offerings"] = services
        item["verification_status"] = "SOURCE_DATASET_MATCH"
        item["referral_instructions"] = REFERRAL_INSTRUCTIONS.get(item["category"],
            "Use the official source contact to ask which services are currently offered and how to begin intake.")
        verified = bool(item.get("verified_intake_status"))
        if verified:
            item["availability_status"] = item.pop("verified_intake_status")
            item["availability_evidence"] = {
                "capacity_status": item.pop("verified_capacity_status"),
                "verification_method": item.pop("service_verification_method"),
                "verified_at": item.pop("service_verified_at"),
                "expires_at": item.pop("service_status_expires_at"),
                "evidence_url": item.pop("service_status_evidence_url"),
                "reviewer_id": item.pop("service_status_reviewer"),
            }
        else:
            for key in ("verified_intake_status","verified_capacity_status","service_verification_method",
                        "service_verified_at","service_status_expires_at","service_status_evidence_url","service_status_reviewer"):
                item.pop(key, None)
        offerings = [{"code": code, "label": SERVICE_LABELS.get(code, code.replace("-", " ")),
                      "evidence": "CATEGORY_BASED_ROUTING", "confirmed": False} for code in services]
        item["service_delivery"] = {
            "offerings": offerings,
            "contact": {"status": "PUBLISHED_BY_SOURCE_NOT_INDEPENDENTLY_CONFIRMED" if any(item.get(k) for k in ("phone","email","website")) else "NO_DIRECT_CONTACT_PUBLISHED",
                        "phone": item.get("phone"), "email": item.get("email"), "website": item.get("website"),
                        "official_source": item["source_url"]},
            "availability": {"status": item["availability_status"],
                "last_verified_at": item.get("availability_evidence", {}).get("verified_at"),
                "method": item.get("availability_evidence", {}).get("verification_method") or "NO_DIRECT_PROVIDER_CONFIRMATION",
                "message": "Current intake, capacity, appointment availability and service hours have not been confirmed. Contact the organization before travelling or relying on a referral."},
            "eligibility": {"status": item["eligibility_status"], "decision_owner": "SERVICE_PROVIDER_OR_ADMINISTERING_AGENCY"},
            "referral_instructions": item["referral_instructions"],
        }
    return {"schema": "icare.community_providers.v1", "status": "OBSERVED",
        "generated_at": latest["completed_at"] if latest else None, "source_freshness": freshness,
        "dataset_counts": counts,
        "filters": {"zip": zip_code, "radius": radius_miles, "state": geography["state_code"],
                    "network": network or None, "service": service or None, "q": q or None},
        "geography": {"status": "OBSERVED", "method": "CENSUS_ZCTA_CENTROID",
            "state": geography["state_code"], "county": geography["county_name"], "county_fips": geography["county_geoid"],
            "precision": geography["precision"],
            "note": "ZIP Code Tabulation Areas approximate USPS ZIP geography; distances are straight-line estimates, not driving directions."},
        "total": total, "limit": limit, "offset": offset, "items": items,
        "local_referral_links": NATIONAL_REFERRALS, "provider_availability_verified": False,
        "eligibility_verified": False,
        "notice": "Source-dataset match confirms inclusion in the cited public dataset only. Contact details and current services have not been independently confirmed. Availability and eligibility are unknown; call before travelling."}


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
