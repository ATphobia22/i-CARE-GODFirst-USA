CREATE TABLE IF NOT EXISTS community_beacon_publications (
 workflow_id UUID PRIMARY KEY,
 provider_id TEXT NOT NULL UNIQUE REFERENCES community_providers(provider_id),
 submitter_id TEXT NOT NULL,
 reviewer_ids JSONB NOT NULL CHECK(jsonb_typeof(reviewer_ids)='array' AND jsonb_array_length(reviewer_ids)=2),
 published_at TIMESTAMPTZ NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 record_sha256 CHAR(64) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(expires_at>published_at AND expires_at<=published_at+interval '90 days')
);
CREATE INDEX IF NOT EXISTS community_beacon_publications_expiry_idx ON community_beacon_publications(expires_at);
CREATE OR REPLACE FUNCTION prevent_community_beacon_publication_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'community Beacon publication evidence is append-only'; END;
$$;
DROP TRIGGER IF EXISTS community_beacon_publications_no_update ON community_beacon_publications;
CREATE TRIGGER community_beacon_publications_no_update BEFORE UPDATE ON community_beacon_publications FOR EACH ROW EXECUTE FUNCTION prevent_community_beacon_publication_mutation();
DROP TRIGGER IF EXISTS community_beacon_publications_no_delete ON community_beacon_publications;
CREATE TRIGGER community_beacon_publications_no_delete BEFORE DELETE ON community_beacon_publications FOR EACH ROW EXECUTE FUNCTION prevent_community_beacon_publication_mutation();

DROP TRIGGER IF EXISTS community_beacon_publications_no_truncate ON community_beacon_publications;
CREATE TRIGGER community_beacon_publications_no_truncate
BEFORE TRUNCATE ON community_beacon_publications
FOR EACH STATEMENT EXECUTE FUNCTION prevent_community_beacon_publication_mutation();
DROP TRIGGER IF EXISTS national_audit_events_no_truncate ON national_audit_events;
CREATE TRIGGER national_audit_events_no_truncate
BEFORE TRUNCATE ON national_audit_events
FOR EACH STATEMENT EXECUTE FUNCTION prevent_national_audit_mutation();
DROP TRIGGER IF EXISTS community_provider_service_status_no_truncate ON community_provider_service_status;
CREATE TRIGGER community_provider_service_status_no_truncate
BEFORE TRUNCATE ON community_provider_service_status
FOR EACH STATEMENT EXECUTE FUNCTION prevent_national_audit_mutation();
