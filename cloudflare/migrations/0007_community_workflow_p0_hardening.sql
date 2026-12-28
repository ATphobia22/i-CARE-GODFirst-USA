-- P0 hardening for the existing moderated workflow. Safe for databases that
-- already applied 0006; all publication remains disabled until operator opt-in.
ALTER TABLE community_workflow_items ADD COLUMN submitter_id TEXT;
ALTER TABLE community_workflow_items ADD COLUMN expires_at TEXT;
CREATE INDEX IF NOT EXISTS community_workflow_active_beacons
  ON community_workflow_items(item_type, review_status, zip_code, expires_at);
