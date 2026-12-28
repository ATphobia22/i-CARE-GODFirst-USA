-- Active national resident submissions, public-facility opt-in, service-gap surveys,
-- two-person independent review, and Crisis Watch editorial publication.
-- Public workflow items contain organization/public-event facts only; never case data.
CREATE TABLE IF NOT EXISTS community_workflow_items (
  id TEXT PRIMARY KEY,
  item_type TEXT NOT NULL CHECK (item_type IN ('SERVICE_BEACON','PUBLIC_FACILITY_OPT_IN','SERVICE_GAP_SURVEY','CRISIS_WATCH')),
  jurisdiction_code TEXT NOT NULL,
  zip_code TEXT,
  source_id TEXT,
  source_url TEXT,
  item_json TEXT NOT NULL CHECK (json_valid(item_json)),
  review_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW'
    CHECK (review_status IN ('PENDING_REVIEW','APPROVED','REJECTED')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  published_at TEXT,
  expires_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now','+90 days')),
  UNIQUE (source_id, source_url)
);
CREATE INDEX IF NOT EXISTS community_workflow_queue
  ON community_workflow_items(review_status, item_type, created_at DESC);
CREATE INDEX IF NOT EXISTS community_workflow_public
  ON community_workflow_items(item_type, review_status, jurisdiction_code, created_at DESC);
CREATE INDEX IF NOT EXISTS community_workflow_expiry
  ON community_workflow_items(item_type, review_status, expires_at);
CREATE INDEX IF NOT EXISTS community_workflow_zip
  ON community_workflow_items(zip_code, item_type, review_status);
CREATE TABLE IF NOT EXISTS community_workflow_reviews (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES community_workflow_items(id),
  reviewer_id TEXT NOT NULL,
  reviewer_role TEXT NOT NULL CHECK (reviewer_role IN ('reviewer','admin')),
  decision TEXT NOT NULL CHECK (decision IN ('APPROVE','REJECT')),
  evidence_url TEXT NOT NULL CHECK (evidence_url LIKE 'https://%'),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (item_id, reviewer_id)
);
CREATE INDEX IF NOT EXISTS community_workflow_reviews_item
  ON community_workflow_reviews(item_id, created_at);
CREATE TABLE IF NOT EXISTS community_workflow_audit (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('SUBMITTED','INGESTED','REVIEW_RECORDED','PUBLISHED','REJECTED')),
  actor_id TEXT NOT NULL,
  event_json TEXT NOT NULL CHECK (json_valid(event_json)),
  event_sha256 TEXT NOT NULL CHECK (length(event_sha256)=64),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS community_workflow_audit_item
  ON community_workflow_audit(item_id, created_at);
CREATE TRIGGER IF NOT EXISTS community_workflow_reviews_no_update
BEFORE UPDATE ON community_workflow_reviews BEGIN
  SELECT RAISE(ABORT, 'community workflow reviews are append-only');
END;
CREATE TRIGGER IF NOT EXISTS community_workflow_reviews_no_delete
BEFORE DELETE ON community_workflow_reviews BEGIN
  SELECT RAISE(ABORT, 'community workflow reviews are append-only');
END;
CREATE TRIGGER IF NOT EXISTS community_workflow_audit_no_update
BEFORE UPDATE ON community_workflow_audit BEGIN
  SELECT RAISE(ABORT, 'community workflow audit is append-only');
END;
CREATE TRIGGER IF NOT EXISTS community_workflow_audit_no_delete
BEFORE DELETE ON community_workflow_audit BEGIN
  SELECT RAISE(ABORT, 'community workflow audit is append-only');
END;
