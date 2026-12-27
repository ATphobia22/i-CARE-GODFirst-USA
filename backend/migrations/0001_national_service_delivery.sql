CREATE EXTENSION IF NOT EXISTS postgis;
CREATE TABLE IF NOT EXISTS national_jurisdictions (
 code CHAR(2) PRIMARY KEY, fips CHAR(2) UNIQUE, name TEXT NOT NULL,
 jurisdiction_type TEXT NOT NULL CHECK(jurisdiction_type IN ('STATE','DISTRICT','TERRITORY')),
 source_url TEXT NOT NULL CHECK(source_url LIKE 'https://%'), source_as_of TEXT NOT NULL,
 boundary geometry(MultiPolygon,4326), import_sha256 CHAR(64) NOT NULL
);
CREATE INDEX IF NOT EXISTS national_jurisdictions_boundary_gix ON national_jurisdictions USING GIST(boundary);
CREATE TABLE IF NOT EXISTS national_counties (
 geoid CHAR(5) PRIMARY KEY, state_code CHAR(2) NOT NULL REFERENCES national_jurisdictions(code),
 name TEXT NOT NULL, county_type TEXT NOT NULL, latitude DOUBLE PRECISION, longitude DOUBLE PRECISION,
 centroid geography(Point,4326), boundary geometry(MultiPolygon,4326), land_area_sqmi DOUBLE PRECISION,
 water_area_sqmi DOUBLE PRECISION, source_url TEXT NOT NULL CHECK(source_url LIKE 'https://%'),
 source_as_of TEXT NOT NULL, import_sha256 CHAR(64) NOT NULL,
 CHECK((latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);
CREATE INDEX IF NOT EXISTS national_counties_state_idx ON national_counties(state_code);
CREATE INDEX IF NOT EXISTS national_counties_centroid_gix ON national_counties USING GIST(centroid);
CREATE INDEX IF NOT EXISTS national_counties_boundary_gix ON national_counties USING GIST(boundary);
CREATE TABLE IF NOT EXISTS national_zip_geographies (
 zip_code CHAR(5) PRIMARY KEY CHECK(zip_code ~ '^[0-9]{5}$'),
 state_code CHAR(2) NOT NULL REFERENCES national_jurisdictions(code),
 county_geoid CHAR(5) REFERENCES national_counties(geoid), county_name TEXT, county_fips CHAR(5),
 latitude DOUBLE PRECISION NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude DOUBLE PRECISION NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 centroid geography(Point,4326) NOT NULL, precision TEXT NOT NULL,
 source_url TEXT NOT NULL CHECK(source_url LIKE 'https://%'), source_as_of TEXT NOT NULL, import_sha256 CHAR(64) NOT NULL
);
CREATE INDEX IF NOT EXISTS national_zip_state_idx ON national_zip_geographies(state_code);
CREATE INDEX IF NOT EXISTS national_zip_county_idx ON national_zip_geographies(county_geoid);
CREATE INDEX IF NOT EXISTS national_zip_centroid_gix ON national_zip_geographies USING GIST(centroid);
CREATE TABLE IF NOT EXISTS national_sources (
 source_id TEXT PRIMARY KEY, name TEXT NOT NULL, source_url TEXT NOT NULL CHECK(source_url LIKE 'https://%'),
 source_as_of TEXT, record_count INTEGER NOT NULL DEFAULT 0 CHECK(record_count>=0),
 evidence_status TEXT NOT NULL DEFAULT 'OBSERVED' CHECK(evidence_status IN ('OBSERVED','DERIVED','SCENARIO','UNAVAILABLE')),
 import_sha256 CHAR(64) NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS community_providers (
 provider_id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
 state_code CHAR(2) NOT NULL REFERENCES national_jurisdictions(code),
 county_geoid CHAR(5) REFERENCES national_counties(geoid), zip_code CHAR(5),
 address TEXT, city TEXT, phone TEXT, website TEXT CHECK(website IS NULL OR website LIKE 'https://%'),
 source_id TEXT NOT NULL, source_url TEXT NOT NULL CHECK(source_url LIKE 'https://%'), source_as_of TEXT,
 location_precision TEXT NOT NULL, latitude DOUBLE PRECISION, longitude DOUBLE PRECISION, location geography(Point,4326),
 service_counties JSONB NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(service_counties)='array'),
 service_states JSONB NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(service_states)='array'),
 services JSONB NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(services)='array'),
 contact_status TEXT NOT NULL DEFAULT 'NOT_INDEPENDENTLY_CONFIRMED',
 availability_status TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK(availability_status IN ('UNKNOWN','OPEN','WAITLIST','PAUSED','CLOSED')),
 eligibility_status TEXT NOT NULL DEFAULT 'NOT_ASSESSED' CHECK(eligibility_status IN ('NOT_ASSESSED','PROVIDER_CONFIRMED','AGENCY_DETERMINED')),
 record_json JSONB NOT NULL, import_sha256 CHAR(64) NOT NULL, is_published BOOLEAN NOT NULL DEFAULT TRUE,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK((latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);
CREATE INDEX IF NOT EXISTS community_providers_state_category_idx ON community_providers(state_code,category);
CREATE INDEX IF NOT EXISTS community_providers_zip_idx ON community_providers(zip_code);
CREATE INDEX IF NOT EXISTS community_providers_county_idx ON community_providers(county_geoid);
CREATE INDEX IF NOT EXISTS community_providers_location_gix ON community_providers USING GIST(location);
CREATE INDEX IF NOT EXISTS community_providers_services_gin ON community_providers USING GIN(services);
CREATE TABLE IF NOT EXISTS community_provider_services (
 provider_id TEXT NOT NULL REFERENCES community_providers(provider_id) ON DELETE CASCADE,
 service_code TEXT NOT NULL, evidence_type TEXT NOT NULL DEFAULT 'CATEGORY_BASED_ROUTING'
 CHECK(evidence_type IN ('CATEGORY_BASED_ROUTING','SOURCE_EXPLICIT','PROVIDER_CONFIRMED')),
 confirmed BOOLEAN NOT NULL DEFAULT false, PRIMARY KEY(provider_id,service_code)
);
CREATE INDEX IF NOT EXISTS community_provider_services_code_idx ON community_provider_services(service_code,provider_id);
CREATE TABLE IF NOT EXISTS community_provider_service_status (
 status_id TEXT PRIMARY KEY, provider_id TEXT NOT NULL REFERENCES community_providers(provider_id), service_code TEXT NOT NULL,
 intake_status TEXT NOT NULL CHECK(intake_status IN ('OPEN','WAITLIST','PAUSED','CLOSED')),
 capacity_status TEXT NOT NULL CHECK(capacity_status IN ('AVAILABLE','LIMITED','FULL','UNKNOWN')),
 verification_method TEXT NOT NULL CHECK(verification_method IN ('DIRECT_PROVIDER_CONTACT','PROVIDER_API','OFFICIAL_SOURCE')),
 evidence_url TEXT NOT NULL CHECK(evidence_url LIKE 'https://%'), evidence_summary TEXT,
 verified_at TIMESTAMPTZ NOT NULL, expires_at TIMESTAMPTZ NOT NULL, reviewer_id TEXT NOT NULL,
 reviewer_role TEXT NOT NULL CHECK(reviewer_role IN ('service_verifier','admin')), event_sha256 CHAR(64) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(expires_at>verified_at AND expires_at<=verified_at+interval '30 days')
);
CREATE INDEX IF NOT EXISTS community_provider_status_latest_idx ON community_provider_service_status(provider_id,service_code,verified_at DESC,expires_at);
CREATE TABLE IF NOT EXISTS community_provider_corrections (
 correction_id TEXT PRIMARY KEY, provider_id TEXT NOT NULL, source_id TEXT NOT NULL, correction_type TEXT NOT NULL,
 description TEXT NOT NULL, evidence_url TEXT NOT NULL CHECK(evidence_url LIKE 'https://%'),
 review_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(review_status IN ('PENDING','UNDER_REVIEW','ACCEPTED','REJECTED')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS national_funding_programs (
 program_id TEXT PRIMARY KEY, name TEXT NOT NULL, agency TEXT, jurisdiction_code CHAR(2) REFERENCES national_jurisdictions(code),
 funding_type TEXT NOT NULL, status TEXT NOT NULL, deadline DATE,
 source_url TEXT NOT NULL CHECK(source_url LIKE 'https://%'), source_as_of TEXT,
 review_status TEXT NOT NULL DEFAULT 'DISCOVERED' CHECK(review_status IN ('DISCOVERED','UNDER_REVIEW','HUMAN_APPROVED','REJECTED')),
 record_json JSONB NOT NULL, import_sha256 CHAR(64) NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS national_funding_jurisdiction_idx ON national_funding_programs(jurisdiction_code);
CREATE INDEX IF NOT EXISTS national_funding_deadline_idx ON national_funding_programs(deadline);
CREATE INDEX IF NOT EXISTS national_funding_search_idx ON national_funding_programs USING GIN(to_tsvector('english',coalesce(name,'')||' '||coalesce(agency,'')));
CREATE TABLE IF NOT EXISTS national_data_imports (
 import_sha256 CHAR(64) PRIMARY KEY, status TEXT NOT NULL CHECK(status IN ('RUNNING','COMPLETED','FAILED')),
 jurisdiction_count INTEGER NOT NULL DEFAULT 0, county_count INTEGER NOT NULL DEFAULT 0, zip_count INTEGER NOT NULL DEFAULT 0,
 provider_count INTEGER NOT NULL DEFAULT 0, source_manifest JSONB NOT NULL, started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 completed_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS national_audit_events (
 event_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, actor_role TEXT NOT NULL, action TEXT NOT NULL,
 subject_type TEXT NOT NULL, subject_id TEXT NOT NULL, payload JSONB NOT NULL,
 previous_sha256 CHAR(64), event_sha256 CHAR(64) NOT NULL UNIQUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS national_audit_events_subject_idx ON national_audit_events(subject_type,subject_id,created_at DESC);
CREATE OR REPLACE FUNCTION prevent_national_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'national audit history is append-only'; END;
$$;
DROP TRIGGER IF EXISTS national_audit_events_no_update ON national_audit_events;
CREATE TRIGGER national_audit_events_no_update BEFORE UPDATE ON national_audit_events FOR EACH ROW EXECUTE FUNCTION prevent_national_audit_mutation();
DROP TRIGGER IF EXISTS national_audit_events_no_delete ON national_audit_events;
CREATE TRIGGER national_audit_events_no_delete BEFORE DELETE ON national_audit_events FOR EACH ROW EXECUTE FUNCTION prevent_national_audit_mutation();
DROP TRIGGER IF EXISTS community_provider_service_status_no_update ON community_provider_service_status;
CREATE TRIGGER community_provider_service_status_no_update BEFORE UPDATE ON community_provider_service_status FOR EACH ROW EXECUTE FUNCTION prevent_national_audit_mutation();
DROP TRIGGER IF EXISTS community_provider_service_status_no_delete ON community_provider_service_status;
CREATE TRIGGER community_provider_service_status_no_delete BEFORE DELETE ON community_provider_service_status FOR EACH ROW EXECUTE FUNCTION prevent_national_audit_mutation();
