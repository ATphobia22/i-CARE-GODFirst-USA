ALTER TABLE community_provider_service_status
  ADD COLUMN reviewer_role TEXT NOT NULL DEFAULT 'service_verifier'
  CHECK (reviewer_role IN ('service_verifier', 'admin'));

CREATE TABLE IF NOT EXISTS community_provider_review_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'COMMUNITY_PROVIDER_SERVICE_STATUS_VERIFIED',
    'COMMUNITY_PROVIDER_CORRECTION_ACCEPTED',
    'COMMUNITY_PROVIDER_CORRECTION_REJECTED',
    'COMMUNITY_PROVIDER_SOURCE_REVOKED'
  )),
  subject_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('service_verifier', 'admin')),
  event_json TEXT NOT NULL CHECK (json_valid(event_json)),
  event_sha256 TEXT NOT NULL CHECK (length(event_sha256) = 64),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_community_provider_review_events_subject
  ON community_provider_review_events(subject_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_provider_review_events_actor
  ON community_provider_review_events(actor_id, created_at DESC);

CREATE TRIGGER IF NOT EXISTS community_provider_service_status_no_update
BEFORE UPDATE ON community_provider_service_status
BEGIN
  SELECT RAISE(ABORT, 'community provider service status is append-only');
END;
CREATE TRIGGER IF NOT EXISTS community_provider_service_status_no_delete
BEFORE DELETE ON community_provider_service_status
BEGIN
  SELECT RAISE(ABORT, 'community provider service status is append-only');
END;
CREATE TRIGGER IF NOT EXISTS community_provider_review_events_no_update
BEFORE UPDATE ON community_provider_review_events
BEGIN
  SELECT RAISE(ABORT, 'community provider review events are append-only');
END;
CREATE TRIGGER IF NOT EXISTS community_provider_review_events_no_delete
BEFORE DELETE ON community_provider_review_events
BEGIN
  SELECT RAISE(ABORT, 'community provider review events are append-only');
END;
CREATE TRIGGER IF NOT EXISTS community_provider_imports_no_update
BEFORE UPDATE ON community_provider_imports
BEGIN
  SELECT RAISE(ABORT, 'community provider imports are append-only');
END;
CREATE TRIGGER IF NOT EXISTS community_provider_imports_no_delete
BEFORE DELETE ON community_provider_imports
BEGIN
  SELECT RAISE(ABORT, 'community provider imports are append-only');
END;
