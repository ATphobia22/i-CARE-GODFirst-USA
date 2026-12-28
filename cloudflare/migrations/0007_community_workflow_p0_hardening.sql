-- P0 hardening for the immutable 0006 workflow schema.
-- 0006 is intentionally preserved at its original applied form.
ALTER TABLE community_workflow_items ADD COLUMN submitter_id TEXT;
ALTER TABLE community_workflow_items ADD COLUMN expires_at TEXT;

UPDATE community_workflow_items
SET submitter_id = 'legacy-unidentified:' || id
WHERE submitter_id IS NULL;

UPDATE community_workflow_items
SET expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', COALESCE(published_at, created_at), '+90 days')
WHERE review_status='APPROVED' AND expires_at IS NULL;

CREATE INDEX IF NOT EXISTS community_workflow_active_beacons
  ON community_workflow_items(item_type, review_status, zip_code, expires_at);

CREATE TRIGGER IF NOT EXISTS community_workflow_approval_guard
BEFORE UPDATE OF review_status ON community_workflow_items
WHEN NEW.review_status='APPROVED'
BEGIN
  SELECT CASE WHEN NEW.submitter_id IS NULL OR
    (SELECT COUNT(DISTINCT reviewer_id) FROM community_workflow_reviews
     WHERE item_id=NEW.id AND reviewer_role='reviewer' AND decision='APPROVE'
       AND reviewer_id <> NEW.submitter_id) < 2
    THEN RAISE(ABORT, 'two distinct reviewers separate from the submitter are required') END;
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM community_workflow_reviews WHERE item_id=NEW.id AND decision='REJECT'
  ) THEN RAISE(ABORT, 'a rejected workflow item cannot be published') END;
END;

CREATE TRIGGER IF NOT EXISTS community_workflow_terminal_state_guard
BEFORE UPDATE OF review_status ON community_workflow_items
WHEN OLD.review_status <> 'PENDING_REVIEW' AND NEW.review_status <> OLD.review_status
BEGIN
  SELECT RAISE(ABORT, 'terminal workflow decisions cannot be changed');
END;

CREATE TRIGGER IF NOT EXISTS community_workflow_submission_immutable
BEFORE UPDATE OF item_type, jurisdiction_code, zip_code, source_id, source_url, item_json, submitter_id
ON community_workflow_items
WHEN NEW.item_type IS NOT OLD.item_type
  OR NEW.jurisdiction_code IS NOT OLD.jurisdiction_code
  OR NEW.zip_code IS NOT OLD.zip_code
  OR NEW.source_id IS NOT OLD.source_id
  OR NEW.source_url IS NOT OLD.source_url
  OR NEW.item_json IS NOT OLD.item_json
  OR NEW.submitter_id IS NOT OLD.submitter_id
BEGIN
  SELECT RAISE(ABORT, 'submitted workflow facts and submitter identity are immutable');
END;

CREATE TRIGGER IF NOT EXISTS community_workflow_rejection_guard
BEFORE UPDATE OF review_status ON community_workflow_items
WHEN NEW.review_status='REJECTED'
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM community_workflow_reviews
    WHERE item_id=NEW.id AND decision='REJECT'
  ) THEN RAISE(ABORT, 'a rejection requires a recorded reviewer decision') END;
END;

CREATE TRIGGER IF NOT EXISTS community_workflow_terminal_metadata_guard
BEFORE UPDATE OF published_at, expires_at ON community_workflow_items
WHEN OLD.review_status <> 'PENDING_REVIEW'
  AND (NEW.published_at IS NOT OLD.published_at OR NEW.expires_at IS NOT OLD.expires_at)
BEGIN
  SELECT RAISE(ABORT, 'published workflow evidence and expiration are immutable');
END;

CREATE TRIGGER IF NOT EXISTS community_workflow_items_no_delete
BEFORE DELETE ON community_workflow_items
BEGIN
  SELECT RAISE(ABORT, 'workflow records are retained for audit accountability');
END;
